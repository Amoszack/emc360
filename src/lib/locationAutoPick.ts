import {
  VERIFIED_SOCIAL_AMENITIES,
  findNearestSocialAmenity,
  type SocialAmenity,
} from './socialAmenities';
import { WARDS_BY_SUBCOUNTY } from '../components/projects/projectConstants';

export const EMC_BOUNDS = {
  minLat: 0.15,
  maxLat: 1.45,
  minLng: 35.15,
  maxLng: 35.95,
} as const;

export const DEFAULT_ITEN_HQ = {
  lat: 0.6731,
  lng: 35.5081,
  subCounty: 'Keiyo North' as const,
  ward: 'Kamariny',
  elevationM: 2400,
  name: 'Iten County Headquarters',
};

export function isInsideElgeyoMarakwet(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= EMC_BOUNDS.minLat &&
    lat <= EMC_BOUNDS.maxLat &&
    lng >= EMC_BOUNDS.minLng &&
    lng <= EMC_BOUNDS.maxLng
  );
}

/**
 * Normalizes amenity ward labels (e.g. "Kaptarakwa/Bugar") to canonical ward dropdown values.
 */
export function normalizeWardForSubCounty(
  subCounty: 'Keiyo North' | 'Keiyo South' | 'Marakwet East' | 'Marakwet West',
  rawWard?: string
): string {
  const validWards = WARDS_BY_SUBCOUNTY[subCounty] || [];
  if (!rawWard) return validWards[0] || '';
  const exact = validWards.find(w => w.toLowerCase() === rawWard.toLowerCase());
  if (exact) return exact;
  const partial = validWards.find(
    w =>
      rawWard.toLowerCase().includes(w.toLowerCase()) ||
      w.toLowerCase().includes(rawWard.toLowerCase())
  );
  return partial || validWards[0] || rawWard;
}

export interface ResolvedCountyJurisdiction {
  subCounty: 'Keiyo North' | 'Keiyo South' | 'Marakwet East' | 'Marakwet West';
  ward: string;
  nearestAmenity: SocialAmenity;
  distanceKm: number;
  formattedDistance: string;
  elevationM: number;
}

/**
 * Resolves any Elgeyo-Marakwet coordinate to the closest verified Sub-County, Ward, and Social Amenity.
 */
export function resolveCountyLocationFromCoords(
  lat: number,
  lng: number
): ResolvedCountyJurisdiction {
  const match = findNearestSocialAmenity(lat, lng, VERIFIED_SOCIAL_AMENITIES);
  if (!match) {
    return {
      subCounty: DEFAULT_ITEN_HQ.subCounty,
      ward: DEFAULT_ITEN_HQ.ward,
      nearestAmenity: VERIFIED_SOCIAL_AMENITIES[0],
      distanceKm: 0,
      formattedDistance: '0 m',
      elevationM: DEFAULT_ITEN_HQ.elevationM,
    };
  }
  const subCounty = match.amenity.subCounty;
  const ward = normalizeWardForSubCounty(subCounty, match.amenity.ward);
  return {
    subCounty,
    ward,
    nearestAmenity: match.amenity,
    distanceKm: match.distanceKm,
    formattedDistance: match.formattedDistance,
    elevationM: match.amenity.elevationM,
  };
}

/**
 * Looks up a verified coordinate inside Elgeyo-Marakwet matching the given Sub-County and/or Ward.
 */
export function getVerifiedReferenceForJurisdiction(
  preferredSubCounty?: string,
  preferredWard?: string
): SocialAmenity {
  if (preferredWard && preferredWard !== 'all') {
    const wardMatch = VERIFIED_SOCIAL_AMENITIES.find(
      a =>
        (!preferredSubCounty || preferredSubCounty === 'all' || a.subCounty === preferredSubCounty) &&
        (a.ward.toLowerCase() === preferredWard.toLowerCase() ||
          a.ward.toLowerCase().includes(preferredWard.toLowerCase()) ||
          preferredWard.toLowerCase().includes(a.ward.toLowerCase()))
    );
    if (wardMatch) return wardMatch;
  }

  if (preferredSubCounty && preferredSubCounty !== 'all') {
    const subMatch = VERIFIED_SOCIAL_AMENITIES.find(a => a.subCounty === preferredSubCounty);
    if (subMatch) return subMatch;
  }

  return VERIFIED_SOCIAL_AMENITIES[0];
}

