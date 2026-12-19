import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  ArrowLeft,
  Crosshair,
  Eye,
  Globe,
  Hospital,
  Layers,
  LocateFixed,
  MapPin,
  Navigation,
  Shield,
  X,
} from 'lucide-react';
import {
  WORLD_CENTER,
  WORLD_REGIONS,
  WORLD_ZOOM,
  haversineMeters,
  type GpsMapType,
  type GpsPoint,
  type GpsReading,
  type GpsStatus,
  type RouteSummary,
} from '../types/maps';
import type { SelectedDestination } from './DestinationSearch';

interface LiveSatelliteMapProps {
  reading: GpsReading | null;
  trail: GpsPoint[];
  mapType: GpsMapType;
  onMapTypeChange: (next: GpsMapType) => void;
  showTraffic: boolean;
  onToggleTraffic: () => void;
  followGps: boolean;
  onFollowGpsChange: (follow: boolean) => void;
  destination: SelectedDestination | null;
  onRouteComputed?: (summary: RouteSummary | null) => void;
  onRouteError?: (message: string | null) => void;
  isTracking: boolean;
  gpsStatus: GpsStatus;
  onRequestStartGps: () => void;
  onSetManualLocation?: (lat: number, lng: number) => void;
  onClearDestination?: () => void;
  onSelectDestination?: (dest: SelectedDestination) => void;
}

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

function isQuotaError(err: unknown): boolean {
  const msg = String(err ?? '');
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429') ||
    msg.includes('Quota')
  );
}

