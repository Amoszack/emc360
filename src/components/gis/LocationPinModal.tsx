import React, { useState } from 'react';
import { api } from '../../lib/api';
import {
  MapPin,
  Navigation,
  X,
  ShieldCheck,
  AlertCircle,
  Camera,
  Plus,
  Trash2,
  FileText,
  Layers,
  CheckCircle2,
  Maximize2,
  Compass,
  Sparkles,
} from 'lucide-react';
import {
  VERIFIED_SOCIAL_AMENITIES,
  findNearestSocialAmenity,
  getAmenityCategoryMeta,
  SocialAmenity,
} from '../../lib/socialAmenities';
import {
  autoPickCountyLocation,
  detectDevicePosition,
} from '../../lib/locationAutoPick';

interface LocationPinModalProps {
  projectId: string;
  projectTitle: string;
  projectCode: string;
  subCounty: string;
  ward: string;
  currentLat?: number | null;
  currentLng?: number | null;
  currentGeometryType?: string | null;
  onClose: () => void;
  onSuccess: (coords: { latitude: number; longitude: number }) => void;
}

interface WaypointItem {
  id: string;
  label: string;
  lat: string;
  lng: string;
}

export const LocationPinModal: React.FC<LocationPinModalProps> = ({
  projectId,
  projectTitle,
  projectCode,
  subCounty,
  ward,
  currentLat,
  currentLng,
  currentGeometryType,
  onClose,
  onSuccess,
}) => {
  // Geometry Tab: 'Point' | 'LineString' | 'Polygon'
  const [geometryMode, setGeometryMode] = useState<'Point' | 'LineString' | 'Polygon'>(
    (currentGeometryType as any) || 'Point'
  );

  // Point Coordinates
  const [pointLat, setPointLat] = useState<string>(currentLat ? String(currentLat) : '');
  const [pointLng, setPointLng] = useState<string>(currentLng ? String(currentLng) : '');

  // LineString Route Coordinates (Start, Waypoints, End)
  const [lineStart, setLineStart] = useState<WaypointItem>({
    id: 'start',
    label: 'Start of Corridor / Road (KM 0.0)',
    lat: currentLat ? String(currentLat) : '',
    lng: currentLng ? String(currentLng) : '',
  });
  const [lineWaypoints, setLineWaypoints] = useState<WaypointItem[]>([]);
  const [lineEnd, setLineEnd] = useState<WaypointItem>({
    id: 'end',
    label: 'End of Corridor / Terminal Station',
    lat: '',
    lng: '',
  });

  // Polygon Boundary Vertices (Minimum 3 points)
  const [polyVertices, setPolyVertices] = useState<WaypointItem[]>([
    { id: 'v1', label: 'Vertex 1 (North-West)', lat: currentLat ? String(currentLat) : '', lng: currentLng ? String(currentLng) : '' },
    { id: 'v2', label: 'Vertex 2 (North-East)', lat: '', lng: '' },
    { id: 'v3', label: 'Vertex 3 (South-East)', lat: '', lng: '' },
  ]);

  // Common Metadata
  const [elevationAsl, setElevationAsl] = useState<string>('2400');
  const [locationSourceType, setLocationSourceType] = useState<'device_gps' | 'manual_entry'>('manual_entry');
  const [capturedAt, setCapturedAt] = useState<string | null>(null);
  const [verificationStatus, setVerificationStatus] = useState<string>('manual_entry');
  const [verificationSource, setVerificationSource] = useState<string>('Manual Coordinate Entry / Registry');
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [capturingGpsId, setCapturingGpsId] = useState<string | null>(null);

  // On-Site Inspection Photo
  const [attachPhoto, setAttachPhoto] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [photoCaption, setPhotoCaption] = useState<string>('');
  const [photoStage, setPhotoStage] = useState<string>('work_in_progress');
  const [photoCategory, setPhotoCategory] = useState<'before_project' | 'during_implementation' | 'after_completion' | 'inspection' | 'defect'>('during_implementation');
  const [photoFileMeta, setPhotoFileMeta] = useState<{ name: string; type: string; size: number } | null>(null);

  // Field Progress Report
  const [attachProgress, setAttachProgress] = useState(false);
  const [progressPercentage, setProgressPercentage] = useState<number>(50);
  const [progressStatus, setProgressStatus] = useState<string>('on_schedule');
  const [progressSummary, setProgressSummary] = useState<string>('');
  const [milestonesAchieved, setMilestonesAchieved] = useState<string>('');
  const [contractorOnSite, setContractorOnSite] = useState<boolean>(true);

  // UI States
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [autoPickedAmenity, setAutoPickedAmenity] = useState<SocialAmenity | null>(null);

  const markManualEntry = (reason = 'Manual Coordinate Entry') => {
    setLocationSourceType('manual_entry');
    setCapturedAt(null);
    setAccuracyMeters(null);
    setVerificationStatus('manual_entry');
    setVerificationSource(reason);
  };

  // Auto-pick nearest verified social amenity (uses live device GPS/network if inside County 028, else Sub-County/Ward)
  const handleAutoPickNearestAmenity = async () => {
    setCapturingGpsId('autopick');
    setErrorMsg(null);
    try {
      const parsedLat = parseFloat(pointLat);
      const parsedLng = parseFloat(pointLng);
      const picked = await autoPickCountyLocation({
        preferredSubCounty: subCounty,
        preferredWard: ward,
        fallbackLat: !isNaN(parsedLat) ? parsedLat : undefined,
        fallbackLng: !isNaN(parsedLng) ? parsedLng : undefined,
      });

      const match = findNearestSocialAmenity(picked.lat, picked.lng, VERIFIED_SOCIAL_AMENITIES);
      setPointLat(String(picked.lat));
      setPointLng(String(picked.lng));
      setElevationAsl(String(picked.elevationM));
      if (match) {
        setAutoPickedAmenity(match.amenity);
      }
      if (!picked.usedFallback && picked.accuracyMeters !== null) {
        setAccuracyMeters(picked.accuracyMeters);
        setLocationSourceType('device_gps');
        setCapturedAt(new Date().toISOString());
        setVerificationStatus('device_captured');
        setVerificationSource(`Device Sensor near ${picked.amenityName}`);
      } else {
        setAccuracyMeters(null);
        setLocationSourceType('manual_entry');
        setCapturedAt(null);
        setVerificationStatus('manual_entry');
        setVerificationSource(`Reference Coordinate Pick (${picked.amenityName})`);
      }
    } finally {
      setCapturingGpsId(null);
    }
  };

  // Haversine distance calculator for LineString
  const calculateLineDistance = () => {
    const pts: [number, number][] = [];
    const sLat = parseFloat(lineStart.lat);
    const sLng = parseFloat(lineStart.lng);
    if (!isNaN(sLat) && !isNaN(sLng)) pts.push([sLat, sLng]);

    lineWaypoints.forEach(w => {
      const wLat = parseFloat(w.lat);
      const wLng = parseFloat(w.lng);
      if (!isNaN(wLat) && !isNaN(wLng)) pts.push([wLat, wLng]);
    });

    const eLat = parseFloat(lineEnd.lat);
    const eLng = parseFloat(lineEnd.lng);
    if (!isNaN(eLat) && !isNaN(eLng)) pts.push([eLat, eLng]);

    if (pts.length < 2) return 0;
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [lat1, lon1] = pts[i];
      const [lat2, lon2] = pts[i + 1];
      const R = 6371; // km
      const dLat = ((lat2 - lat1) * Math.PI) / 180;
      const dLon = ((lon2 - lon1) * Math.PI) / 180;
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      total += R * c;
    }
    return total;
  };

  // Shoelace area calculation for Polygon (in Hectares)
  const calculatePolygonArea = () => {
    const validPts: [number, number][] = polyVertices
      .map(v => [parseFloat(v.lat), parseFloat(v.lng)] as [number, number])
      .filter(([lat, lng]) => !isNaN(lat) && !isNaN(lng));

    if (validPts.length < 3) return 0;
    const latFactor = 111320;
    const lonFactor = 111320 * Math.cos((0.8 * Math.PI) / 180);
    let area = 0;
    const n = validPts.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xi = validPts[i][1] * lonFactor;
      const yi = validPts[i][0] * latFactor;
      const xj = validPts[j][1] * lonFactor;
      const yj = validPts[j][0] * latFactor;
      area += xi * yj - xj * yi;
    }
    const sqMeters = Math.abs(area) / 2;
    return sqMeters / 10000; // in Ha
  };

  // Cross-device GPS/Network sensor capture handler (phones + computers)
  const handleCaptureGps = async (targetId: string, setCoordsFn: (lat: string, lng: string) => void) => {
    setCapturingGpsId(targetId);
    setErrorMsg(null);

    const res = await detectDevicePosition({
      highAccuracyTimeoutMs: 7000,
      fallbackTimeoutMs: 9000,
    });
    setCapturingGpsId(null);

    if (res.status === 'ok') {
      if (res.insideCounty) {
        setCoordsFn(res.lat.toFixed(6), res.lng.toFixed(6));
        setAccuracyMeters(res.accuracyMeters ?? 25);
        setLocationSourceType('device_gps');
        setCapturedAt(new Date().toISOString());
        if (res.altitudeMeters !== null) setElevationAsl(String(res.altitudeMeters));
        setVerificationStatus('device_captured');
        setVerificationSource(
          res.method === 'high-accuracy'
            ? 'Device GPS Hardware Receiver'
            : 'Computer / Network Location Sensor'
        );
      } else {
        // Remote testing outside County 028: fall back strictly as manual_entry (never claim device_gps)
        const picked = await autoPickCountyLocation({
          preferredSubCounty: subCounty,
          preferredWard: ward,
        });
        setCoordsFn(picked.lat.toFixed(6), picked.lng.toFixed(6));
        setElevationAsl(String(picked.elevationM));
        markManualEntry(`County 028 Reference (${picked.amenityName})`);
        setErrorMsg(picked.notice);
      }
      return;
    }

    const picked = await autoPickCountyLocation({
      preferredSubCounty: subCounty,
      preferredWard: ward,
    });
    setCoordsFn(picked.lat.toFixed(6), picked.lng.toFixed(6));
    setElevationAsl(String(picked.elevationM));
    markManualEntry(`County 028 Reference (${picked.amenityName})`);
    setErrorMsg(picked.notice);
  };

  // Photo file selector
  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setErrorMsg('Selected photo exceeds 8MB limit. Please select a compressed image.');
      return;
    }

    setPhotoFileMeta({
      name: file.name,
      type: file.type || 'image/jpeg',
      size: file.size,
    });
    const reader = new FileReader();
    reader.onload = () => {
      setPhotoDataUrl(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  // Validate bounds in Elgeyo-Marakwet
  const validatePointBounds = (lat: number, lng: number, label: string) => {
    if (isNaN(lat) || isNaN(lng)) {
      throw new Error(`Invalid decimal numbers for ${label}.`);
    }
    if (lat < 0.25 || lat > 1.45 || lng < 35.2 || lng > 35.85) {
      throw new Error(
        `${label} (${lat.toFixed(4)}, ${lng.toFixed(4)}) is outside Elgeyo-Marakwet boundaries [0.25°N-1.45°N, 35.20°E-35.85°E].`
      );
    }
  };

  // Form Submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    let representativeLat = 0;
    let representativeLng = 0;
    let formattedCoordinates: any = null;

    try {
      if (geometryMode === 'Point') {
        const lat = parseFloat(pointLat);
        const lng = parseFloat(pointLng);
        validatePointBounds(lat, lng, 'Point Coordinates');
        representativeLat = lat;
        representativeLng = lng;
        formattedCoordinates = [lng, lat]; // GeoJSON standard [lng, lat]
      } else if (geometryMode === 'LineString') {
        const sLat = parseFloat(lineStart.lat);
        const sLng = parseFloat(lineStart.lng);
        validatePointBounds(sLat, sLng, 'Start Point');

        const eLat = parseFloat(lineEnd.lat);
        const eLng = parseFloat(lineEnd.lng);
        validatePointBounds(eLat, eLng, 'End Point');

        const lineCoords: [number, number][] = [[sLng, sLat]];

        lineWaypoints.forEach((w, idx) => {
          const wLat = parseFloat(w.lat);
          const wLng = parseFloat(w.lng);
          validatePointBounds(wLat, wLng, `Waypoint #${idx + 1}`);
          lineCoords.push([wLng, wLat]);
        });

        lineCoords.push([eLng, eLat]);
        formattedCoordinates = lineCoords;
        representativeLat = sLat;
        representativeLng = sLng;
      } else if (geometryMode === 'Polygon') {
        if (polyVertices.length < 3) {
          throw new Error('A polygon boundary requires at least 3 perimeter vertices.');
        }

        const ringCoords: [number, number][] = [];
        polyVertices.forEach((v, idx) => {
          const vLat = parseFloat(v.lat);
          const vLng = parseFloat(v.lng);
          validatePointBounds(vLat, vLng, `Vertex #${idx + 1}`);
          ringCoords.push([vLng, vLat]);
        });

        // Close polygon ring if not closed
        const first = ringCoords[0];
        const last = ringCoords[ringCoords.length - 1];
        if (first[0] !== last[0] || first[1] !== last[1]) {
          ringCoords.push([first[0], first[1]]);
        }

        formattedCoordinates = [ringCoords];
        representativeLat = parseFloat(polyVertices[0].lat);
        representativeLng = parseFloat(polyVertices[0].lng);
      }

      setSubmitting(true);

      // 1. Commit Geolocation & Spatial Features (strictly preserving Device GPS vs Manual Entry)
      await api.geolocateProject(projectId, {
        geometryType: geometryMode,
        coordinates: formattedCoordinates,
        elevationAsl: elevationAsl ? Number(elevationAsl) : undefined,
        verificationStatus: locationSourceType === 'device_gps' ? 'device_captured' : 'manual_entry',
        verificationSource,
        locationSourceType,
        accuracyMeters: locationSourceType === 'device_gps' ? accuracyMeters : null,
        capturedAt: locationSourceType === 'device_gps' ? capturedAt : null,
      });

      // 2. Upload On-site Photo if attached
      if (attachPhoto && photoDataUrl) {
        await api.uploadProjectPhoto(projectId, {
          photoUrl: photoDataUrl,
          caption: photoCaption || `Site verification photo for ${projectCode}`,
          stage: photoStage,
          photoType: photoStage,
          photoCategory,
          latitude: representativeLat,
          longitude: representativeLng,
          accuracyMeters: locationSourceType === 'device_gps' ? accuracyMeters : null,
          capturedAt: capturedAt || new Date().toISOString(),
          originalFileName: photoFileMeta?.name,
          originalMimeType: photoFileMeta?.type,
          originalFileSizeBytes: photoFileMeta?.size,
        });
      }

      // 3. Submit Field Progress Report if included
      if (attachProgress && progressSummary.trim()) {
        await api.submitProjectProgressReport(projectId, {
          progressPercentage,
          status: progressStatus,
          summary: progressSummary,
          milestonesAchieved,
          contractorOnSite,
        });
      }

      onSuccess({ latitude: representativeLat, longitude: representativeLng });
    } catch (err: any) {
      setErrorMsg(err.message || 'Error saving geolocation data.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden text-xs my-auto">
        {/* Header */}
        <div className="p-4 bg-[#0F2444] text-white flex items-center justify-between shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-[#C5A059]/20 text-[#C5A059] rounded-md font-bold">
                <Compass className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold tracking-tight">Field Engineering & Geolocation Desk</h3>
                <p className="text-[11px] text-slate-300 font-mono">
                  {projectCode} — {subCounty} / {ward} Ward
                </p>
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-300 hover:text-white p-1.5 hover:bg-white/10 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Project Context */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 shrink-0">
          <p className="font-bold text-slate-900 text-xs line-clamp-1">{projectTitle}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Record authorized spatial geometry, attach field inspection photos, and log milestone progress.
          </p>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto flex-1 space-y-5">
          {/* GEOMETRY MODE SELECTION TABS */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-2">
              1. Asset Spatial Geometry Type *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setGeometryMode('Point')}
                className={`p-3 rounded-lg border text-left transition-all ${
                  geometryMode === 'Point'
                    ? 'border-[#0F2444] bg-[#0F2444]/5 text-[#0F2444] ring-2 ring-[#0F2444]/20'
                    : 'border-slate-200 hover:border-slate-300 bg-white text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-xs flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#C5A059]" />
                    Point Site
                  </span>
                  {geometryMode === 'Point' && <CheckCircle2 className="w-3.5 h-3.5 text-[#0F2444]" />}
                </div>
                <p className="text-[10px] text-slate-500 leading-tight">
                  Single coordinates for clinics, boreholes, ECD centers, transformers
                </p>
              </button>

              <button
                type="button"
                onClick={() => setGeometryMode('LineString')}
                className={`p-3 rounded-lg border text-left transition-all ${
                  geometryMode === 'LineString'
                    ? 'border-[#0F2444] bg-[#0F2444]/5 text-[#0F2444] ring-2 ring-[#0F2444]/20'
                    : 'border-slate-200 hover:border-slate-300 bg-white text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-xs flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-blue-600" />
                    Route / Corridor
                  </span>
                  {geometryMode === 'LineString' && <CheckCircle2 className="w-3.5 h-3.5 text-[#0F2444]" />}
                </div>
                <p className="text-[10px] text-slate-500 leading-tight">
                  Linear alignment for roads, water distribution pipes, gravity furrows
                </p>
              </button>

              <button
                type="button"
                onClick={() => setGeometryMode('Polygon')}
                className={`p-3 rounded-lg border text-left transition-all ${
                  geometryMode === 'Polygon'
                    ? 'border-[#0F2444] bg-[#0F2444]/5 text-[#0F2444] ring-2 ring-[#0F2444]/20'
                    : 'border-slate-200 hover:border-slate-300 bg-white text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-xs flex items-center gap-1.5">
                    <Maximize2 className="w-3.5 h-3.5 text-emerald-600" />
                    Perimeter Area
                  </span>
                  {geometryMode === 'Polygon' && <CheckCircle2 className="w-3.5 h-3.5 text-[#0F2444]" />}
                </div>
                <p className="text-[10px] text-slate-500 leading-tight">
                  Boundary vertices for irrigation schemes, forest reserves, markets
                </p>
              </button>
            </div>
          </div>

          {/* COORDINATES CAPTURE DEPENDING ON MODE */}
          <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-4">
            {/* POINT MODE */}
            {geometryMode === 'Point' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-bold text-slate-800 text-xs">Single Asset Coordinates (WGS84)</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleAutoPickNearestAmenity}
                      className="px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded font-semibold text-[11px] hover:bg-emerald-100 flex items-center gap-1 transition-colors"
                      title="Auto-pick nearest health, education, water, market, or civic amenity"
                    >
                      <Sparkles className="w-3 h-3 text-emerald-600" />
                      <span>Auto-pick Amenity</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleCaptureGps('point', (lat, lng) => {
                          setPointLat(lat);
                          setPointLng(lng);
                        })
                      }
                      disabled={capturingGpsId === 'point'}
                      className="px-2.5 py-1 bg-blue-50 text-blue-800 border border-blue-200 rounded font-semibold text-[11px] hover:bg-blue-100 flex items-center gap-1"
                    >
                      <Navigation className={`w-3 h-3 ${capturingGpsId === 'point' ? 'animate-spin text-blue-600' : ''}`} />
                      <span>{capturingGpsId === 'point' ? 'Locking GPS...' : 'Detect Device GPS'}</span>
                    </button>
                  </div>
                </div>

                {autoPickedAmenity && (
                  <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-base">{getAmenityCategoryMeta(autoPickedAmenity.category).icon}</span>
                      <div>
                        <span className="font-bold text-slate-900 block leading-tight">{autoPickedAmenity.name}</span>
                        <span className="text-[10px] text-slate-500">{autoPickedAmenity.levelOrType} · {autoPickedAmenity.subCounty} ({autoPickedAmenity.ward} Ward)</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAutoPickedAmenity(null)}
                      className="text-slate-400 hover:text-slate-600 text-xs px-1"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Latitude (°N) *</label>
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="0.687000"
                      value={pointLat}
                      onChange={e => {
                        setPointLat(e.target.value);
                        markManualEntry('Manual Coordinate Input');
                      }}
                      className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono text-xs bg-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Longitude (°E) *</label>
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="35.513000"
                      value={pointLng}
                      onChange={e => {
                        setPointLng(e.target.value);
                        markManualEntry('Manual Coordinate Input');
                      }}
                      className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono text-xs bg-white tabular-nums"
                    />
                  </div>
                </div>

                {/* Quick Landmark Facility Presets */}
                <div className="pt-2 border-t border-slate-200">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                    Quick Reference Facility Coordinates (Recorded as Manual Entry):
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { name: 'Iten Referral Hosp', lat: '0.671900', lng: '35.508200' },
                      { name: 'Chebiemit Sub-County Hosp', lat: '0.902000', lng: '35.419000' },
                      { name: 'Tambach TVET Campus', lat: '0.603000', lng: '35.536000' },
                      { name: 'Tot Hospital', lat: '1.157000', lng: '35.654000' },
                      { name: 'Kaptarakwa Hosp', lat: '0.535000', lng: '35.495000' },
                      { name: 'Chepkorio ECDE', lat: '0.435000', lng: '35.509000' },
                      { name: 'Kamariny Hub', lat: '0.679000', lng: '35.511000' },
                    ].map(item => (
                      <button
                        key={item.name}
                        type="button"
                        onClick={() => {
                          setPointLat(item.lat);
                          setPointLng(item.lng);
                          markManualEntry(`Reference Facility Preset (${item.name})`);
                        }}
                        className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-200/80 hover:bg-[#14532D] hover:text-white text-slate-700 transition-colors"
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* LINESTRING MODE */}
            {geometryMode === 'LineString' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-800 text-xs">Route Alignment & Corridor Waypoints</span>
                    <span className="text-[11px] text-slate-500 block">
                      Calculated corridor length: <strong className="text-blue-900">{calculateLineDistance().toFixed(2)} km</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setLineWaypoints([
                        ...lineWaypoints,
                        {
                          id: `wp-${Date.now()}`,
                          label: `Intermediate Waypoint #${lineWaypoints.length + 1}`,
                          lat: '',
                          lng: '',
                        },
                      ])
                    }
                    className="px-2.5 py-1 bg-slate-200 text-slate-800 rounded font-semibold text-[11px] hover:bg-slate-300 flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Waypoint</span>
                  </button>
                </div>

                {/* Start Point */}
                <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800 text-[11px] flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      {lineStart.label}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCaptureGps('line-start', (lat, lng) => {
                          setLineStart({ ...lineStart, lat, lng });
                        })
                      }
                      className="text-[10px] text-blue-700 hover:underline flex items-center gap-1 font-semibold"
                    >
                      <Navigation className="w-2.5 h-2.5" />
                      GPS at Start
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="Start Lat (e.g. 0.680000)"
                      value={lineStart.lat}
                      onChange={e => setLineStart({ ...lineStart, lat: e.target.value })}
                      className="border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                    />
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="Start Lng (e.g. 35.500000)"
                      value={lineStart.lng}
                      onChange={e => setLineStart({ ...lineStart, lng: e.target.value })}
                      className="border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                    />
                  </div>
                </div>

                {/* Waypoints */}
                {lineWaypoints.map((wp, idx) => (
                  <div key={wp.id} className="p-3 bg-white rounded-lg border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800 text-[11px] flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                        {wp.label}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleCaptureGps(wp.id, (lat, lng) => {
                              const updated = [...lineWaypoints];
                              updated[idx] = { ...updated[idx], lat, lng };
                              setLineWaypoints(updated);
                            })
                          }
                          className="text-[10px] text-blue-700 hover:underline flex items-center gap-1 font-semibold"
                        >
                          <Navigation className="w-2.5 h-2.5" />
                          GPS
                        </button>
                        <button
                          type="button"
                          onClick={() => setLineWaypoints(lineWaypoints.filter(w => w.id !== wp.id))}
                          className="text-rose-600 hover:text-rose-800 p-0.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        step="any"
                        placeholder="Waypoint Lat"
                        value={wp.lat}
                        onChange={e => {
                          const updated = [...lineWaypoints];
                          updated[idx] = { ...updated[idx], lat: e.target.value };
                          setLineWaypoints(updated);
                        }}
                        className="border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                      />
                      <input
                        type="number"
                        step="any"
                        placeholder="Waypoint Lng"
                        value={wp.lng}
                        onChange={e => {
                          const updated = [...lineWaypoints];
                          updated[idx] = { ...updated[idx], lng: e.target.value };
                          setLineWaypoints(updated);
                        }}
                        className="border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                      />
                    </div>
                  </div>
                ))}

                {/* End Point */}
                <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800 text-[11px] flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                      {lineEnd.label}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCaptureGps('line-end', (lat, lng) => {
                          setLineEnd({ ...lineEnd, lat, lng });
                        })
                      }
                      className="text-[10px] text-blue-700 hover:underline flex items-center gap-1 font-semibold"
                    >
                      <Navigation className="w-2.5 h-2.5" />
                      GPS at End
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="End Lat (e.g. 0.710000)"
                      value={lineEnd.lat}
                      onChange={e => setLineEnd({ ...lineEnd, lat: e.target.value })}
                      className="border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                    />
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="End Lng (e.g. 35.540000)"
                      value={lineEnd.lng}
                      onChange={e => setLineEnd({ ...lineEnd, lng: e.target.value })}
                      className="border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* POLYGON MODE */}
            {geometryMode === 'Polygon' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-800 text-xs">Boundary Perimeter Vertices (Min 3 Points)</span>
                    <span className="text-[11px] text-slate-500 block">
                      Enclosed Land Area: <strong className="text-emerald-800">{calculatePolygonArea().toFixed(2)} Hectares</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPolyVertices([
                        ...polyVertices,
                        {
                          id: `v-${Date.now()}`,
                          label: `Vertex #${polyVertices.length + 1}`,
                          lat: '',
                          lng: '',
                        },
                      ])
                    }
                    className="px-2.5 py-1 bg-slate-200 text-slate-800 rounded font-semibold text-[11px] hover:bg-slate-300 flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Vertex</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {polyVertices.map((v, idx) => (
                    <div key={v.id} className="p-2.5 bg-white rounded-lg border border-slate-200">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-semibold text-slate-700 text-[11px]">{v.label}</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleCaptureGps(v.id, (lat, lng) => {
                                const updated = [...polyVertices];
                                updated[idx] = { ...updated[idx], lat, lng };
                                setPolyVertices(updated);
                              })
                            }
                            className="text-[10px] text-blue-700 hover:underline flex items-center gap-1 font-semibold"
                          >
                            <Navigation className="w-2.5 h-2.5" />
                            GPS
                          </button>
                          {polyVertices.length > 3 && (
                            <button
                              type="button"
                              onClick={() => setPolyVertices(polyVertices.filter(item => item.id !== v.id))}
                              className="text-rose-600 hover:text-rose-800 p-0.5"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          step="any"
                          required
                          placeholder="Latitude"
                          value={v.lat}
                          onChange={e => {
                            const updated = [...polyVertices];
                            updated[idx] = { ...updated[idx], lat: e.target.value };
                            setPolyVertices(updated);
                          }}
                          className="border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                        />
                        <input
                          type="number"
                          step="any"
                          required
                          placeholder="Longitude"
                          value={v.lng}
                          onChange={e => {
                            const updated = [...polyVertices];
                            updated[idx] = { ...updated[idx], lng: e.target.value };
                            setPolyVertices(updated);
                          }}
                          className="border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Verification Metadata & Explicit Coordinate Provenance */}
            <div className="pt-2 border-t border-slate-200 space-y-2.5">
              <div
                className={`px-3 py-2 rounded-lg border text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                  locationSourceType === 'device_gps'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <span className="font-semibold">
                  Source Provenance:{' '}
                  {locationSourceType === 'device_gps'
                    ? 'Verified Device GPS Capture'
                    : 'Manual Coordinate Entry / Reference Pick'}
                </span>
                <span className="font-mono text-[10px] tabular-nums">
                  {locationSourceType === 'device_gps' && accuracyMeters !== null
                    ? `±${Math.round(accuracyMeters)}m · ${capturedAt ? new Date(capturedAt).toLocaleTimeString() : 'Live'}`
                    : 'Distinguished from live on-site GPS'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Elevation (m ASL)</label>
                  <input
                    type="number"
                    placeholder="2400"
                    value={elevationAsl}
                    onChange={e => setElevationAsl(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono text-xs bg-white tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Capture Source Classification *</label>
                  <select
                    value={locationSourceType === 'device_gps' ? 'device_captured' : 'manual_entry'}
                    onChange={e => {
                      if (e.target.value === 'manual_entry') {
                        markManualEntry('Manual Coordinate Entry');
                      } else {
                        setVerificationStatus(e.target.value);
                      }
                    }}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white font-medium"
                  >
                    <option value="manual_entry">Manual Coordinate Entry / Map Pick</option>
                    <option value="device_captured" disabled={locationSourceType !== 'device_gps'}>
                      Device GPS Capture (Requires Live Sensor Lock)
                    </option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 2: ON-SITE INSPECTION PHOTO UPLOAD */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800 text-xs">
                <input
                  type="checkbox"
                  checked={attachPhoto}
                  onChange={e => setAttachPhoto(e.target.checked)}
                  className="rounded text-[#14532D] focus:ring-[#14532D]"
                />
                <Camera className="w-4 h-4 text-[#C5A059]" />
                <span>Attach On-Site Geo-Tagged Inspection Photo</span>
              </label>
              {attachPhoto && (
                <span className="text-[10px] text-amber-700 font-semibold">
                  Awaiting Engineer Verification
                </span>
              )}
            </div>

            {attachPhoto && (
              <div className="space-y-3 pt-2">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="px-3 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg cursor-pointer text-slate-800 font-semibold text-xs flex items-center gap-1.5 transition-colors">
                    <Camera className="w-3.5 h-3.5" />
                    <span>Choose Photo / Camera</span>
                    <input type="file" accept="image/*" capture="environment" onChange={handlePhotoSelect} className="hidden" />
                  </label>
                  {photoDataUrl && (
                    <span className="text-emerald-700 text-[11px] font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {photoFileMeta
                        ? `${photoFileMeta.name} (${Math.round(photoFileMeta.size / 1024)} KB) — ready for upload`
                        : 'Photo Loaded Ready for Upload'}
                    </span>
                  )}
                </div>

                {photoDataUrl && (
                  <div className="relative w-32 h-24 rounded-lg overflow-hidden border border-slate-300 shadow-sm">
                    <img src={photoDataUrl} alt="Inspection Preview" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoDataUrl('');
                        setPhotoFileMeta(null);
                      }}
                      className="absolute top-1 right-1 p-1 bg-black/60 text-white rounded-full hover:bg-black"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Evidence Category *</label>
                    <select
                      value={photoCategory}
                      onChange={e => setPhotoCategory(e.target.value as any)}
                      className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
                    >
                      <option value="before_project">Before Project (Baseline)</option>
                      <option value="during_implementation">During Implementation</option>
                      <option value="after_completion">After Completion</option>
                      <option value="inspection">Field Inspection</option>
                      <option value="defect">Defect / Snag Evidence</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Inspection Stage *</label>
                    <select
                      value={photoStage}
                      onChange={e => setPhotoStage(e.target.value)}
                      className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
                    >
                      <option value="site_survey">Preliminary Site Survey</option>
                      <option value="work_in_progress">Work in Progress (Substructure/Superstructure)</option>
                      <option value="quality_inspection">Technical Quality & Safety Check</option>
                      <option value="completion_evidence">Project Practical Completion</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Photo Caption</label>
                    <input
                      type="text"
                      placeholder="e.g. Culvert ring placement at chainage 2+400"
                      value={photoCaption}
                      onChange={e => setPhotoCaption(e.target.value)}
                      className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* SECTION 3: FIELD PROGRESS & INSPECTION REPORT */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800 text-xs">
                <input
                  type="checkbox"
                  checked={attachProgress}
                  onChange={e => setAttachProgress(e.target.checked)}
                  className="rounded text-[#0F2444] focus:ring-[#0F2444]"
                />
                <FileText className="w-4 h-4 text-blue-600" />
                <span>Log Field Progress & Engineer Inspection Report</span>
              </label>
              {attachProgress && (
                <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">
                  Progress Audit
                </span>
              )}
            </div>

            {attachProgress && (
              <div className="space-y-3 pt-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Physical Progress ({progressPercentage}%) *
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      value={progressPercentage}
                      onChange={e => setProgressPercentage(Number(e.target.value))}
                      className="w-full accent-[#0F2444]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Execution Status *</label>
                    <select
                      value={progressStatus}
                      onChange={e => setProgressStatus(e.target.value)}
                      className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white font-medium"
                    >
                      <option value="on_schedule">On Schedule</option>
                      <option value="delayed">Delayed / Sluggish</option>
                      <option value="stalled">Stalled / Suspended</option>
                      <option value="completed">Completed / Awaiting Handover</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Contractor On-Site</label>
                    <select
                      value={contractorOnSite ? 'yes' : 'no'}
                      onChange={e => setContractorOnSite(e.target.value === 'yes')}
                      className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
                    >
                      <option value="yes">Yes — Active on Site</option>
                      <option value="no">No — Site Inactive</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Field Engineer Findings & Inspection Summary *
                  </label>
                  <textarea
                    rows={2}
                    required={attachProgress}
                    placeholder="Summarize ongoing works observed, quality compliance, material delivery, labor force size..."
                    value={progressSummary}
                    onChange={e => setProgressSummary(e.target.value)}
                    className="w-full border border-slate-300 rounded px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Key Milestones Achieved or Blockers
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Sub-base compaction passed test; heavy rains caused 2-day work stoppage"
                    value={milestonesAchieved}
                    onChange={e => setMilestonesAchieved(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
            <span className="text-[11px] text-slate-500">
              Changes sync automatically to County GIS map and central project ledger.
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 bg-[#0F2444] text-white rounded-lg font-semibold hover:bg-[#183B70] flex items-center gap-1.5 shadow-sm transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-[#C5A059]" />
                <span>{submitting ? 'Committing Authoritative Data...' : 'Commit Spatial & Inspection Record'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