export interface DevicePositionSuccess {
  status: 'ok';
  lat: number;
  lng: number;
  accuracyMeters: number | null;
  altitudeMeters: number | null;
  heading: number | null;
  speedMps: number | null;
  timestamp: number;
  method: 'high-accuracy' | 'network-fallback';
  insideCounty: boolean;
}

export interface DevicePositionFailure {
  status: 'denied' | 'unavailable' | 'timeout' | 'unsupported';
  message: string;
}

export type DevicePositionResult = DevicePositionSuccess | DevicePositionFailure;

function readPositionOnce(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

/**
 * Cross-device geolocation detector designed for both Phones (GPS hardware)
 * and Computers (Wi-Fi/network/IP positioning fallback when high-accuracy GPS times out or is unavailable).
 */
export async function detectDevicePosition(opts?: {
  highAccuracyTimeoutMs?: number;
  fallbackTimeoutMs?: number;
  highAccuracyMaxAgeMs?: number;
}): Promise<DevicePositionResult> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return {
      status: 'unsupported',
      message: 'Browser geolocation API is unavailable in this environment.',
    };
  }

  const highAccTimeout = opts?.highAccuracyTimeoutMs ?? 6000;
  const fallbackTimeout = opts?.fallbackTimeoutMs ?? 8000;
  const highAccMaxAge = opts?.highAccuracyMaxAgeMs ?? 15000;

  // Stage 1: High-accuracy GPS (fast lock on phones & GPS-enabled devices)
  try {
    const pos = await readPositionOnce({
      enableHighAccuracy: true,
      timeout: highAccTimeout,
      maximumAge: highAccMaxAge,
    });
    const lat = Number(pos.coords.latitude.toFixed(6));
    const lng = Number(pos.coords.longitude.toFixed(6));
    return {
      status: 'ok',
      lat,
      lng,
      accuracyMeters: pos.coords.accuracy != null ? Math.round(pos.coords.accuracy) : null,
      altitudeMeters: pos.coords.altitude != null ? Math.round(pos.coords.altitude) : null,
      heading: pos.coords.heading ?? null,
      speedMps: pos.coords.speed ?? null,
      timestamp: pos.timestamp || Date.now(),
      method: 'high-accuracy',
      insideCounty: isInsideElgeyoMarakwet(lat, lng),
    };
  } catch (err: any) {
    // Only abort immediately on explicit user permission denial (code === 1)
    if (err?.code === 1) {
      return {
        status: 'denied',
        message: 'Location access permission was denied in browser or device settings.',
      };
    }

    // Stage 2: Network / Wi-Fi positioning fallback (essential for desktop & laptop computers)
    try {
      const pos = await readPositionOnce({
        enableHighAccuracy: false,
        timeout: fallbackTimeout,
        maximumAge: 120000,
      });
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      return {
        status: 'ok',
        lat,
        lng,
        accuracyMeters: pos.coords.accuracy != null ? Math.round(pos.coords.accuracy) : null,
        altitudeMeters: pos.coords.altitude != null ? Math.round(pos.coords.altitude) : null,
        heading: pos.coords.heading ?? null,
        speedMps: pos.coords.speed ?? null,
        timestamp: pos.timestamp || Date.now(),
        method: 'network-fallback',
        insideCounty: isInsideElgeyoMarakwet(lat, lng),
      };
    } catch (fallbackErr: any) {
      if (fallbackErr?.code === 1) {
        return {
          status: 'denied',
          message: 'Location access permission was denied in browser or device settings.',
        };
      }
      if (fallbackErr?.code === 3) {
        return {
          status: 'timeout',
          message: 'Device location request timed out on both GPS and network sensors.',
        };
      }
      return {
        status: 'unavailable',
        message: fallbackErr?.message || 'Device location sensor could not acquire coordinates.',
      };
    }
  }
}

