import { useCallback, useEffect, useRef, useState } from 'react';
import type { GpsPoint, GpsReading, GpsStatus } from '../types/maps';

function haversineMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function computeBearing(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export interface UseLiveGpsReturn {
  status: GpsStatus;
  reading: GpsReading | null;
  trail: GpsPoint[];
  totalDistanceKm: number;
  errorMessage: string | null;
  isTracking: boolean;
  isEmbedded: boolean;
  startTracking: () => void;
  stopTracking: () => void;
  clearTrail: () => void;
  setManualLocation: (lat: number, lng: number) => void;
}

function detectEmbeddedFrame(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

const MANUAL_LOC_KEY = 'roadguard_manual_location_v1';

function readSavedManualLocation(): GpsReading | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(MANUAL_LOC_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { lat?: number; lng?: number; timestamp?: number };
    if (typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
      return {
        lat: parsed.lat,
        lng: parsed.lng,
        speedKmh: 0,
        hasNativeSpeed: false,
        heading: null,
        accuracyMeters: null,
        altitudeMeters: null,
        timestamp: parsed.timestamp ?? Date.now(),
        isManual: true,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function useLiveGps(): UseLiveGpsReturn {
  const initialSaved = useRef<GpsReading | null>(readSavedManualLocation()).current;
  const [status, setStatus] = useState<GpsStatus>(initialSaved ? 'active' : 'idle');
  const [reading, setReading] = useState<GpsReading | null>(initialSaved);
  const [trail, setTrail] = useState<GpsPoint[]>(
    initialSaved ? [{ lat: initialSaved.lat, lng: initialSaved.lng, timestamp: initialSaved.timestamp }] : []
  );
  const [totalDistanceMeters, setTotalDistanceMeters] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isEmbedded] = useState<boolean>(() => detectEmbeddedFrame());

  const watchIdRef = useRef<number | null>(null);
  const lastPointRef = useRef<GpsPoint | null>(
    initialSaved ? { lat: initialSaved.lat, lng: initialSaved.lng, timestamp: initialSaved.timestamp } : null
  );
  const bestAccuracyRef = useRef<number | null>(null);
  const fallbackAttemptedRef = useRef(false);
  const manualPinnedRef = useRef(Boolean(initialSaved));

  const stopTracking = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    fallbackAttemptedRef.current = false;
    setStatus('idle');
  }, []);

  const clearTrail = useCallback(() => {
    setTrail([]);
    setTotalDistanceMeters(0);
    lastPointRef.current = reading
      ? { lat: reading.lat, lng: reading.lng, timestamp: reading.timestamp }
      : null;
  }, [reading]);

  const setManualLocation = useCallback((lat: number, lng: number) => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    const ts = Date.now();
    manualPinnedRef.current = true;
    bestAccuracyRef.current = null;
    try {
      window.localStorage.setItem(MANUAL_LOC_KEY, JSON.stringify({ lat, lng, timestamp: ts }));
    } catch {
      // Ignore storage errors
    }
    lastPointRef.current = { lat, lng, timestamp: ts };
    setTrail([{ lat, lng, timestamp: ts }]);
    setTotalDistanceMeters(0);
    setReading({
      lat,
      lng,
      speedKmh: 0,
      hasNativeSpeed: false,
      heading: null,
      accuracyMeters: null,
      altitudeMeters: null,
      timestamp: ts,
      isManual: true,
    });
    setStatus('active');
    setErrorMessage(null);
  }, []);

  const handlePosition = useCallback((position: GeolocationPosition) => {
    if (manualPinnedRef.current) return;

    const { latitude, longitude, speed, heading, accuracy, altitude } = position.coords;
    const roundedAccuracy =
      accuracy !== null && !Number.isNaN(accuracy) ? Math.round(accuracy) : null;
    const ts = position.timestamp || Date.now();

    // Never overwrite a precise GPS fix with a much coarser network/cached fix
    if (
      bestAccuracyRef.current !== null &&
      roundedAccuracy !== null &&
      bestAccuracyRef.current <= 100 &&
      roundedAccuracy > bestAccuracyRef.current * 3 &&
      roundedAccuracy > 250
    ) {
      return;
    }

    const prevAccuracy = bestAccuracyRef.current;
    if (roundedAccuracy !== null) {
      bestAccuracyRef.current =
        prevAccuracy === null ? roundedAccuracy : Math.min(prevAccuracy, roundedAccuracy);
    }

    const prev = lastPointRef.current;
    let derivedSpeedKmh = 0;
    let hasNativeSpeed = false;
    let derivedHeading: number | null =
      heading !== null && !Number.isNaN(heading) ? heading : null;

    if (speed !== null && !Number.isNaN(speed) && speed >= 0) {
      derivedSpeedKmh = Math.round(speed * 3.6);
      hasNativeSpeed = true;
    }

    // If the initial point was coarse network/IP (>200m) and we now have a real GPS fix (<=150m),
    // replace the starting anchor rather than drawing a false jump across the city.
    if (prev && prevAccuracy !== null && prevAccuracy > 200 && roundedAccuracy !== null && roundedAccuracy <= 150) {
      const upgradedPoint: GpsPoint = { lat: latitude, lng: longitude, timestamp: ts };
      lastPointRef.current = upgradedPoint;
      setTrail([upgradedPoint]);
      setTotalDistanceMeters(0);
    } else if (prev) {
      const movedMeters = haversineMeters(prev, { lat: latitude, lng: longitude });
      const elapsedSec = Math.max(0.5, (ts - prev.timestamp) / 1000);

      // Ignore sub-4m jitter so stationary devices do not accumulate fake distance
      if (movedMeters >= 4 && (accuracy === null || accuracy <= 150)) {
        setTotalDistanceMeters((d) => d + movedMeters);
        if (!hasNativeSpeed) {
          derivedSpeedKmh = Math.min(220, Math.round((movedMeters / elapsedSec) * 3.6));
        }
        if (derivedHeading === null) {
          derivedHeading = computeBearing(prev, { lat: latitude, lng: longitude });
        }
        const nextPoint: GpsPoint = { lat: latitude, lng: longitude, timestamp: ts };
        lastPointRef.current = nextPoint;
        setTrail((existing) => [...existing, nextPoint].slice(-250));
      }
    } else {
      const firstPoint: GpsPoint = { lat: latitude, lng: longitude, timestamp: ts };
      lastPointRef.current = firstPoint;
      setTrail([firstPoint]);
    }

    setReading({
      lat: latitude,
      lng: longitude,
      speedKmh: derivedSpeedKmh,
      hasNativeSpeed,
      heading: derivedHeading,
      accuracyMeters: roundedAccuracy,
      altitudeMeters:
        altitude !== null && !Number.isNaN(altitude) ? Math.round(altitude) : null,
      timestamp: ts,
      isManual: false,
    });
    setStatus('active');
    setErrorMessage(null);
  }, []);

  const attachWatcher = useCallback(
    (highAccuracy: boolean) => {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return;
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }

      watchIdRef.current = navigator.geolocation.watchPosition(
        handlePosition,
        (err) => {
          if (manualPinnedRef.current) return;

          if (err.code === err.PERMISSION_DENIED) {
            setStatus('denied');
            setErrorMessage(
              isEmbedded
                ? 'Location permission is blocked inside the preview window. Open this app in a full browser tab for real GPS, or tap your street on the map and press "Use as My Location".'
                : 'Location permission was denied. Allow Location access in your browser address bar, then tap Locate Me.'
            );
            if (watchIdRef.current !== null && 'geolocation' in navigator) {
              navigator.geolocation.clearWatch(watchIdRef.current);
              watchIdRef.current = null;
            }
            return;
          }

          // Fallback to network / Wi-Fi location if high-accuracy GPS times out or is unavailable indoors/on desktop
          if (highAccuracy && !fallbackAttemptedRef.current) {
            fallbackAttemptedRef.current = true;
            attachWatcher(false);
            return;
          }

          if (err.code === err.POSITION_UNAVAILABLE) {
            setStatus('unavailable');
            setErrorMessage(
              isEmbedded
                ? 'GPS is unavailable inside this preview window. Open the app in a full browser tab or tap your street on the map and choose "Use as My Location".'
                : 'Device location is unavailable right now. Turn on Location Services (GPS) and tap Locate Me to retry.'
            );
          } else {
            setStatus('error');
            setErrorMessage(
              isEmbedded
                ? 'GPS timed out inside this preview window. Open in a full browser tab for live GPS, or tap your spot on the map and select "Use as My Location".'
                : 'Timed out finding your location. Move outdoors or check browser location settings and tap Locate Me.'
            );
          }
        },
        {
          enableHighAccuracy: highAccuracy,
          maximumAge: highAccuracy ? 1000 : 10000,
          timeout: highAccuracy ? 10000 : 15000,
        }
      );
    },
    [handlePosition, isEmbedded]
  );

  const startTracking = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setStatus('unavailable');
      setErrorMessage('GPS geolocation is not supported on this device or browser.');
      return;
    }

    manualPinnedRef.current = false;
    fallbackAttemptedRef.current = false;
    bestAccuracyRef.current = null;
    try {
      window.localStorage.removeItem(MANUAL_LOC_KEY);
    } catch {
      // Ignore storage errors
    }
    setErrorMessage(null);
    setStatus('acquiring');

    // Quick fresh fix check + high-accuracy continuous tracking
    navigator.geolocation.getCurrentPosition(
      handlePosition,
      () => {
        // watchPosition below handles fallback & error reporting
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 8000,
      }
    );

    // Continuous high-accuracy live tracking (falls back automatically to standard accuracy if needed)
    attachWatcher(true);
  }, [attachWatcher, handlePosition]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  return {
    status,
    reading,
    trail,
    totalDistanceKm: totalDistanceMeters / 1000,
    errorMessage,
    isTracking: status === 'acquiring' || status === 'active',
    isEmbedded,
    startTracking,
    stopTracking,
    clearTrail,
    setManualLocation,
  };
}
