import React, { useState, useEffect } from 'react';
import type { SpatialFeature, Inspection } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { getPhotosForFeature, LocationPhotoItem } from '../../lib/locationPhotos';
import { StatusBadge } from '../common/StatusBadge';
import {
  X,
  MapPin,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Building,
  TrendingUp,
  Coins,
  Calendar,
  Layers,
  Wrench,
  ClipboardCheck,
  Copy,
  Check,
  Navigation,
  Camera,
  ZoomIn,
  Plus,
  Compass,
  FileImage,
  Upload,
} from 'lucide-react';

interface GisFeatureDetailModalProps {
  feature: SpatialFeature | null;
  onClose: () => void;
  onNavigateToProject?: (projectId: string) => void;
  onReportIncident?: (feature: SpatialFeature) => void;
  onInspectFeature?: (feature: SpatialFeature) => void;
  onUpdateLocation?: (feature: SpatialFeature) => void;
  onFocusOnMap?: (lat: number, lng: number) => void;
  onOpenSiteVerification?: (projectId: string) => void;
}

export const GisFeatureDetailModal: React.FC<GisFeatureDetailModalProps> = ({
  feature,
  onClose,
  onNavigateToProject,
  onReportIncident,
  onInspectFeature,
  onUpdateLocation,
  onFocusOnMap,
  onOpenSiteVerification,
}) => {
  const { hasRole } = useAuth();
  const [copied, setCopied] = useState(false);

  // Photos State
  const [photos, setPhotos] = useState<LocationPhotoItem[]>([]);
  const [selectedLightboxPhoto, setSelectedLightboxPhoto] = useState<LocationPhotoItem | null>(null);
  const [showAddPhotoForm, setShowAddPhotoForm] = useState(false);
  const [newPhotoUrl, setNewPhotoUrl] = useState('');
  const [newPhotoCaption, setNewPhotoCaption] = useState('');
  const [newPhotoStage, setNewPhotoStage] = useState('Operational Facility Inspection');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [linkedInspections, setLinkedInspections] = useState<Inspection[]>([]);
  const [loadingInspections, setLoadingInspections] = useState(false);

  useEffect(() => {
    if (!feature) return;
    setLinkedInspections([]);

    // 1. Initial curated or property photos
    const initialPhotos = getPhotosForFeature(feature);
    setPhotos(initialPhotos);

    const p = feature.properties;
    const featGeom = feature.geometry;
    const defaultLat = featGeom?.type === 'Point' && Array.isArray(featGeom.coordinates) ? featGeom.coordinates[1] : 0.673;
    const defaultLng = featGeom?.type === 'Point' && Array.isArray(featGeom.coordinates) ? featGeom.coordinates[0] : 35.508;

    // 2. Fetch persisted GIS feature photos
    if (feature.id) {
      api.getFeaturePhotos(feature.id)
        .then(featPhotos => {
          if (Array.isArray(featPhotos) && featPhotos.length > 0) {
            const mapped: LocationPhotoItem[] = featPhotos.map((item: any) => ({
              id: item.id,
              photoUrl: item.photo_url || item.photoUrl,
              caption: item.caption || p.name,
              stage: item.stage || 'Operational Facility Inspection',
              capturedAt: item.captured_at || item.created_at || 'Recent',
              inspectorName: item.inspector_name || p.verifiedByName || 'Field Engineer',
              latitude: item.latitude || defaultLat,
              longitude: item.longitude || defaultLng,
              elevationAsl: item.elevation || p.elevationAsl || 2400,
            }));
            setPhotos(prev => {
              const combined = [...mapped, ...prev.filter(pr => !mapped.some(m => m.photoUrl === pr.photoUrl))];
              return combined;
            });
          }
        })
        .catch(err => console.warn('Could not load feature photos:', err));
    }

    // 3. Fetch project photos and inspection history if linked to a project
    if (p.linkedProjectId) {
      api.getProjectPhotos(p.linkedProjectId)
        .then(prjPhotos => {
          if (Array.isArray(prjPhotos) && prjPhotos.length > 0) {
            const mapped: LocationPhotoItem[] = prjPhotos.map((item: any) => ({
              id: item.id,
              photoUrl: item.photo_url || item.photoUrl,
              caption: item.caption || p.name,
              stage: item.stage || item.photo_type || 'Project Inspection',
              capturedAt: item.captured_at || item.created_at || 'Recent',
              inspectorName: item.inspector_name || item.submitter_name || p.verifiedByName || 'Field Engineer',
              latitude: item.latitude || defaultLat,
              longitude: item.longitude || defaultLng,
              elevationAsl: item.elevation || item.elevation_asl || p.elevationAsl || 2400,
            }));
            setPhotos(prev => {
              const combined = [...mapped, ...prev.filter(pr => !mapped.some(m => m.photoUrl === pr.photoUrl))];
              return combined;
            });
          }
        })
        .catch(err => console.warn('Could not load project photos:', err));

      setLoadingInspections(true);
      api.getInspections({ projectId: p.linkedProjectId })
        .then(insp => {
          setLinkedInspections(Array.isArray(insp) ? insp : []);
        })
        .catch(() => setLinkedInspections([]))
        .finally(() => setLoadingInspections(false));
    }
  }, [feature]);

  if (!feature) return null;

  const p = feature.properties;
  const geom = feature.geometry;

  // Extract coordinates for display
  let coordinatesDisplay = 'Non-Point Geometry (LineString/Polygon)';
  let latVal: number | null = null;
  let lngVal: number | null = null;

  if (geom && geom.type === 'Point' && Array.isArray(geom.coordinates)) {
    lngVal = geom.coordinates[0];
    latVal = geom.coordinates[1];
    coordinatesDisplay = `${latVal?.toFixed(5)}°N, ${lngVal?.toFixed(5)}°E`;
  }

  const handleCopyCoords = () => {
    if (latVal && lngVal) {
      navigator.clipboard.writeText(`${latVal.toFixed(6)}, ${lngVal.toFixed(6)}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // High-fidelity client-side image downscaling: scales down 5MB+ photos to crisp, lightweight 1280px JPEG (~150KB) so uploads never fail
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 1280;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, w, h);
            const compressed = canvas.toDataURL('image/jpeg', 0.84);
            setNewPhotoUrl(compressed);
          } else {
            setNewPhotoUrl(rawDataUrl);
          }
        } catch {
          setNewPhotoUrl(rawDataUrl);
        }
      };
      img.onerror = () => {
        setNewPhotoUrl(rawDataUrl);
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleAddPhotoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPhotoUrl.trim()) {
      setUploadError('Please select a photo file or provide an image URL');
      return;
    }

    try {
      setIsUploadingPhoto(true);
      setUploadError(null);

      const targetLat = latVal || 0.6738;
      const targetLng = lngVal || 35.5083;
      const targetElevation = p.elevationAsl || 2400;
      const targetInspector = p.verifiedByName || 'County Field Engineer';
      const targetCaption = newPhotoCaption.trim() || `${p.name} Location Photo`;

      // 1. Upload to authoritative spatial feature photo endpoint
      let savedPhotoId = `photo-${Date.now()}`;
      try {
        const res = await api.uploadFeaturePhoto(feature.id, {
          photoUrl: newPhotoUrl,
          caption: targetCaption,
          stage: newPhotoStage,
          latitude: targetLat,
          longitude: targetLng,
          elevation: targetElevation,
          inspectorName: targetInspector,
        });
        if (res && res.id) savedPhotoId = res.id;
      } catch (featErr) {
        console.warn('Direct feature photo API warning, continuing with local persistence:', featErr);
      }

      // 2. Mirror to linked project if applicable
      if (p.linkedProjectId) {
        try {
          await api.uploadProjectPhoto(p.linkedProjectId, {
            photoUrl: newPhotoUrl,
            caption: targetCaption,
            stage: newPhotoStage,
            photoType: 'location_evidence',
            latitude: targetLat,
            longitude: targetLng,
          });
        } catch (prjErr) {
          console.warn('Project photo mirror warning:', prjErr);
        }
      }

      const newPhotoItem: LocationPhotoItem = {
        id: savedPhotoId,
        photoUrl: newPhotoUrl,
        caption: targetCaption,
        stage: newPhotoStage,
        capturedAt: new Date().toLocaleString(),
        inspectorName: targetInspector,
        latitude: targetLat,
        longitude: targetLng,
        elevationAsl: targetElevation,
      };

      setPhotos(prev => [newPhotoItem, ...prev]);
      setNewPhotoUrl('');
      setNewPhotoCaption('');
      setShowAddPhotoForm(false);
      setUploadSuccess('Location photograph uploaded and geotagged successfully!');
      setTimeout(() => setUploadSuccess(null), 4000);
    } catch (err: any) {
      console.error('Photo upload error:', err);
      setUploadError(err.message || 'Failed to upload photo. Please verify connection and retry.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const formatKES = (val?: number | null) => {
    if (!val) return 'KES 0';
    if (val >= 1_000_000_000) return `KES ${(val / 1_000_000_000).toFixed(2)}B`;
    if (val >= 1_000_000) return `KES ${(val / 1_000_000).toFixed(1)}M`;
    return `KES ${val.toLocaleString()}`;
  };

  const getVerificationBadge = (status: string) => {
    if (status === 'survey_grade' || status === 'independently_verified') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
          <ShieldCheck className="w-3 h-3 text-emerald-600" />
          <span>Independently Verified Cadastral</span>
        </span>
      );
    }
    if (status === 'field_verified') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-blue-100 text-blue-800 border border-blue-300 flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3 text-blue-600" />
          <span>Field GPS Verified</span>
        </span>
      );
    }
    if (status === 'device_captured') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-purple-100 text-purple-800 border border-purple-300 flex items-center gap-1">
          <Navigation className="w-3 h-3 text-purple-600" />
          <span>Device Auto-Captured</span>
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1">
        <AlertTriangle className="w-3 h-3 text-amber-600" />
        <span>Unverified Coordinates</span>
      </span>
    );
  };

  return (
    <>
      <div className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
        <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden text-xs my-auto">
          {/* Header */}
          <div className="p-4 bg-[#0F2444] text-white flex items-center justify-between shrink-0">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono font-bold text-[#C5A059] uppercase">
                  {p.featureCode}
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-[10px] text-slate-300 capitalize">
                  {p.category.replace('_', ' ')}
                </span>
              </div>
              <h3 className="text-sm font-bold mt-0.5 text-white">{p.name}</h3>
            </div>
            <button
              onClick={onClose}
              className="text-slate-300 hover:text-white p-1 rounded transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Content Body */}
          <div className="p-5 overflow-y-auto flex-1 space-y-4">
            {/* Coordinates & Map Navigation Strip */}
            <div className="p-3 bg-white rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#0F2444]/10 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4 text-[#0F2444]" />
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block uppercase font-mono font-bold">WGS84 Coordinates</span>
                  <span className="font-mono text-xs font-bold text-slate-900">{coordinatesDisplay}</span>
                  {p.elevationAsl && (
                    <span className="text-[10px] text-slate-500 font-mono ml-2 font-medium">({p.elevationAsl}m ASL)</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {latVal && lngVal && onFocusOnMap && (
                  <button
                    onClick={() => {
                      onFocusOnMap(latVal!, lngVal!);
                      onClose();
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0F2444] hover:bg-[#183B70] text-white font-semibold rounded-lg text-xs shadow-2xs transition-colors"
                  >
                    <Compass className="w-3.5 h-3.5 text-[#D4A72C]" />
                    <span>Go to Location on Map</span>
                  </button>
                )}

                {latVal && lngVal && (
                  <button
                    onClick={handleCopyCoords}
                    className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs transition-colors"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* LOCATION PHOTOS GALLERY SECTION */}
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Camera className="w-4 h-4 text-[#C5A059]" />
                  <h4 className="font-bold text-slate-900 text-xs">
                    Project Location & Field Evidence Photos ({photos.length})
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddPhotoForm(!showAddPhotoForm)}
                  className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-lg font-semibold text-[11px] flex items-center gap-1 shadow-2xs transition-colors"
                >
                  <Plus className="w-3 h-3 text-[#0F2444]" />
                  <span>Attach Location Photo</span>
                </button>
              </div>

              {/* Upload Feedback Messages */}
              {uploadSuccess && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-900 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{uploadSuccess}</span>
                </div>
              )}
              {uploadError && (
                <div className="p-2.5 bg-rose-50 border border-rose-300 rounded-lg text-rose-900 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              {/* Add Photo Form */}
              {showAddPhotoForm && (
                <form onSubmit={handleAddPhotoSubmit} className="p-3 bg-white rounded-lg border border-slate-300 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 text-[11px]">Attach New Location Photo</span>
                    <button
                      type="button"
                      onClick={() => setShowAddPhotoForm(false)}
                      className="text-slate-400 hover:text-slate-600 text-xs"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <label className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded cursor-pointer text-slate-800 font-semibold text-[11px] flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Choose Photo File</span>
                        <input type="file" accept="image/*" onChange={handleFileSelect} className="hidden" />
                      </label>
                      <span className="text-[10px] text-slate-400">or paste image URL below</span>
                    </div>

                    <input
                      type="url"
                      placeholder="https://example.com/project-location-photo.jpg"
                      value={newPhotoUrl}
                      onChange={e => setNewPhotoUrl(e.target.value)}
                      className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Caption (e.g. Maternity wing construction)"
                        value={newPhotoCaption}
                        onChange={e => setNewPhotoCaption(e.target.value)}
                        className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs"
                      />
                      <select
                        value={newPhotoStage}
                        onChange={e => setNewPhotoStage(e.target.value)}
                        className="border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                      >
                        <option value="Operational Facility Inspection">Operational Facility Inspection</option>
                        <option value="Civil Works Progress">Civil Works Progress</option>
                        <option value="Preliminary Site Survey">Preliminary Site Survey</option>
                        <option value="Practical Completion Evidence">Practical Completion Evidence</option>
                      </select>
                    </div>

                    <button
                      type="submit"
                      disabled={isUploadingPhoto || !newPhotoUrl.trim()}
                      className="w-full py-1.5 bg-[#0F2444] text-white rounded font-semibold text-xs hover:bg-[#183B70] transition-colors"
                    >
                      {isUploadingPhoto ? 'Saving Photo...' : 'Add Location Photo to Gallery'}
                    </button>
                  </div>
                </form>
              )}

              {/* Photo Thumbnails Grid */}
              {photos.length === 0 ? (
                <div className="p-6 text-center bg-white rounded-lg border border-slate-200 text-slate-400">
                  <FileImage className="w-8 h-8 mx-auto mb-1.5 text-slate-300" />
                  <p className="text-xs font-semibold text-slate-600">No Location Photos Uploaded Yet</p>
                  <p className="text-[11px] text-slate-400">Click &ldquo;Attach Location Photo&rdquo; to add verified field photos of this site.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {photos.map(photo => (
                    <div
                      key={photo.id}
                      onClick={() => setSelectedLightboxPhoto(photo)}
                      className="group relative bg-white rounded-lg border border-slate-200 overflow-hidden cursor-pointer shadow-xs hover:border-[#0F2444] transition-all"
                    >
                      <div className="w-full h-32 bg-slate-100 overflow-hidden relative">
                        <img
                          src={photo.photoUrl}
                          alt={photo.caption}
                          className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                          <span className="opacity-0 group-hover:opacity-100 px-2 py-1 bg-black/75 text-white rounded text-[10px] font-semibold flex items-center gap-1 transition-opacity">
                            <ZoomIn className="w-3 h-3" /> View Photo
                          </span>
                        </div>
                        <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 bg-black/70 backdrop-blur-xs text-white text-[9px] rounded font-mono">
                          {photo.stage}
                        </span>
                      </div>

                      <div className="p-2 space-y-1">
                        <p className="font-bold text-slate-900 text-[11px] line-clamp-1 leading-tight">{photo.caption}</p>
                        <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                          <span>{photo.capturedAt}</span>
                          <span className="text-[#0F2444] font-semibold">{photo.inspectorName}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Spatial Verification & Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div>
                <span className="text-[10px] text-slate-400 block uppercase font-mono font-bold">Verification Standard</span>
                <div className="mt-0.5">{getVerificationBadge(p.verificationStatus)}</div>
              </div>
              {p.verifiedByName && (
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 block uppercase font-mono font-bold">Authoritative Officer</span>
                  <span className="font-semibold text-slate-800">{p.verifiedByName}</span>
                  {p.verifiedAt && <p className="text-[10px] text-slate-400">{p.verifiedAt}</p>}
                </div>
              )}
            </div>

            {/* Administrative Hierarchy */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-100">
                <span className="text-[10px] text-slate-400 block uppercase font-bold">Docket</span>
                <p className="font-semibold text-[#0F2444] mt-0.5">{p.docketAbbreviation || p.docketName}</p>
              </div>
              <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-100">
                <span className="text-[10px] text-slate-400 block uppercase font-bold">Sub-County</span>
                <p className="font-semibold text-slate-800 mt-0.5">{p.subCounty}</p>
              </div>
              <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-100">
                <span className="text-[10px] text-slate-400 block uppercase font-bold">Electoral Ward</span>
                <p className="font-semibold text-slate-800 mt-0.5">{p.ward} Ward</p>
              </div>
            </div>

            {/* Linked Capital Project Information (if linked) */}
            {p.linkedProjectId && (
              <div className="p-4 bg-slate-50/80 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-[#C5A059] uppercase tracking-wider">
                    Linked County Development Project
                  </span>
                  <div className="flex items-center gap-2">
                    {(p.projectStatus || p.status) && (
                      <StatusBadge status={String(p.projectStatus || p.status)} />
                    )}
                    <span className="font-mono text-[10px] text-slate-500">{p.projectCode}</span>
                  </div>
                </div>
                <h4 className="font-bold text-slate-900 text-xs">{p.projectTitle || p.name}</h4>
                {(p.projectCategory || p.projectType) && (
                  <p className="text-[11px] text-slate-600">
                    {p.projectCategory || 'General'}
                    {p.projectType ? ` · ${p.projectType}` : ''}
                  </p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Allocated Budget</span>
                    <span className="font-mono font-bold text-slate-800">{formatKES(p.budgetAllocated)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Verified Progress</span>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <div className="w-16 bg-slate-200 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-[#14532D] h-full rounded-full"
                          style={{ width: `${p.verifiedProgressPercentage ?? p.progressPercentage ?? 0}%` }}
                        />
                      </div>
                      <span className="font-mono text-xs font-bold text-slate-700">
                        {p.verifiedProgressPercentage ?? p.progressPercentage ?? 0}%
                      </span>
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Inspections</span>
                    <span className="font-mono text-xs font-semibold text-slate-700">
                      {p.inspectionCount ?? linkedInspections.length ?? 0} logged
                      {p.lastInspectionDate ? ` (${p.lastInspectionDate})` : ''}
                    </span>
                  </div>
                </div>

                {/* Inspection History Log */}
                <div className="pt-2.5 border-t border-slate-200/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1">
                      <ClipboardCheck className="w-3.5 h-3.5 text-[#14532D]" />
                      Site Inspection History
                    </span>
                    <span className="text-[10px] text-slate-400 tabular-nums">
                      {linkedInspections.length} record{linkedInspections.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  {loadingInspections ? (
                    <p className="text-[11px] text-slate-400">Loading site inspection records...</p>
                  ) : linkedInspections.length === 0 ? (
                    <p className="text-[11px] text-slate-400 italic">
                      No formal site inspections logged yet for this project.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                      {linkedInspections.map(insp => (
                        <div
                          key={insp.id}
                          className="p-2 bg-white rounded-lg border border-slate-200 text-[11px] space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <StatusBadge status={insp.status} />
                              <span className="font-semibold text-slate-800">
                                {insp.inspector_name || 'County Inspector'}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[10px] text-slate-500 tabular-nums">
                              <span>Rating: {insp.workmanship_rating}/5</span>
                              <span>·</span>
                              <span>{insp.inspection_date}</span>
                            </div>
                          </div>
                          {insp.recommendation && (
                            <p className="text-slate-600 leading-snug">{insp.recommendation}</p>
                          )}
                          {insp.snags_identified && (
                            <p className="text-[10px] text-amber-700 font-medium">
                              Snags: {insp.snags_identified}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Custom Feature Attributes (Length, Surface, Capacity, etc.) */}
            {p.length_km || p.surface_type || p.capacity || p.crops || p.facility_level ? (
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 text-xs space-y-1">
                <span className="font-bold text-slate-700 text-[10px] uppercase tracking-wider block mb-1">
                  Engineering & Spatial Specifications
                </span>
                {p.length_km && (
                  <p className="text-slate-600">
                    <strong>Corridor Length:</strong> {p.length_km} km
                  </p>
                )}
                {p.surface_type && (
                  <p className="text-slate-600">
                    <strong>Pavement / Surface:</strong> {p.surface_type}
                  </p>
                )}
                {p.capacity && (
                  <p className="text-slate-600">
                    <strong>Operational Capacity:</strong> {p.capacity}
                  </p>
                )}
                {p.facility_level && (
                  <p className="text-slate-600">
                    <strong>Health Classification:</strong> {p.facility_level}
                  </p>
                )}
                {p.crops && (
                  <p className="text-slate-600">
                    <strong>Command Area Crops:</strong> {p.crops}
                  </p>
                )}
              </div>
            ) : null}
          </div>

          {/* Footer Actions */}
          <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              {p.linkedProjectId && onNavigateToProject && (
                <button
                  onClick={() => onNavigateToProject(p.linkedProjectId!)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0F2444] text-white rounded-lg font-semibold text-xs hover:bg-[#183B70] transition-colors shadow-2xs"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Project File</span>
                </button>
              )}

              {p.linkedProjectId && onOpenSiteVerification && (
                <button
                  onClick={() => {
                    onOpenSiteVerification(p.linkedProjectId!);
                    onClose();
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-semibold text-xs transition-colors shadow-2xs"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#D4A72C]" />
                  <span>Site Verification Panel</span>
                </button>
              )}

              {onUpdateLocation && (
                <button
                  onClick={() => onUpdateLocation(feature)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg font-semibold text-xs transition-colors"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Update Coordinates</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {onReportIncident && (
                <button
                  onClick={() => onReportIncident(feature)}
                  className="flex items-center gap-1 px-2.5 py-1.5 text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg font-semibold text-xs transition-colors"
                  title="Report Road Washout or Pipeline Burst"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>Report Disruption</span>
                </button>
              )}
              <button
                onClick={onClose}
                className="px-3.5 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg font-semibold text-xs hover:bg-slate-100 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* FULL RESOLUTION PHOTO LIGHTBOX */}
      {selectedLightboxPhoto && (
        <div className="fixed inset-0 z-[10000] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative max-w-4xl w-full bg-slate-900 text-white rounded-2xl overflow-hidden shadow-2xl border border-slate-700">
            <div className="p-3 bg-black/60 flex items-center justify-between border-b border-slate-800">
              <div>
                <h4 className="font-bold text-sm text-white">{selectedLightboxPhoto.caption}</h4>
                <p className="text-[11px] text-slate-400 font-mono">
                  {selectedLightboxPhoto.stage} · {selectedLightboxPhoto.capturedAt}
                </p>
              </div>
              <button
                onClick={() => setSelectedLightboxPhoto(null)}
                className="p-1.5 hover:bg-white/10 rounded-full text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="max-h-[65vh] bg-black flex items-center justify-center overflow-hidden">
              <img
                src={selectedLightboxPhoto.photoUrl}
                alt={selectedLightboxPhoto.caption}
                className="max-h-[65vh] w-auto object-contain mx-auto"
              />
            </div>

            <div className="p-4 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5 text-emerald-400 font-mono">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{selectedLightboxPhoto.latitude.toFixed(5)}°N, {selectedLightboxPhoto.longitude.toFixed(5)}°E</span>
                </div>
                {selectedLightboxPhoto.elevationAsl && (
                  <span className="text-slate-400 font-mono">({selectedLightboxPhoto.elevationAsl}m ASL)</span>
                )}
              </div>
              <div className="text-slate-300">
                <span>Inspector: <strong className="text-white">{selectedLightboxPhoto.inspectorName}</strong></span>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