export interface AutoPickedLocationResult {
  lat: number;
  lng: number;
  subCounty: 'Keiyo North' | 'Keiyo South' | 'Marakwet East' | 'Marakwet West';
  ward: string;
  amenityName: string;
  elevationM: number;
  accuracyMeters: number | null;
  source: 'device_gps' | 'device_network' | 'county_reference';
  usedFallback: boolean;
  notice: string;
}

/**
 * Fundamental cross-device Location Auto-Picker for computers and phones.
 * 1) Attempts real device location (GPS first, then desktop Wi-Fi/network fallback).
 * 2) If inside Elgeyo-Marakwet County, snaps jurisdiction (Sub-County, Ward, nearest Amenity) automatically.
 * 3) If the computer/phone is outside County 028 or browser geolocation is restricted,
 *    auto-picks the nearest verified County 028 landmark for the selected Sub-County/Ward or map focus
 *    and returns a clear, transparent notice.
 */
export async function autoPickCountyLocation(options?: {
  preferredSubCounty?: string;
  preferredWard?: string;
  fallbackLat?: number;
  fallbackLng?: number;
}): Promise<AutoPickedLocationResult> {
  const device = await detectDevicePosition();

  if (device.status === 'ok' && device.insideCounty) {
    const resolved = resolveCountyLocationFromCoords(device.lat, device.lng);
    const accText = device.accuracyMeters !== null ? `±${device.accuracyMeters}m` : 'verified';
    return {
      lat: device.lat,
      lng: device.lng,
      subCounty: resolved.subCounty,
      ward: resolved.ward,
      amenityName: resolved.nearestAmenity.name,
      elevationM: device.altitudeMeters ?? resolved.elevationM,
      accuracyMeters: device.accuracyMeters,
      source: device.method === 'high-accuracy' ? 'device_gps' : 'device_network',
      usedFallback: false,
      notice: `Auto-picked live device location (${accText}) in ${resolved.subCounty} · ${resolved.ward} Ward (near ${resolved.nearestAmenity.name}).`,
    };
  }

  // Fallback to verified county reference (map focus if inside county, or preferred sub-county/ward)
  let refAmenity: SocialAmenity;
  if (
    options?.fallbackLat !== undefined &&
    options?.fallbackLng !== undefined &&
    isInsideElgeyoMarakwet(options.fallbackLat, options.fallbackLng)
  ) {
    refAmenity =
      findNearestSocialAmenity(options.fallbackLat, options.fallbackLng, VERIFIED_SOCIAL_AMENITIES)
        ?.amenity || getVerifiedReferenceForJurisdiction(options.preferredSubCounty, options.preferredWard);
  } else {
    refAmenity = getVerifiedReferenceForJurisdiction(options?.preferredSubCounty, options?.preferredWard);
  }

  const resolvedWard = normalizeWardForSubCounty(refAmenity.subCounty, refAmenity.ward);
  const reason =
    device.status === 'ok'
      ? `Device position (${device.lat.toFixed(4)}°, ${device.lng.toFixed(4)}°) is outside Elgeyo-Marakwet County`
      : device.status === 'denied'
      ? 'Browser location permission is blocked'
      : 'No hardware GPS lock on this device';

  return {
    lat: Number(refAmenity.lat.toFixed(6)),
    lng: Number(refAmenity.lng.toFixed(6)),
    subCounty: refAmenity.subCounty,
    ward: resolvedWard,
    amenityName: refAmenity.name,
    elevationM: refAmenity.elevationM,
    accuracyMeters: null,
    source: 'county_reference',
    usedFallback: true,
    notice: `${reason} — auto-picked verified County 028 reference: ${refAmenity.name} (${refAmenity.subCounty} · ${resolvedWard} Ward). Click or drag the map pin to adjust.`,
  };
}
