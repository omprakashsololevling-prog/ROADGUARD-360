export type GpsMapType = 'hybrid' | 'satellite' | 'roadmap' | 'terrain';

export type GpsStatus = 'idle' | 'acquiring' | 'active' | 'denied' | 'unavailable' | 'error';

export interface GpsPoint {
  lat: number;
  lng: number;
  timestamp: number;
}

export interface GpsReading {
  lat: number;
  lng: number;
  speedKmh: number;
  hasNativeSpeed: boolean;
  heading: number | null;
  accuracyMeters: number | null;
  altitudeMeters: number | null;
  timestamp: number;
  isManual?: boolean;
}

export interface RouteSummary {
  distanceMeters: number;
  durationMillis: number;
  destinationLabel: string;
}

export const DEFAULT_CENTER: google.maps.LatLngLiteral = {
  lat: 12.9915,
  lng: 80.2336,
};

export const WORLD_CENTER: google.maps.LatLngLiteral = {
  lat: 20,
  lng: 10,
};

export const WORLD_ZOOM = 2;

export interface RegionPreset {
  id: string;
  label: string;
  center: google.maps.LatLngLiteral;
  zoom: number;
}

export const WORLD_REGIONS: RegionPreset[] = [
  { id: 'nyc', label: 'New York', center: { lat: 40.758, lng: -73.9855 }, zoom: 13 },
  { id: 'london', label: 'London', center: { lat: 51.5072, lng: -0.1276 }, zoom: 13 },
  { id: 'paris', label: 'Paris', center: { lat: 48.8566, lng: 2.3522 }, zoom: 13 },
  { id: 'tokyo', label: 'Tokyo', center: { lat: 35.6762, lng: 139.6503 }, zoom: 13 },
  { id: 'dubai', label: 'Dubai', center: { lat: 25.2048, lng: 55.2708 }, zoom: 13 },
  { id: 'singapore', label: 'Singapore', center: { lat: 1.3521, lng: 103.8198 }, zoom: 13 },
  { id: 'delhi', label: 'New Delhi', center: { lat: 28.6139, lng: 77.209 }, zoom: 13 },
  { id: 'chennai', label: 'Chennai', center: { lat: 13.0827, lng: 80.2707 }, zoom: 13 },
  { id: 'sydney', label: 'Sydney', center: { lat: -33.8688, lng: 151.2093 }, zoom: 13 },
  { id: 'sao-paulo', label: 'São Paulo', center: { lat: -23.5505, lng: -46.6333 }, zoom: 13 },
  { id: 'cape-town', label: 'Cape Town', center: { lat: -33.9249, lng: 18.4241 }, zoom: 13 },
  { id: 'rome', label: 'Rome', center: { lat: 41.9028, lng: 12.4964 }, zoom: 13 },
];

export const INDIA_CENTER: google.maps.LatLngLiteral = {
  lat: 22.5937,
  lng: 78.9629,
};

export const INDIA_ZOOM = 5;

export type IndiaRegionPreset = RegionPreset;

export const INDIA_REGIONS: IndiaRegionPreset[] = [
  { id: 'delhi', label: 'New Delhi', center: { lat: 28.6139, lng: 77.209 }, zoom: 13 },
  { id: 'mumbai', label: 'Mumbai', center: { lat: 19.076, lng: 72.8777 }, zoom: 13 },
  { id: 'bengaluru', label: 'Bengaluru', center: { lat: 12.9716, lng: 77.5946 }, zoom: 13 },
  { id: 'chennai', label: 'Chennai', center: { lat: 13.0827, lng: 80.2707 }, zoom: 13 },
  { id: 'hyderabad', label: 'Hyderabad', center: { lat: 17.385, lng: 78.4867 }, zoom: 13 },
  { id: 'kolkata', label: 'Kolkata', center: { lat: 22.5726, lng: 88.3639 }, zoom: 13 },
  { id: 'jaipur', label: 'Jaipur', center: { lat: 26.9124, lng: 75.7873 }, zoom: 13 },
  { id: 'kochi', label: 'Kochi', center: { lat: 9.9312, lng: 76.2673 }, zoom: 13 },
  { id: 'ahmedabad', label: 'Ahmedabad', center: { lat: 23.0225, lng: 72.5714 }, zoom: 13 },
  { id: 'guwahati', label: 'Guwahati', center: { lat: 26.1445, lng: 91.7362 }, zoom: 13 },
];

export function haversineMeters(
  a: google.maps.LatLngLiteral,
  b: google.maps.LatLngLiteral
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function headingToCompass(heading: number | null): string {
  if (heading === null || Number.isNaN(heading)) return '—';
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const index = Math.round(((heading % 360) + 360) % 360 / 45) % 8;
  return `${dirs[index]} (${Math.round(heading)}°)`;
}

export function accuracyToSignalLabel(accuracyMeters: number | null): {
  label: string;
  tier: 'strong' | 'moderate' | 'weak' | 'none';
} {
  if (accuracyMeters === null) return { label: 'Waiting', tier: 'none' };
  if (accuracyMeters <= 20) return { label: 'Strong lock', tier: 'strong' };
  if (accuracyMeters <= 80) return { label: 'Moderate lock', tier: 'moderate' };
  if (accuracyMeters > 1000) return { label: 'Rough ISP location', tier: 'weak' };
  return { label: 'Weak signal', tier: 'weak' };
}