/** Manages imperative overlays (TrafficLayer, StreetViewCoverageLayer, GPS accuracy circle, breadcrumb polyline, Routes API polyline, region jump). */
function MapOverlays({
  reading,
  trail,
  showTraffic,
  showStreetViewCoverage,
  followGps,
  destination,
  jumpTarget,
  onRouteComputed,
  onRouteError,
}: {
  reading: GpsReading | null;
  trail: GpsPoint[];
  showTraffic: boolean;
  showStreetViewCoverage: boolean;
  followGps: boolean;
  destination: SelectedDestination | null;
  jumpTarget: { center: google.maps.LatLngLiteral; zoom: number; seq: number } | null;
  onRouteComputed?: (summary: RouteSummary | null) => void;
  onRouteError?: (message: string | null) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const trafficLayerRef = useRef<google.maps.TrafficLayer | null>(null);
  const svCoverageLayerRef = useRef<google.maps.StreetViewCoverageLayer | null>(null);
  const accuracyCircleRef = useRef<google.maps.Circle | null>(null);
  const trailPolylineRef = useRef<google.maps.Polyline | null>(null);
  const routePolylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastRouteKeyRef = useRef<string | null>(null);
  const inFlightRouteRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const onRouteComputedRef = useRef(onRouteComputed);
  const onRouteErrorRef = useRef(onRouteError);
  const lastPanRef = useRef<string | null>(null);

  useEffect(() => {
    onRouteComputedRef.current = onRouteComputed;
    onRouteErrorRef.current = onRouteError;
  });

  // Live Google Traffic layer
  useEffect(() => {
    if (!map) return;
    if (!trafficLayerRef.current) {
      trafficLayerRef.current = new google.maps.TrafficLayer();
    }
    trafficLayerRef.current.setMap(showTraffic ? map : null);
    return () => {
      trafficLayerRef.current?.setMap(null);
    };
  }, [map, showTraffic]);

  // Blue Google Street View coverage roads worldwide
  useEffect(() => {
    if (!map) return;
    if (!svCoverageLayerRef.current) {
      svCoverageLayerRef.current = new google.maps.StreetViewCoverageLayer();
    }
    svCoverageLayerRef.current.setMap(showStreetViewCoverage ? map : null);
    return () => {
      svCoverageLayerRef.current?.setMap(null);
    };
  }, [map, showStreetViewCoverage]);

  // Imperative region / All-India jump
  useEffect(() => {
    if (!map || !jumpTarget) return;
    map.panTo(jumpTarget.center);
    map.setZoom(jumpTarget.zoom);
  }, [map, jumpTarget]);

  // Real GPS accuracy circle
  useEffect(() => {
    if (!map) return;
    if (!reading || reading.accuracyMeters === null) {
      accuracyCircleRef.current?.setMap(null);
      return;
    }
    if (!accuracyCircleRef.current) {
      accuracyCircleRef.current = new google.maps.Circle({
        strokeColor: '#38BDF8',
        strokeOpacity: 0.7,
        strokeWeight: 1.5,
        fillColor: '#38BDF8',
        fillOpacity: 0.16,
        clickable: false,
      });
    }
    accuracyCircleRef.current.setOptions({
      center: { lat: reading.lat, lng: reading.lng },
      radius: Math.max(6, Math.min(2000, reading.accuracyMeters)),
    });
    accuracyCircleRef.current.setMap(map);
  }, [map, reading]);

  // Real GPS breadcrumb path
  useEffect(() => {
    if (!map) return;
    if (trail.length < 2) {
      trailPolylineRef.current?.setMap(null);
      return;
    }
    if (!trailPolylineRef.current) {
      trailPolylineRef.current = new google.maps.Polyline({
        strokeColor: '#F59E0B',
        strokeOpacity: 0.9,
        strokeWeight: 4,
        geodesic: true,
        clickable: false,
      });
    }
    trailPolylineRef.current.setPath(trail.map((pt) => ({ lat: pt.lat, lng: pt.lng })));
    trailPolylineRef.current.setMap(map);
  }, [map, trail]);

  // Cleanup imperative overlays on unmount
  useEffect(() => {
    return () => {
      trafficLayerRef.current?.setMap(null);
      svCoverageLayerRef.current?.setMap(null);
      accuracyCircleRef.current?.setMap(null);
      trailPolylineRef.current?.setMap(null);
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
    };
  }, []);

  // Follow real GPS vehicle position with honest accuracy-proportional zoom
  useEffect(() => {
    if (!followGps) {
      lastPanRef.current = null;
      return;
    }
    if (!map || !reading || destination) return;
    const key = `${reading.lat.toFixed(6)},${reading.lng.toFixed(6)}:${reading.accuracyMeters ?? 'm'}`;
    if (lastPanRef.current === key) return;
    lastPanRef.current = key;
    map.panTo({ lat: reading.lat, lng: reading.lng });
    const acc = reading.accuracyMeters;
    const targetZoom =
      reading.isManual || acc === null || acc <= 120
        ? 17
        : acc <= 600
        ? 15
        : acc <= 3000
        ? 13
        : 11;
    if ((map.getZoom() ?? 0) < targetZoom - 1 || (map.getZoom() ?? 0) > targetZoom + 2) {
      map.setZoom(targetZoom);
    }
  }, [map, followGps, reading, destination]);

  // Modern Routes API computation (Route.computeRoutes)
  const hasOrigin = reading !== null;
  const originLat = reading ? reading.lat : 0;
  const originLng = reading ? reading.lng : 0;
  const originKey = hasOrigin ? `${originLat.toFixed(4)},${originLng.toFixed(4)}` : '';
  const destKey = destination
    ? `${destination.location.lat.toFixed(5)},${destination.location.lng.toFixed(5)}`
    : '';
  const destLabel = destination?.label ?? '';

  useEffect(() => {
    if (!destKey) {
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
      lastRouteKeyRef.current = null;
      inFlightRouteRef.current = null;
      onRouteComputedRef.current?.(null);
      onRouteErrorRef.current?.(null);
      return;
    }

    if (!map || !routesLib) return;

    // Never silently route from a fake default city — pan to the destination and ask for user location
    if (!hasOrigin) {
      const [dLat, dLng] = destKey.split(',').map(Number);
      map.panTo({ lat: dLat, lng: dLng });
      map.setZoom(14);
      onRouteComputedRef.current?.(null);
      onRouteErrorRef.current?.(
        'Allow location access or tap your street on the map and select "Use as My Location" to compute a route from your spot.'
      );
      return;
    }

    const requestKey = `${originKey}->${destKey}`;
    if (lastRouteKeyRef.current === requestKey) return;

    let cancelled = false;
    const reuse = inFlightRouteRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reuse && inFlightRouteRef.current) {
      activePromise = inFlightRouteRef.current.promise;
    } else {
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
      lastRouteKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: originLat, lng: originLng },
        destination: {
          lat: Number(destKey.split(',')[0]),
          lng: Number(destKey.split(',')[1]),
        },
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRouteRef.current = { key: requestKey, promise: activePromise };
    }

    onRouteErrorRef.current?.(null);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRouteRef.current?.key === requestKey) {
          inFlightRouteRef.current = null;
        }
        lastRouteKeyRef.current = requestKey;
        const primaryRoute = routes?.[0];
        if (!primaryRoute) {
          onRouteComputedRef.current?.(null);
          onRouteErrorRef.current?.('No driving route found to that destination.');
          return;
        }
        const polylines = primaryRoute.createPolylines();
        polylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#38BDF8',
            strokeOpacity: 0.95,
            strokeWeight: 6,
          });
          polyline.setMap(map);
        });
        routePolylinesRef.current = polylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 60);
        }

        onRouteComputedRef.current?.({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          destinationLabel: destLabel,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRouteRef.current?.key === requestKey) {
          inFlightRouteRef.current = null;
        }
        lastRouteKeyRef.current = requestKey;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Route computation failed:', err);
        onRouteComputedRef.current?.(null);
        onRouteErrorRef.current?.('Unable to compute driving route right now.');
      });

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, hasOrigin, originKey, originLat, originLng, destKey, destLabel]);

  return null;
}

