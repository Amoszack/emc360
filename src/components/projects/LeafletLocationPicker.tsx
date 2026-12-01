import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { MapPin, Navigation, RotateCcw } from 'lucide-react';
import { COUNTY_EXTENT_BOUNDS, VERIFIED_COUNTY_BOUNDARY_RING } from '../gis/CountyMap';
import {
  autoPickCountyLocation,
  isInsideElgeyoMarakwet,
  resolveCountyLocationFromCoords,
} from '../../lib/locationAutoPick';

export interface ResolvedLocationInfo {
  lat: number;
  lng: number;
  subCounty: 'Keiyo North' | 'Keiyo South' | 'Marakwet East' | 'Marakwet West';
  ward: string;
  amenityName: string;
  notice: string;
  usedFallback?: boolean;
}

interface LeafletLocationPickerProps {
  latitude: string | number | null | undefined;
  longitude: string | number | null | undefined;
  onChange: (lat: number, lng: number) => void;
  preferredSubCounty?: string;
  preferredWard?: string;
  onLocationResolved?: (info: ResolvedLocationInfo) => void;
  heightClass?: string;
}

const DEFAULT_ITEN_LAT = 0.6731;
const DEFAULT_ITEN_LNG = 35.5081;

export const LeafletLocationPicker: React.FC<LeafletLocationPickerProps> = ({
  latitude,
  longitude,
  onChange,
  preferredSubCounty,
  preferredWard,
  onLocationResolved,
  heightClass = 'h-56',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const onResolvedRef = useRef(onLocationResolved);
  const [gpsStatus, setGpsStatus] = useState<{ type: 'info' | 'success' | 'warn'; text: string } | null>(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onResolvedRef.current = onLocationResolved;
  }, [onLocationResolved]);

  const parsedLat = latitude !== undefined && latitude !== null && latitude !== '' ? Number(latitude) : NaN;
  const parsedLng = longitude !== undefined && longitude !== null && longitude !== '' ? Number(longitude) : NaN;
  const hasValidCoords = isInsideElgeyoMarakwet(parsedLat, parsedLng);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialLat = hasValidCoords ? parsedLat : DEFAULT_ITEN_LAT;
    const initialLng = hasValidCoords ? parsedLng : DEFAULT_ITEN_LNG;

    const map = L.map(containerRef.current, {
      center: [initialLat, initialLng],
      zoom: hasValidCoords ? 13 : 10,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      minZoom: 8,
      maxZoom: 18,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png', {
      subdomains: 'abcd',
      maxZoom: 19,
    }).addTo(map);

    // Draw Elgeyo-Marakwet perimeter outline for geographical guidance
    L.geoJSON(
      {
        type: 'Feature',
        properties: { name: 'Elgeyo-Marakwet County' },
        geometry: {
          type: 'Polygon',
          coordinates: [VERIFIED_COUNTY_BOUNDARY_RING],
        },
      } as any,
      {
        style: {
          color: '#14532D',
          weight: 2,
          dashArray: '6, 4',
          fillColor: '#10B981',
          fillOpacity: 0.05,
        },
        interactive: false,
      }
    ).addTo(map);

    if (!hasValidCoords) {
      map.fitBounds(COUNTY_EXTENT_BOUNDS, { padding: [16, 16], maxZoom: 10 });
    }

    const pinIcon = L.divIcon({
      html: `<div class="w-6 h-6 rounded-full bg-[#14532D] border-2 border-[#D4A72C] shadow-md flex items-center justify-center text-white text-[11px] font-bold">📍</div>`,
      className: 'emc-location-picker-pin',
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });

    const emitResolvedFromPoint = (lat: number, lng: number) => {
      const resolved = resolveCountyLocationFromCoords(lat, lng);
      const notice = `Picked ${resolved.subCounty} · ${resolved.ward} Ward (nearest landmark: ${resolved.nearestAmenity.name}, ${resolved.formattedDistance}).`;
      setGpsStatus({ type: 'success', text: notice });
      onResolvedRef.current?.({
        lat,
        lng,
        subCounty: resolved.subCounty,
        ward: resolved.ward,
        amenityName: resolved.nearestAmenity.name,
        notice,
        usedFallback: false,
      });
    };

    const createOrMoveMarker = (lat: number, lng: number) => {
      if (markerRef.current) {
        markerRef.current.setLatLng([lat, lng]);
      } else {
        const m = L.marker([lat, lng], { icon: pinIcon, draggable: true }).addTo(map);
        m.on('dragend', () => {
          const pos = m.getLatLng();
          const clampedLat = Number(pos.lat.toFixed(6));
          const clampedLng = Number(pos.lng.toFixed(6));
          if (isInsideElgeyoMarakwet(clampedLat, clampedLng)) {
            onChangeRef.current(clampedLat, clampedLng);
            emitResolvedFromPoint(clampedLat, clampedLng);
          } else {
            setGpsStatus({
              type: 'warn',
              text: 'Coordinates must lie inside Elgeyo-Marakwet County (0.15°–1.45°N, 35.15°–35.95°E).',
            });
          }
        });
        markerRef.current = m;
      }
    };

    if (hasValidCoords) {
      createOrMoveMarker(parsedLat, parsedLng);
    }

    map.on('click', (e: L.LeafletMouseEvent) => {
      const clickLat = Number(e.latlng.lat.toFixed(6));
      const clickLng = Number(e.latlng.lng.toFixed(6));
      if (!isInsideElgeyoMarakwet(clickLat, clickLng)) {
        setGpsStatus({
          type: 'warn',
          text: 'Selected point is outside Elgeyo-Marakwet County boundaries.',
        });
        return;
      }
      createOrMoveMarker(clickLat, clickLng);
      onChangeRef.current(clickLat, clickLng);
      emitResolvedFromPoint(clickLat, clickLng);
    });

    mapRef.current = map;
    const t = setTimeout(() => {
      map.invalidateSize({ pan: false });
      if (!hasValidCoords) {
        map.fitBounds(COUNTY_EXTENT_BOUNDS, { padding: [14, 14], maxZoom: 10.5 });
      }
    }, 150);

    const ro = new ResizeObserver(() => {
      map.invalidateSize({ pan: false });
    });
    if (containerRef.current) ro.observe(containerRef.current);

    return () => {
      clearTimeout(t);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  // Sync external manual lat/lng typing onto map marker
  useEffect(() => {
    if (!mapRef.current || !hasValidCoords) return;
    const map = mapRef.current;
    if (markerRef.current) {
      const cur = markerRef.current.getLatLng();
      if (Math.abs(cur.lat - parsedLat) > 0.00001 || Math.abs(cur.lng - parsedLng) > 0.00001) {
        markerRef.current.setLatLng([parsedLat, parsedLng]);
        map.panTo([parsedLat, parsedLng]);
      }
    } else {
      const pinIcon = L.divIcon({
        html: `<div class="w-6 h-6 rounded-full bg-[#14532D] border-2 border-[#D4A72C] shadow-md flex items-center justify-center text-white text-[11px] font-bold">📍</div>`,
        className: 'emc-location-picker-pin',
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      const m = L.marker([parsedLat, parsedLng], { icon: pinIcon, draggable: true }).addTo(map);
      m.on('dragend', () => {
        const pos = m.getLatLng();
        const clampedLat = Number(pos.lat.toFixed(6));
        const clampedLng = Number(pos.lng.toFixed(6));
        onChangeRef.current(clampedLat, clampedLng);
        if (isInsideElgeyoMarakwet(clampedLat, clampedLng)) {
          const resolved = resolveCountyLocationFromCoords(clampedLat, clampedLng);
          const notice = `Picked ${resolved.subCounty} · ${resolved.ward} Ward (nearest landmark: ${resolved.nearestAmenity.name}).`;
          setGpsStatus({ type: 'success', text: notice });
          onResolvedRef.current?.({
            lat: clampedLat,
            lng: clampedLng,
            subCounty: resolved.subCounty,
            ward: resolved.ward,
            amenityName: resolved.nearestAmenity.name,
            notice,
            usedFallback: false,
          });
        }
      });
      markerRef.current = m;
      map.setView([parsedLat, parsedLng], 13);
    }
  }, [parsedLat, parsedLng, hasValidCoords]);

  const handleAutoPickLocation = async () => {
    setLocating(true);
    setGpsStatus({ type: 'info', text: 'Detecting device location & resolving Elgeyo-Marakwet jurisdiction...' });
    try {
      const center = mapRef.current?.getCenter();
      const picked = await autoPickCountyLocation({
        preferredSubCounty,
        preferredWard,
        fallbackLat: center?.lat,
        fallbackLng: center?.lng,
      });

      onChangeRef.current(picked.lat, picked.lng);
      onResolvedRef.current?.({
        lat: picked.lat,
        lng: picked.lng,
        subCounty: picked.subCounty,
        ward: picked.ward,
        amenityName: picked.amenityName,
        notice: picked.notice,
        usedFallback: picked.usedFallback,
      });
      setGpsStatus({
        type: picked.usedFallback ? 'warn' : 'success',
        text: picked.notice,
      });

      if (mapRef.current) {
        mapRef.current.flyTo([picked.lat, picked.lng], 14, { duration: 0.7 });
      }
    } finally {
      setLocating(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-[#52665A] flex items-center gap-1.5 min-w-0">
          <MapPin className="w-3.5 h-3.5 text-[#14532D] shrink-0" />
          <span>Tap/click anywhere inside Elgeyo-Marakwet or auto-pick device location</span>
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleAutoPickLocation}
            disabled={locating}
            className="px-3 py-1.5 min-h-[36px] rounded border border-[#14532D]/30 bg-[#14532D] hover:bg-[#0F3F22] text-white font-semibold text-[11px] flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shadow-2xs"
          >
            <Navigation className={`w-3.5 h-3.5 text-[#D4A72C] ${locating ? 'animate-spin' : ''}`} />
            <span>{locating ? 'Auto-Picking...' : 'Auto-Pick Location'}</span>
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.fitBounds(COUNTY_EXTENT_BOUNDS, { padding: [16, 16], maxZoom: 10 })}
            className="px-2.5 py-1.5 min-h-[36px] rounded border border-[#DCE3DE] bg-white hover:bg-[#F3F5F4] text-[#52665A] font-medium text-[11px] flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>County Extent</span>
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className={`w-full ${heightClass} rounded-lg border border-[#DCE3DE] overflow-hidden bg-slate-100 z-0`}
      />

      {gpsStatus && (
        <p
          className={`text-[11px] rounded px-2.5 py-1.5 border ${
            gpsStatus.type === 'success'
              ? 'text-emerald-900 bg-emerald-50 border-emerald-200'
              : gpsStatus.type === 'info'
              ? 'text-slate-700 bg-slate-50 border-slate-200'
              : 'text-amber-900 bg-amber-50 border-amber-200'
          }`}
        >
          {gpsStatus.text}
        </p>
      )}
    </div>
  );
};