const MAP_TYPES: Array<{ id: GpsMapType; label: string }> = [
  { id: 'hybrid', label: 'Satellite + Roads' },
  { id: 'satellite', label: 'Satellite' },
  { id: 'roadmap', label: 'Map' },
  { id: 'terrain', label: 'Terrain' },
];

function formatDistanceMeters(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function LiveSatelliteMap({
  reading,
  trail,
  mapType,
  onMapTypeChange,
  showTraffic,
  onToggleTraffic,
  followGps,
  onFollowGpsChange,
  destination,
  onRouteComputed,
  onRouteError,
  isTracking,
  gpsStatus,
  onRequestStartGps,
  onSetManualLocation,
  onClearDestination,
  onSelectDestination,
}: LiveSatelliteMapProps) {
  const [layerMenuOpen, setLayerMenuOpen] = useState(false);
  const [showSvCoverage, setShowSvCoverage] = useState(false);
  const [selectedPin, setSelectedPin] = useState<google.maps.LatLngLiteral | null>(null);
  const [nearbyKind, setNearbyKind] = useState<'hospital' | 'police' | null>(null);
  const [nearbyPlaces, setNearbyPlaces] = useState<
    Array<{ id: string; label: string; address: string; location: google.maps.LatLngLiteral }>
  >([]);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [activeNearby, setActiveNearby] = useState<{
    id: string;
    label: string;
    address: string;
    location: google.maps.LatLngLiteral;
  } | null>(null);
  const mapCenterRef = useRef<google.maps.LatLngLiteral>(
    reading ? { lat: reading.lat, lng: reading.lng } : WORLD_CENTER
  );
  const [jumpTarget, setJumpTarget] = useState<{
    center: google.maps.LatLngLiteral;
    zoom: number;
    seq: number;
  } | null>(null);

  const [streetViewOpen, setStreetViewOpen] = useState(false);
  const [streetViewTarget, setStreetViewTarget] = useState<{
    position: google.maps.LatLngLiteral;
    label: string;
  } | null>(null);
  const [streetViewLoading, setStreetViewLoading] = useState(false);
  const [streetViewError, setStreetViewError] = useState<string | null>(null);
  const [streetViewSnapNote, setStreetViewSnapNote] = useState<string | null>(null);
  const panoContainerRef = useRef<HTMLDivElement | null>(null);
  const panoInstanceRef = useRef<google.maps.StreetViewPanorama | null>(null);
  const streetViewLib = useMapsLibrary('streetView');
  const placesLib = useMapsLibrary('places');

  const headingDeg = reading?.heading ?? 0;

  const jumpTo = useCallback(
    (nextCenter: google.maps.LatLngLiteral, zoom: number) => {
      onFollowGpsChange(false);
      setJumpTarget((prev) => ({ center: nextCenter, zoom, seq: (prev?.seq ?? 0) + 1 }));
    },
    [onFollowGpsChange]
  );

  const searchNearbySafety = useCallback(
    async (kind: 'hospital' | 'police') => {
      if (nearbyKind === kind && nearbyPlaces.length > 0) {
        setNearbyKind(null);
        setNearbyPlaces([]);
        setActiveNearby(null);
        setNearbyError(null);
        return;
      }
      if (!placesLib) {
        setNearbyError('Places service is still loading. Try again in a moment.');
        return;
      }
      const center = reading ? { lat: reading.lat, lng: reading.lng } : mapCenterRef.current;
      setNearbyKind(kind);
      setNearbyLoading(true);
      setNearbyError(null);
      setActiveNearby(null);
      setSelectedPin(null);

      try {
        const res = await placesLib.Place.searchNearby({
          fields: ['id', 'displayName', 'location', 'formattedAddress'],
          includedPrimaryTypes: [kind],
          locationRestriction: {
            center,
            radius: 6000,
          },
          maxResultCount: 8,
        });
        const items = (res.places ?? [])
          .map((place) => {
            const loc = place.location;
            if (!loc) return null;
            return {
              id: place.id || `${loc.lat()},${loc.lng()}`,
              label: place.displayName || (kind === 'hospital' ? 'Hospital' : 'Police Station'),
              address: place.formattedAddress || '',
              location: { lat: loc.lat(), lng: loc.lng() },
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);

        setNearbyPlaces(items);
        if (items.length === 0) {
          setNearbyError(`No ${kind === 'hospital' ? 'hospitals' : 'police stations'} found within 6 km.`);
        } else {
          jumpTo(center, 13);
        }
      } catch (err: unknown) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Nearby safety place search failed:', err);
        setNearbyPlaces([]);
        setNearbyError('Unable to load nearby emergency places right now.');
      } finally {
        setNearbyLoading(false);
      }
    },
    [nearbyKind, nearbyPlaces.length, placesLib, reading, jumpTo]
  );

  const openStreetViewAt = useCallback(
    (position: google.maps.LatLngLiteral, label: string) => {
      setStreetViewTarget({ position, label });
      setStreetViewOpen(true);
    },
    []
  );

  const openDefaultStreetView = useCallback(() => {
    if (selectedPin) {
      openStreetViewAt(
        selectedPin,
        `${selectedPin.lat.toFixed(4)}, ${selectedPin.lng.toFixed(4)}`
      );
      return;
    }
    if (destination) {
      openStreetViewAt(destination.location, destination.label);
      return;
    }
    if (reading) {
      openStreetViewAt(
        { lat: reading.lat, lng: reading.lng },
        `${reading.lat.toFixed(4)}, ${reading.lng.toFixed(4)}`
      );
      return;
    }
    const fallbackCenter = mapCenterRef.current;
    openStreetViewAt(
      fallbackCenter,
      `${fallbackCenter.lat.toFixed(4)}, ${fallbackCenter.lng.toFixed(4)}`
    );
  }, [selectedPin, destination, reading, openStreetViewAt]);


  // Expanding-radius Street View panorama lookup across all of India
  useEffect(() => {
    if (!streetViewOpen || !streetViewLib || !panoContainerRef.current || !streetViewTarget) return;
    let cancelled = false;

    const targetPos = streetViewTarget.position;
    setStreetViewLoading(true);
    setStreetViewError(null);
    setStreetViewSnapNote(null);

    const svService = new streetViewLib.StreetViewService();

    const searchRadii: Array<{
      radius: number;
      preference: google.maps.StreetViewPreference;
    }> = [
      { radius: 100, preference: streetViewLib.StreetViewPreference.NEAREST },
      { radius: 500, preference: streetViewLib.StreetViewPreference.NEAREST },
      { radius: 2000, preference: streetViewLib.StreetViewPreference.NEAREST },
      { radius: 10000, preference: streetViewLib.StreetViewPreference.BEST },
      { radius: 50000, preference: streetViewLib.StreetViewPreference.BEST },
    ];

    const findPanorama = async () => {
      for (const attempt of searchRadii) {
        if (cancelled) return;
        try {
          const res = await svService.getPanorama({
            location: targetPos,
            radius: attempt.radius,
            preference: attempt.preference,
            source: streetViewLib.StreetViewSource.DEFAULT,
          });
          if (cancelled || !panoContainerRef.current) return;
          const panoData = res.data;
          const panoPos = panoData.location?.latLng;
          if (!panoData.location?.pano || !panoPos) {
            continue;
          }

          const snappedMeters = haversineMeters(targetPos, {
            lat: panoPos.lat(),
            lng: panoPos.lng(),
          });
          if (snappedMeters > 45) {
            setStreetViewSnapNote(
              `Nearest Street View · ${formatDistanceMeters(snappedMeters)} away`
            );
          }

          if (!panoInstanceRef.current) {
            panoInstanceRef.current = new streetViewLib.StreetViewPanorama(
              panoContainerRef.current,
              {
                pano: panoData.location.pano,
                pov: { heading: reading?.heading ?? 0, pitch: 4 },
                zoom: 1,
                addressControl: true,
                linksControl: true,
                panControl: true,
                zoomControl: true,
                showRoadLabels: true,
                enableCloseButton: false,
                fullscreenControl: false,
                motionTracking: false,
                motionTrackingControl: true,
              }
            );
          } else {
            panoInstanceRef.current.setPano(panoData.location.pano);
            panoInstanceRef.current.setPov({ heading: reading?.heading ?? 0, pitch: 4 });
            panoInstanceRef.current.setVisible(true);
          }
          setStreetViewLoading(false);
          return;
        } catch {
          // Try next wider radius
        }
      }

      if (!cancelled) {
        setStreetViewError(
          'No Google Street View imagery was found within 50 km of this exact spot. Turn on SV Roads to highlight every covered road worldwide in blue, then tap any blue road.'
        );
        setStreetViewLoading(false);
      }
    };

    void findPanorama();

    return () => {
      cancelled = true;
    };
  }, [streetViewOpen, streetViewLib, streetViewTarget, reading?.heading]);

  useEffect(() => {
    if (!streetViewOpen && panoInstanceRef.current) {
      panoInstanceRef.current.setVisible(false);
      panoInstanceRef.current = null;
    }
  }, [streetViewOpen]);

  return (
    <div className="relative w-full h-full min-h-[340px] rounded-2xl overflow-hidden border border-white/10 bg-[#0B1220]">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={reading ? { lat: reading.lat, lng: reading.lng } : WORLD_CENTER}
        defaultZoom={reading ? 17 : WORLD_ZOOM}
        mapTypeId={mapType}
        gestureHandling="greedy"
        disableDefaultUI
        zoomControl
        streetViewControl
        mapTypeControl={false}
        fullscreenControl={false}
        onDragstart={() => {
          if (followGps) onFollowGpsChange(false);
        }}
        onCameraChanged={(ev) => {
          if (ev.detail.center) {
            mapCenterRef.current = { lat: ev.detail.center.lat, lng: ev.detail.center.lng };
          }
        }}
        onClick={(ev) => {
          const latLng = ev.detail.latLng;
          if (!latLng) return;
          setActiveNearby(null);
          setSelectedPin({ lat: latLng.lat, lng: latLng.lng });
          setLayerMenuOpen(false);
        }}
        style={{ width: '100%', height: '100%' }}
      >
        {/* Live GPS Vehicle Marker */}
        {reading && (
          <AdvancedMarker
            position={{ lat: reading.lat, lng: reading.lng }}
            title={`Your Live Location · ${reading.lat.toFixed(5)}, ${reading.lng.toFixed(5)}`}
            zIndex={40}
          >
            <div className="relative flex items-center justify-center">
              <div
                className="w-10 h-10 rounded-full bg-[#070B14]/85 border-2 border-sky-400 shadow-lg flex items-center justify-center transition-transform duration-200"
                style={{ transform: `rotate(${headingDeg}deg)` }}
              >
                <Navigation className="w-5 h-5 text-sky-300 fill-sky-400" aria-hidden="true" />
              </div>
            </div>
          </AdvancedMarker>
        )}

        {/* User-clicked pin anywhere in the world */}
        {selectedPin && (
          <AdvancedMarker
            position={selectedPin}
            title={`Selected spot · ${selectedPin.lat.toFixed(5)}, ${selectedPin.lng.toFixed(5)}`}
            zIndex={45}
          >
            <Pin background="#38BDF8" borderColor="#070B14" glyphColor="#070B14" scale={1.1} />
          </AdvancedMarker>
        )}

        {/* Destination Marker */}
        {destination && (
          <AdvancedMarker position={destination.location} title={destination.label} zIndex={35}>
            <Pin background="#EF4444" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={1.1} />
          </AdvancedMarker>
        )}

        {/* Real Nearby Hospitals & Police Markers */}
        {nearbyPlaces.map((item) => (
          <AdvancedMarker
            key={item.id}
            position={item.location}
            title={item.label}
            zIndex={38}
            onClick={() => {
              setSelectedPin(null);
              setActiveNearby(item);
            }}
          >
            <Pin
              background={nearbyKind === 'hospital' ? '#10B981' : '#3B82F6'}
              borderColor="#070B14"
              glyphColor="#070B14"
              scale={0.95}
            />
          </AdvancedMarker>
        ))}

        <MapOverlays
          reading={reading}
          trail={trail}
          showTraffic={showTraffic}
          showStreetViewCoverage={showSvCoverage}
          followGps={followGps}
          destination={destination}
          jumpTarget={jumpTarget}
          onRouteComputed={onRouteComputed}
          onRouteError={onRouteError}
        />
      </GoogleMap>

      {/* Interactive Street View Overlay */}
      {streetViewOpen && (
        <div className="absolute inset-0 z-30 bg-[#070B14] flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-[#070B14]/95 border-b border-white/10">
            <button
              type="button"
              onClick={() => setStreetViewOpen(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-400 text-[#070B14] hover:bg-amber-300 min-h-[36px] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Back to Map
            </button>
            <div className="min-w-0 text-right">
              <p className="text-xs text-slate-200 truncate">
                Street View · {streetViewTarget?.label ?? 'Selected road'}
              </p>
              {streetViewSnapNote && (
                <p className="text-[11px] text-amber-300 tabular-nums truncate">
                  {streetViewSnapNote}
                </p>
              )}
            </div>
          </div>

          <div className="relative flex-1 min-h-[260px]">
            <div ref={panoContainerRef} className="w-full h-full" />
            {streetViewLoading && (
              <div className="absolute inset-0 bg-[#070B14]/85 flex items-center justify-center text-sm text-slate-200 px-4 text-center">
                Finding nearest Google Street View panorama...
              </div>
            )}
            {streetViewError && (
              <div className="absolute inset-0 bg-[#070B14]/95 flex flex-col items-center justify-center p-6 text-center gap-3">
                <Eye className="w-8 h-8 text-amber-400" aria-hidden="true" />
                <p className="text-sm text-slate-200 max-w-sm leading-relaxed">{streetViewError}</p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 mt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSvCoverage(true);
                      setStreetViewOpen(false);
                    }}
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-sky-400 text-[#070B14] hover:bg-sky-300 min-h-[40px]"
                  >
                    Show Street View Roads
                  </button>
                  <button
                    type="button"
                    onClick={() => setStreetViewOpen(false)}
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-white/10 text-white border border-white/20 hover:bg-white/20 min-h-[40px]"
                  >
                    Return to Map
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Top-Left Live Status Chip */}
      <div className="absolute top-3 left-3 z-20 flex items-center gap-2 rounded-lg bg-[#070B14]/88 backdrop-blur-md border border-white/15 px-3 py-1.5 text-xs text-slate-100 pointer-events-none max-w-[44%] sm:max-w-[48%] truncate">
        <span className="truncate tabular-nums">
          {reading
            ? reading.isManual
              ? `Pinned Location · ${reading.lat.toFixed(4)}, ${reading.lng.toFixed(4)}`
              : reading.accuracyMeters !== null && reading.accuracyMeters > 1000
              ? `Approx. area (±${(reading.accuracyMeters / 1000).toFixed(1)} km)`
              : `Your Location · ${reading.lat.toFixed(4)}, ${reading.lng.toFixed(4)}`
            : gpsStatus === 'acquiring'
            ? 'Finding your real location...'
            : gpsStatus === 'denied'
            ? 'Location permission blocked'
            : gpsStatus === 'unavailable' || gpsStatus === 'error'
            ? 'Location unavailable — tap Locate Me'
            : 'Tap Locate Me for your location'}
        </span>
      </div>

      {/* Top-Right Compact Controls */}
      <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={openDefaultStreetView}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold rounded-lg border border-sky-400/50 bg-[#070B14]/90 backdrop-blur-md text-sky-200 hover:bg-sky-400 hover:text-[#070B14] transition-colors min-h-[38px] whitespace-nowrap shrink-0"
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Street View</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSvCoverage((prev) => !prev)}
            aria-pressed={showSvCoverage}
            title="Highlight roads worldwide with Google Street View imagery in blue"
            className={`px-2.5 sm:px-3 py-2 text-xs font-medium rounded-lg border backdrop-blur-md transition-colors min-h-[38px] whitespace-nowrap shrink-0 ${
              showSvCoverage
                ? 'bg-sky-400 text-[#070B14] border-sky-300'
                : 'bg-[#070B14]/88 text-slate-200 border-white/15 hover:bg-[#0E1525]'
            }`}
          >
            SV Roads
          </button>

          <button
            type="button"
            onClick={onToggleTraffic}
            aria-pressed={showTraffic}
            className={`hidden md:inline-flex items-center px-3 py-2 text-xs font-medium rounded-lg border backdrop-blur-md transition-colors min-h-[38px] whitespace-nowrap shrink-0 ${
              showTraffic
                ? 'bg-amber-400 text-[#070B14] border-amber-400'
                : 'bg-[#070B14]/88 text-slate-200 border-white/15 hover:bg-[#0E1525]'
            }`}
          >
            {showTraffic ? 'Traffic' : 'No Traffic'}
          </button>

          <button
            type="button"
            onClick={() => setLayerMenuOpen((prev) => !prev)}
            aria-expanded={layerMenuOpen}
            aria-label="Map view and world regions"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium rounded-lg border border-white/15 bg-[#070B14]/88 backdrop-blur-md text-slate-200 hover:bg-[#0E1525] transition-colors min-h-[38px] whitespace-nowrap shrink-0"
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">View</span>
          </button>
        </div>

        {layerMenuOpen && (
          <div className="rounded-xl border border-white/15 bg-[#070B14]/95 backdrop-blur-md p-2.5 flex flex-col gap-2 w-[230px] shadow-2xl max-h-[360px] overflow-y-auto">
            <div className="flex flex-col gap-1">
              <p className="px-1.5 text-[11px] font-medium text-slate-400">Map Layer</p>
              {MAP_TYPES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onMapTypeChange(item.id);
                    setLayerMenuOpen(false);
                  }}
                  className={`px-2.5 py-2 text-left text-xs font-medium rounded-lg transition-colors min-h-[36px] ${
                    mapType === item.id
                      ? 'bg-amber-400 text-[#070B14]'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  onToggleTraffic();
                  setLayerMenuOpen(false);
                }}
                className="md:hidden px-2.5 py-2 text-left text-xs font-medium rounded-lg text-slate-200 hover:bg-white/10 min-h-[36px] flex items-center justify-between"
              >
                <span>Live Traffic</span>
                <span className={showTraffic ? 'text-amber-300' : 'text-slate-500'}>
                  {showTraffic ? 'On' : 'Off'}
                </span>
              </button>
            </div>

            <div className="border-t border-white/10 pt-2">
              <p className="px-1.5 text-[11px] font-medium text-slate-400 mb-1.5">
                Nearby Emergency (6 km)
              </p>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    void searchNearbySafety('hospital');
                    setLayerMenuOpen(false);
                  }}
                  className={`inline-flex items-center justify-center gap-1 px-2 py-2 text-[11px] font-medium rounded-md border min-h-[34px] ${
                    nearbyKind === 'hospital'
                      ? 'bg-emerald-400 text-[#070B14] border-emerald-300 font-semibold'
                      : 'text-slate-200 bg-white/5 border-white/10 hover:bg-white/15'
                  }`}
                >
                  <Hospital className="w-3.5 h-3.5" aria-hidden="true" />
                  Hospitals
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void searchNearbySafety('police');
                    setLayerMenuOpen(false);
                  }}
                  className={`inline-flex items-center justify-center gap-1 px-2 py-2 text-[11px] font-medium rounded-md border min-h-[34px] ${
                    nearbyKind === 'police'
                      ? 'bg-blue-400 text-[#070B14] border-blue-300 font-semibold'
                      : 'text-slate-200 bg-white/5 border-white/10 hover:bg-white/15'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                  Police
                </button>
              </div>
            </div>

            <div className="border-t border-white/10 pt-2">
              <p className="px-1.5 text-[11px] font-medium text-slate-400 mb-1.5">Explore World</p>
              <button
                type="button"
                onClick={() => {
                  jumpTo(WORLD_CENTER, WORLD_ZOOM);
                  setShowSvCoverage(true);
                  setLayerMenuOpen(false);
                }}
                className="w-full mb-1.5 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg bg-sky-400/15 border border-sky-400/40 text-sky-200 hover:bg-sky-400 hover:text-[#070B14] transition-colors min-h-[36px]"
              >
                <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                World View
              </button>
              <div className="grid grid-cols-2 gap-1">
                {WORLD_REGIONS.map((region) => (
                  <button
                    key={region.id}
                    type="button"
                    onClick={() => {
                      jumpTo(region.center, region.zoom);
                      setLayerMenuOpen(false);
                    }}
                    className="px-2 py-1.5 text-left text-[11px] font-medium rounded-md text-slate-200 bg-white/5 hover:bg-white/15 transition-colors min-h-[32px] truncate"
                  >
                    {region.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {(nearbyLoading || nearbyError) && (
        <div className="absolute top-14 left-3 z-20 rounded-lg border border-white/15 bg-[#070B14]/92 px-3 py-1.5 text-xs text-slate-200 max-w-[70%]">
          {nearbyLoading
            ? `Searching nearby ${nearbyKind === 'hospital' ? 'hospitals' : 'police stations'}...`
            : nearbyError}
        </div>
      )}

      {/* Active Nearby Hospital / Police Info Bar */}
      {activeNearby ? (
        <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/40 bg-[#070B14]/95 px-3 py-2.5 shadow-2xl">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">{activeNearby.label}</p>
            {activeNearby.address && (
              <p className="text-[11px] text-slate-400 truncate">{activeNearby.address}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onSelectDestination && (
              <button
                type="button"
                onClick={() => {
                  onSelectDestination({
                    label: activeNearby.label,
                    address: activeNearby.address || activeNearby.label,
                    location: activeNearby.location,
                  });
                  onFollowGpsChange(false);
                  setActiveNearby(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-[#070B14] hover:bg-amber-300 min-h-[36px] whitespace-nowrap"
              >
                <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                Route Here
              </button>
            )}
            <button
              type="button"
              onClick={() => openStreetViewAt(activeNearby.location, activeNearby.label)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-sky-400 text-[#070B14] hover:bg-sky-300 min-h-[36px] whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              Street View
            </button>
            <button
              type="button"
              onClick={() => setActiveNearby(null)}
              aria-label="Close place details"
              className="p-2 rounded-lg border border-white/15 text-slate-300 hover:text-white min-h-[36px] min-w-[36px] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : selectedPin ? (
        <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-400/40 bg-[#070B14]/94 backdrop-blur-md px-3 py-2.5 shadow-2xl">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
            <span className="font-mono text-xs text-white tabular-nums truncate">
              {selectedPin.lat.toFixed(5)}, {selectedPin.lng.toFixed(5)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onSetManualLocation && (
              <button
                type="button"
                onClick={() => {
                  onSetManualLocation(selectedPin.lat, selectedPin.lng);
                  onFollowGpsChange(true);
                  setSelectedPin(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-[#070B14] hover:bg-amber-300 min-h-[36px] whitespace-nowrap shrink-0"
              >
                <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                Use as My Location
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                openStreetViewAt(
                  selectedPin,
                  `${selectedPin.lat.toFixed(4)}, ${selectedPin.lng.toFixed(4)}`
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-sky-400 text-[#070B14] hover:bg-sky-300 min-h-[36px] whitespace-nowrap shrink-0"
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              Open Street View
            </button>
            <button
              type="button"
              onClick={() => setSelectedPin(null)}
              aria-label="Clear selected pin"
              className="p-2 rounded-lg border border-white/15 text-slate-300 hover:text-white hover:bg-white/10 min-h-[36px] min-w-[36px] flex items-center justify-center"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : destination && onSetManualLocation ? (
        <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-[#070B14]/94 backdrop-blur-md px-3 py-2.5 shadow-2xl">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            <span className="text-xs font-medium text-white truncate">
              {destination.label}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onSetManualLocation(destination.location.lat, destination.location.lng);
                onFollowGpsChange(true);
                onClearDestination?.();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-[#070B14] hover:bg-amber-300 min-h-[36px] whitespace-nowrap shrink-0"
            >
              <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
              Use as My Location
            </button>
            <button
              type="button"
              onClick={() => openStreetViewAt(destination.location, destination.label)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-sky-400 text-[#070B14] hover:bg-sky-300 min-h-[36px] whitespace-nowrap shrink-0"
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              Street View
            </button>
          </div>
        </div>
      ) : (
        /* Bottom-Left Recenter / Follow Vehicle + All India Buttons */
        <div className="absolute bottom-3 left-3 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!isTracking) {
                onRequestStartGps();
              }
              onFollowGpsChange(true);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border backdrop-blur-md transition-colors min-h-[40px] whitespace-nowrap shrink-0 ${
              followGps && reading
                ? 'bg-sky-400 text-[#070B14] border-sky-300'
                : 'bg-[#070B14]/90 text-white border-white/20 hover:bg-[#0E1525]'
            }`}
          >
            {reading ? (
              <LocateFixed className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Crosshair className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{reading ? (followGps ? 'Following GPS' : 'Recenter GPS') : 'Locate Me'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              jumpTo(WORLD_CENTER, WORLD_ZOOM);
              setShowSvCoverage(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-white/20 bg-[#070B14]/90 backdrop-blur-md text-slate-100 hover:bg-[#0E1525] transition-colors min-h-[40px] whitespace-nowrap shrink-0"
          >
            <Globe className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
            <span>World</span>
          </button>
        </div>
      )}
    </div>
  );
}
