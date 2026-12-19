import { useEffect, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Box,
  Camera,
  CarFront,
  Check,
  Compass,
  Copy,
  ExternalLink,
  Gauge,
  Map as MapIcon,
  Mountain,
  Navigation,
  Play,
  Route,
  Satellite,
  ShieldAlert,
  Smartphone,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useLiveGps } from '../hooks/useLiveGps';
import { speakWarning, stopSpeaking, type VoiceLanguage } from '../lib/voiceAlert';
import {
  accuracyToSignalLabel,
  headingToCompass,
  type GpsMapType,
  type RouteSummary,
} from '../types/maps';
import { DashCamAnalyzer } from './DashCamAnalyzer';
import { DestinationSearch, type SelectedDestination } from './DestinationSearch';
import type { PrototypeDeviceMode } from './LandingPage';
import { LiveSatelliteMap } from './LiveSatelliteMap';
import { RiskAnalyticsPanel } from './RiskAnalyticsPanel';
import { RoadGuard3DModel } from './RoadGuard3DModel';
import { SosDrawer, type EmergencyContact } from './SosDrawer';

type VehicleTypeId = 'car' | 'ev_car' | 'ev_scooter' | 'ev_bus';

interface SavedAlertEntry {
  id: string;
  timestamp: number;
  speedKmh: number;
  limitKmh: number;
  vehicleType: VehicleTypeId;
  lat: number;
  lng: number;
}

const PREFS_KEY = 'roadguard_prefs_v1';
const SOS_CONTACT_KEY = 'roadguard_sos_contact_v1';
const ALERT_HISTORY_KEY = 'roadguard_alert_history_v1';

const VEHICLE_LABELS: Record<VehicleTypeId, string> = {
  car: 'Car',
  ev_car: 'EV Car',
  ev_scooter: 'E-Scooter',
  ev_bus: 'EV Bus',
};

function readPrefs(): {
  vehicleType: VehicleTypeId;
  speedLimitKmh: number;
  voiceLang: VoiceLanguage;
} {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { vehicleType: 'car', speedLimitKmh: 60, voiceLang: 'en' };
    const parsed = JSON.parse(raw) as Partial<{
      vehicleType: VehicleTypeId;
      speedLimitKmh: number;
      voiceLang: VoiceLanguage;
    }>;
    const validVehicles: VehicleTypeId[] = ['car', 'ev_car', 'ev_scooter', 'ev_bus'];
    return {
      vehicleType:
        parsed.vehicleType && validVehicles.includes(parsed.vehicleType)
          ? parsed.vehicleType
          : 'car',
      speedLimitKmh:
        typeof parsed.speedLimitKmh === 'number' &&
        parsed.speedLimitKmh >= 30 &&
        parsed.speedLimitKmh <= 120
          ? parsed.speedLimitKmh
          : 60,
      voiceLang: parsed.voiceLang === 'ta' ? 'ta' : 'en',
    };
  } catch {
    return { vehicleType: 'car', speedLimitKmh: 60, voiceLang: 'en' };
  }
}

function readEmergencyContact(): EmergencyContact {
  try {
    const raw = window.localStorage.getItem(SOS_CONTACT_KEY);
    if (!raw) return { name: '', phone: '' };
    const parsed = JSON.parse(raw) as Partial<EmergencyContact>;
    return {
      name: typeof parsed.name === 'string' ? parsed.name : '',
      phone: typeof parsed.phone === 'string' ? parsed.phone : '',
    };
  } catch {
    return { name: '', phone: '' };
  }
}

function readAlertHistory(): SavedAlertEntry[] {
  try {
    const raw = window.localStorage.getItem(ALERT_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedAlertEntry[]).slice(0, 30) : [];
  } catch {
    return [];
  }
}

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

interface PrototypeViewProps {
  initialMode: PrototypeDeviceMode;
  onExit: () => void;
}

type MobileTab = 'map' | 'route' | '3d' | 'analytics';
type CarSourceTab = 'live' | '3d' | 'cam' | 'analytics';

function formatDuration(ms: number): string {
  const mins = Math.max(1, Math.round(ms / 60000));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs} hr ${rem} min` : `${hrs} hr`;
}

export function PrototypeView({ initialMode, onExit }: PrototypeViewProps) {
  const [deviceMode, setDeviceMode] = useState<PrototypeDeviceMode>(initialMode);
  const [carSourceTab, setCarSourceTab] = useState<CarSourceTab>('live');
  const [mobileTab, setMobileTab] = useState<MobileTab>('map');

  // Real GPS & Google Maps Satellite State
  const gps = useLiveGps();
  const [mapType, setMapType] = useState<GpsMapType>('hybrid');
  const [showTraffic, setShowTraffic] = useState(true);
  const [followGps, setFollowGps] = useState(true);
  const [destination, setDestination] = useState<SelectedDestination | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [copiedCoords, setCopiedCoords] = useState(false);

  // Persisted voice safety alert settings, language, SOS contact & vehicle profile
  const [vehicleType, setVehicleType] = useState<VehicleTypeId>(() => readPrefs().vehicleType);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [voiceLang, setVoiceLang] = useState<VoiceLanguage>(() => readPrefs().voiceLang);
  const [speedLimitKmh, setSpeedLimitKmh] = useState<number>(() => readPrefs().speedLimitKmh);
  const [sosOpen, setSosOpen] = useState(false);
  const [emergencyContact, setEmergencyContact] = useState<EmergencyContact>(readEmergencyContact);
  const [alertHistory, setAlertHistory] = useState<SavedAlertEntry[]>(readAlertHistory);
  const lastOverspeedSpokeRef = useRef(0);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({ vehicleType, speedLimitKmh, voiceLang })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [vehicleType, speedLimitKmh, voiceLang]);

  const handleSaveEmergencyContact = (next: EmergencyContact) => {
    setEmergencyContact(next);
    try {
      window.localStorage.setItem(SOS_CONTACT_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleClearAlertHistory = () => {
    setAlertHistory([]);
    try {
      window.localStorage.removeItem(ALERT_HISTORY_KEY);
    } catch {
      // Ignore storage quota errors
    }
  };

  const selectVehicleType = (next: VehicleTypeId) => {
    setVehicleType(next);
    if (next === 'ev_scooter') setSpeedLimitKmh(45);
    else if (next === 'ev_bus') setSpeedLimitKmh(50);
    else setSpeedLimitKmh(60);
  };

  const [sessionOverspeedCount, setSessionOverspeedCount] = useState(0);
  const autoStartedGpsRef = useRef(false);

  // Immediately request the user's real device location when opening the map prototype
  // (unless they already pinned their exact town/street manually).
  useEffect(() => {
    if (autoStartedGpsRef.current) return;
    autoStartedGpsRef.current = true;
    if (!gps.reading?.isManual) {
      gps.startTracking();
    }
  }, [gps.reading?.isManual, gps.startTracking]);

  const signal = accuracyToSignalLabel(gps.reading?.accuracyMeters ?? null);
  const isRoughNetworkFix =
    !gps.reading?.isManual &&
    gps.reading?.accuracyMeters != null &&
    gps.reading.accuracyMeters > 1000;
  const accuracyDisplay =
    gps.reading?.accuracyMeters != null
      ? gps.reading.accuracyMeters >= 1000
        ? `±${(gps.reading.accuracyMeters / 1000).toFixed(1)} km`
        : `±${gps.reading.accuracyMeters} m`
      : '—';
  const isOverspeeding =
    gps.reading !== null && gps.reading.speedKmh > speedLimitKmh && gps.isTracking;

  // Speak & locally log real overspeed alert when actual GPS speed exceeds user's limit
  useEffect(() => {
    if (!isOverspeeding || !gps.reading) return;
    const now = Date.now();
    if (now - lastOverspeedSpokeRef.current < 15000) return;
    lastOverspeedSpokeRef.current = now;
    setSessionOverspeedCount((c) => c + 1);
    const entry: SavedAlertEntry = {
      id: `${now}-${Math.round(gps.reading.speedKmh)}`,
      timestamp: now,
      speedKmh: gps.reading.speedKmh,
      limitKmh: speedLimitKmh,
      vehicleType,
      lat: gps.reading.lat,
      lng: gps.reading.lng,
    };
    setAlertHistory((prev) => {
      const next = [entry, ...prev].slice(0, 30);
      try {
        window.localStorage.setItem(ALERT_HISTORY_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
    if (voiceEnabled) {
      const message =
        voiceLang === 'ta'
          ? `வேக எச்சரிக்கை! நீங்கள் மணிக்கு ${gps.reading.speedKmh} கிலோமீட்டர் வேகத்தில் செல்கிறீர்கள். வரம்பு ${speedLimitKmh}. தயவுசெய்து வேகத்தைக் குறையுங்கள்.`
          : `Speed alert! You are traveling at ${gps.reading.speedKmh} kilometers per hour, above your ${speedLimitKmh} kilometer per hour limit. Please slow down.`;
      speakWarning(message, 'critical', { force: true, chime: true, lang: voiceLang });
    }
  }, [voiceEnabled, voiceLang, vehicleType, isOverspeeding, gps.reading, speedLimitKmh]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const handleCopyCoords = async () => {
    if (!gps.reading) return;
    const coordsText = `${gps.reading.lat.toFixed(6)}, ${gps.reading.lng.toFixed(6)}`;
    try {
      await navigator.clipboard.writeText(coordsText);
      setCopiedCoords(true);
      window.setTimeout(() => setCopiedCoords(false), 2000);
    } catch {
      // Clipboard blocked in some contexts
    }
  };

  const handleRouteComputed = (summary: RouteSummary | null) => {
    setRouteSummary(summary);
    if (summary && voiceEnabled) {
      const km = (summary.distanceMeters / 1000).toFixed(1);
      const message =
        voiceLang === 'ta'
          ? `${summary.destinationLabel} செல்லும் பாதை தயாராக உள்ளது. தூரம் ${km} கிலோமீட்டர், நேரம் ${formatDuration(
              summary.durationMillis
            )}.`
          : `Route ready to ${summary.destinationLabel}. Distance ${km} kilometers, estimated time ${formatDuration(
              summary.durationMillis
            )}.`;
      speakWarning(message, 'caution', { force: true, chime: false, lang: voiceLang });
    }
  };

  const toggleVoice = () => {
    setVoiceEnabled((prev) => {
      if (prev) stopSpeaking();
      return !prev;
    });
  };

  const handleTestVoice = () => {
    const message =
      voiceLang === 'ta'
        ? gps.reading
          ? `GPS இணைக்கப்பட்டது. தற்போதைய வேகம் மணிக்கு ${gps.reading.speedKmh} கிலோமீட்டர். வேக வரம்பு ${speedLimitKmh}.`
          : `தமிழ் குரல் எச்சரிக்கை தயார். உங்கள் நேரடி இடத்தைப் பெற GPS தொடங்கவும். வேக வரம்பு ${speedLimitKmh}.`
        : gps.reading
        ? `GPS connected. Current speed ${gps.reading.speedKmh} kilometers per hour, heading ${headingToCompass(
            gps.reading.heading
          )}. Speed alert limit set to ${speedLimitKmh} kilometers per hour.`
        : `Voice alerts ready. Tap Start GPS to track your live satellite location and speed limit warnings at ${speedLimitKmh} kilometers per hour.`;
    speakWarning(message, 'caution', { force: true, chime: true, lang: voiceLang });
  };

  const googleMapsExternalUrl = gps.reading
    ? `https://www.google.com/maps/search/?api=1&query=${gps.reading.lat},${gps.reading.lng}`
    : null;

  const missingKeyNotice = (
    <div className="w-full h-full min-h-[340px] rounded-2xl border border-amber-400/30 bg-[#0E1525] flex flex-col items-center justify-center p-6 text-center">
      <Satellite className="w-10 h-10 text-amber-400 mb-3" aria-hidden="true" />
      <h2 className="text-lg font-semibold text-white mb-2">Google Maps key needed</h2>
      <p className="text-sm text-slate-300 max-w-sm leading-relaxed">
        Add your Google Maps Platform API key in environment configuration (
        <span className="font-mono text-xs">VITE_GOOGLE_MAPS_API_KEY</span>) to display live
        satellite imagery, traffic, and driving routes.
      </p>
    </div>
  );

  const mapNode = MAPS_API_KEY ? (
    <LiveSatelliteMap
      reading={gps.reading}
      trail={gps.trail}
      mapType={mapType}
      onMapTypeChange={setMapType}
      showTraffic={showTraffic}
      onToggleTraffic={() => setShowTraffic((prev) => !prev)}
      followGps={followGps}
      onFollowGpsChange={setFollowGps}
      destination={destination}
      onRouteComputed={handleRouteComputed}
      onRouteError={setRouteError}
      isTracking={gps.isTracking}
      gpsStatus={gps.status}
      onRequestStartGps={gps.startTracking}
      onSetManualLocation={gps.setManualLocation}
      onSelectDestination={(dest) => {
        setDestination(dest);
        setFollowGps(false);
        if (deviceMode === 'mobile') setMobileTab('map');
      }}
      onClearDestination={() => {
        setDestination(null);
        setRouteSummary(null);
        setRouteError(null);
      }}
    />
  ) : (
    missingKeyNotice
  );

  const savedAlertLogCard = (
    <section className="rounded-2xl border border-white/10 bg-[#0E1525] p-5 mt-4">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div>
          <h3 className="text-sm sm:text-base font-semibold text-white">
            Saved Device Alert Log
          </h3>
          <p className="text-xs text-slate-400">
            Stored locally on this device ({alertHistory.length} saved)
          </p>
        </div>
        {alertHistory.length > 0 && (
          <button
            type="button"
            onClick={handleClearAlertHistory}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 min-h-[36px]"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Clear Log
          </button>
        )}
      </div>

      {alertHistory.length === 0 ? (
        <p className="text-xs sm:text-sm text-slate-400 py-4 text-center border border-dashed border-white/10 rounded-xl">
          No overspeed alerts logged on this device yet. Real alerts recorded during live GPS
          tracking will appear here.
        </p>
      ) : (
        <div className="divide-y divide-white/10 max-h-[260px] overflow-y-auto">
          {alertHistory.map((item) => (
            <div
              key={item.id}
              className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
            >
              <div className="min-w-0">
                <p className="font-medium text-white tabular-nums">
                  {item.speedKmh} km/h{' '}
                  <span className="text-red-300 font-normal">
                    (limit {item.limitKmh} km/h)
                  </span>
                </p>
                <p className="text-[11px] text-slate-400 font-mono tabular-nums truncate">
                  {VEHICLE_LABELS[item.vehicleType]} · {item.lat.toFixed(4)}, {item.lng.toFixed(4)}
                </p>
              </div>
              <span className="text-[11px] text-slate-400 whitespace-nowrap tabular-nums shrink-0">
                {new Date(item.timestamp).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  const content = (
    <div className="min-h-screen bg-[#070B14] text-[#F1F5F9] flex flex-col">
      {/* Compact Prototype Top Bar */}
      <header className="sticky top-0 z-40 bg-[#070B14]/95 backdrop-blur-md border-b border-white/10 pt-safe">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 text-sm text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors min-h-[40px] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Overview</span>
            </button>
            <span className="font-display text-xl font-bold tracking-wide text-white truncate">
              ROADGUARD 360
            </span>
          </div>

          <div
            className="flex items-center gap-1 p-1 rounded-lg bg-[#0E1525] border border-white/10 shrink-0"
            role="group"
            aria-label="Display layout"
          >
            <button
              type="button"
              onClick={() => setDeviceMode('car')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors min-h-[34px] whitespace-nowrap shrink-0 ${
                deviceMode === 'car'
                  ? 'bg-amber-400 text-[#070B14]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <CarFront className="w-4 h-4" aria-hidden="true" />
              <span className="sm:hidden">Car</span>
              <span className="hidden sm:inline">Car Display</span>
            </button>
            <button
              type="button"
              onClick={() => setDeviceMode('mobile')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors min-h-[34px] whitespace-nowrap shrink-0 ${
                deviceMode === 'mobile'
                  ? 'bg-amber-400 text-[#070B14]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Smartphone className="w-4 h-4" aria-hidden="true" />
              <span>Mobile</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setVoiceLang((prev) => (prev === 'en' ? 'ta' : 'en'))}
              aria-label="Toggle voice language between English and Tamil"
              className="px-2.5 py-2 text-xs font-semibold rounded-lg border border-sky-400/40 bg-sky-400/10 text-sky-200 hover:bg-sky-400/20 min-h-[40px] whitespace-nowrap shrink-0"
            >
              {voiceLang === 'ta' ? 'தமிழ்' : 'EN'}
            </button>

            <button
              type="button"
              onClick={toggleVoice}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium rounded-lg border transition-colors min-h-[40px] whitespace-nowrap shrink-0 ${
                voiceEnabled
                  ? 'border-amber-400/50 text-amber-300 bg-amber-400/10'
                  : 'border-white/15 text-slate-400 bg-white/5 hover:text-white'
              }`}
              aria-pressed={voiceEnabled}
            >
              {voiceEnabled ? (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              )}
              <span className="hidden md:inline">{voiceEnabled ? 'Voice On' : 'Muted'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSosOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg bg-red-600 hover:bg-red-500 text-white min-h-[40px] whitespace-nowrap shrink-0"
            >
              <ShieldAlert className="w-4 h-4" aria-hidden="true" />
              <span>SOS</span>
            </button>
          </div>
        </div>
      </header>

      {/* CAR DISPLAY (LANDSCAPE WIDESCREEN COCKPIT) */}
      {deviceMode === 'car' ? (
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-4 flex flex-col gap-4">
          {/* Source Mode Switch & Destination Search Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCarSourceTab('live')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold rounded-lg border transition-colors min-h-[42px] whitespace-nowrap shrink-0 ${
                  carSourceTab === 'live'
                    ? 'bg-white text-[#070B14] border-white'
                    : 'bg-[#0E1525] text-slate-300 border-white/10 hover:text-white'
                }`}
              >
                <Satellite className="w-4 h-4" aria-hidden="true" />
                Live GPS &amp; Map
              </button>
              <button
                type="button"
                onClick={() => setCarSourceTab('3d')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border transition-colors min-h-[42px] whitespace-nowrap shrink-0 ${
                  carSourceTab === '3d'
                    ? 'bg-white text-[#070B14] border-white'
                    : 'bg-[#0E1525] text-slate-300 border-white/10 hover:text-white'
                }`}
              >
                <Box className="w-4 h-4" aria-hidden="true" />
                3D Model
              </button>
              <button
                type="button"
                onClick={() => setCarSourceTab('cam')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border transition-colors min-h-[42px] whitespace-nowrap shrink-0 ${
                  carSourceTab === 'cam'
                    ? 'bg-white text-[#070B14] border-white'
                    : 'bg-[#0E1525] text-slate-300 border-white/10 hover:text-white'
                }`}
              >
                <Camera className="w-4 h-4" aria-hidden="true" />
                Car Camera
              </button>
              <button
                type="button"
                onClick={() => setCarSourceTab('analytics')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border transition-colors min-h-[42px] whitespace-nowrap shrink-0 ${
                  carSourceTab === 'analytics'
                    ? 'bg-white text-[#070B14] border-white'
                    : 'bg-[#0E1525] text-slate-300 border-white/10 hover:text-white'
                }`}
              >
                <BarChart3 className="w-4 h-4" aria-hidden="true" />
                Analytics
              </button>
            </div>

            {carSourceTab === 'live' && MAPS_API_KEY && (
              <div className="flex-1 min-w-[260px] max-w-md">
                <DestinationSearch
                  biasLat={gps.reading?.lat}
                  biasLng={gps.reading?.lng}
                  activeDestination={destination}
                  onSelect={(dest) => {
                    setDestination(dest);
                    setFollowGps(false);
                  }}
                  onClear={() => {
                    setDestination(null);
                    setRouteSummary(null);
                    setRouteError(null);
                    setFollowGps(true);
                  }}
                />
              </div>
            )}

            {carSourceTab === 'live' && (
              <button
                type="button"
                onClick={gps.isTracking ? gps.stopTracking : gps.startTracking}
                className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-colors min-h-[42px] whitespace-nowrap shrink-0 ${
                  gps.isTracking
                    ? 'bg-red-500/20 text-red-200 border border-red-400/50 hover:bg-red-500/30'
                    : 'bg-amber-400 text-[#070B14] hover:bg-amber-300'
                }`}
              >
                {gps.isTracking ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    Stop GPS
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    Start Live GPS
                  </>
                )}
              </button>
            )}
          </div>

          {carSourceTab === 'live' ? (
            <>
              {(gps.errorMessage || routeError || isRoughNetworkFix) && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-400/35 bg-amber-950/60 px-4 py-2.5 text-sm text-amber-200 flex flex-wrap items-center justify-between gap-2.5"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {gps.errorMessage ??
                        routeError ??
                        `Your browser returned a rough network/ISP location (${accuracyDisplay}), which ISPs often route to a major city like Chennai instead of your town. Search your exact town above and tap "Use as My Location", or open on a phone with GPS outdoors.`}
                    </span>
                  </span>
                  {gps.isEmbedded && (gps.errorMessage || isRoughNetworkFix) && typeof window !== 'undefined' && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 text-[#070B14] text-xs font-semibold hover:bg-amber-300 whitespace-nowrap shrink-0"
                    >
                      Open in Full Tab
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              )}

              {isOverspeeding && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-500 bg-red-950/90 px-4 py-3 text-sm font-semibold text-red-100 flex items-center justify-between gap-3"
                >
                  <span className="flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-red-300 shrink-0" aria-hidden="true" />
                    Overspeed Warning — {gps.reading?.speedKmh} km/h exceeds your {speedLimitKmh} km/h limit. Slow down.
                  </span>
                </div>
              )}

              <div className="grid lg:grid-cols-12 gap-5 items-stretch flex-1">
                {/* Main Real Google Maps Satellite View */}
                <div className="lg:col-span-8 h-[520px] lg:h-[600px]">
                  {mapNode}
                </div>

                {/* Live Satellite GPS Telemetry Panel */}
                <aside className="lg:col-span-4 flex flex-col gap-4">
                  {/* Live Speed & Compass Card */}
                  <div
                    className={`rounded-2xl border p-5 transition-colors ${
                      isOverspeeding
                        ? 'bg-red-950/85 border-red-500'
                        : 'bg-[#0E1525] border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <span className="text-xs font-medium text-slate-300">
                        Live GPS Telemetry
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          signal.tier === 'strong'
                            ? 'text-emerald-300'
                            : signal.tier === 'moderate'
                            ? 'text-amber-300'
                            : signal.tier === 'weak'
                            ? 'text-red-300'
                            : 'text-slate-400'
                        }`}
                      >
                        {gps.status === 'acquiring'
                          ? 'Waiting for GPS...'
                          : gps.reading?.isManual
                          ? 'Pinned manually'
                          : signal.label}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-4 pb-4 mb-4 border-b border-white/10">
                      <div>
                        <p className="text-xs text-slate-400 mb-1">Road Speed</p>
                        <p className="font-display text-6xl font-bold text-white tabular-nums leading-none">
                          {gps.reading && !gps.reading.isManual ? gps.reading.speedKmh : '—'}
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          {gps.reading?.isManual
                            ? 'Tap Start GPS for speed'
                            : gps.reading
                            ? 'km/h (GPS)'
                            : 'Start GPS to read'}
                        </p>
                      </div>
                      <div className="flex flex-col justify-between">
                        <div>
                          <p className="text-xs text-slate-400 mb-0.5">Heading</p>
                          <p className="text-base font-semibold text-white tabular-nums flex items-center gap-1.5">
                            <Compass className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                            {headingToCompass(gps.reading?.heading ?? null)}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400 mb-0.5">Accuracy</p>
                          <p className="font-mono text-sm text-white tabular-nums">
                            {accuracyDisplay}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Exact Lat / Lng + Altitude + Trip Distance */}
                    <div className="space-y-3 text-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs text-slate-400">Coordinates (Lat, Lng)</p>
                          <p className="font-mono text-sm text-sky-300 tabular-nums mt-0.5">
                            {gps.reading
                              ? `${gps.reading.lat.toFixed(6)}, ${gps.reading.lng.toFixed(6)}`
                              : 'Not locked yet'}
                          </p>
                        </div>
                        {gps.reading && (
                          <button
                            type="button"
                            onClick={handleCopyCoords}
                            aria-label="Copy GPS coordinates"
                            className="p-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 min-h-[38px] min-w-[38px] flex items-center justify-center"
                          >
                            {copiedCoords ? (
                              <Check className="w-4 h-4 text-emerald-300" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/10">
                        <div>
                          <p className="text-xs text-slate-400">Trip Distance</p>
                          <p className="font-mono text-sm font-semibold text-white tabular-nums flex items-center gap-1.5 mt-0.5">
                            <Route className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                            {gps.totalDistanceKm.toFixed(2)} km
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400">Elevation</p>
                          <p className="font-mono text-sm font-semibold text-white tabular-nums flex items-center gap-1.5 mt-0.5">
                            <Mountain className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                            {gps.reading?.altitudeMeters != null
                              ? `${gps.reading.altitudeMeters} m`
                              : '—'}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Active Route Card */}
                  {routeSummary && (
                    <div className="rounded-2xl border border-sky-400/35 bg-[#0E1525] p-4">
                      <p className="text-xs text-sky-300 mb-1">Active Driving Route</p>
                      <p className="text-base font-semibold text-white truncate mb-2">
                        {routeSummary.destinationLabel}
                      </p>
                      <div className="flex items-center gap-5 text-sm tabular-nums">
                        <span className="font-semibold text-white">
                          {(routeSummary.distanceMeters / 1000).toFixed(1)} km
                        </span>
                        <span className="text-amber-300 font-semibold">
                          {formatDuration(routeSummary.durationMillis)}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Real Speed-Limit Voice Alert Control */}
                  <div className="rounded-2xl border border-white/10 bg-[#0E1525] p-5 flex flex-col gap-4">
                    <div>
                      <p className="text-[11px] font-medium text-slate-400 mb-1.5">
                        Vehicle Type (Normal &amp; Electric)
                      </p>
                      <div className="grid grid-cols-4 gap-1">
                        {(
                          [
                            ['car', 'Car'],
                            ['ev_car', 'EV Car'],
                            ['ev_scooter', 'E-Scooter'],
                            ['ev_bus', 'EV Bus'],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => selectVehicleType(id)}
                            className={`px-2 py-1.5 text-[11px] font-medium rounded-lg border transition-colors min-h-[34px] whitespace-nowrap ${
                              vehicleType === id
                                ? 'bg-emerald-400 text-[#070B14] border-emerald-300 font-semibold'
                                : 'bg-[#070B14]/70 text-slate-300 border-white/10 hover:text-white'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white flex items-center gap-2">
                        <Gauge className="w-4 h-4 text-amber-400" aria-hidden="true" />
                        Speed Limit Voice Alert
                      </span>
                      <span className="font-mono text-sm font-semibold text-amber-300 tabular-nums">
                        {speedLimitKmh} km/h
                      </span>
                    </div>
                    <input
                      type="range"
                      min={30}
                      max={120}
                      step={5}
                      value={speedLimitKmh}
                      onChange={(e) => setSpeedLimitKmh(Number(e.target.value))}
                      aria-label="Speed limit warning threshold"
                      className="w-full accent-amber-400"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleTestVoice}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm font-medium rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-white min-h-[42px]"
                      >
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                        Test Voice
                      </button>
                      <button
                        type="button"
                        onClick={gps.clearTrail}
                        disabled={gps.trail.length === 0}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm font-medium rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 disabled:opacity-40 text-slate-200 min-h-[42px]"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        Reset Trip
                      </button>
                    </div>
                    {googleMapsExternalUrl && (
                      <a
                        href={googleMapsExternalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-sky-300 hover:text-sky-200 transition-colors"
                      >
                        Open position in Google Maps
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    )}
                    <p className="text-[11px] text-slate-400 leading-snug">
                      Driver awareness prototype. Keep eyes on the road; location tracking runs
                      only while active.
                    </p>
                  </div>
                </aside>
              </div>
            </>
          ) : carSourceTab === '3d' ? (
            <RoadGuard3DModel voiceLang={voiceLang} />
          ) : carSourceTab === 'cam' ? (
            <DashCamAnalyzer reading={gps.reading} voiceLang={voiceLang} />
          ) : (
            <div>
              <RiskAnalyticsPanel sessionOverspeedCount={sessionOverspeedCount} />
              {savedAlertLogCard}
            </div>
          )}
        </main>
      ) : (
        /* MOBILE PHONE (PORTRAIT GPS & SATELLITE COMPANION) */
        <main className="flex-1 w-full max-w-lg mx-auto px-4 pt-3 pb-24 flex flex-col gap-3">
          {mobileTab === 'map' && (
            <>
              {isOverspeeding && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-500 bg-red-950/90 px-3.5 py-2.5 text-xs font-semibold text-red-100 flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-red-300 shrink-0" aria-hidden="true" />
                  <span>
                    Over {speedLimitKmh} km/h limit ({gps.reading?.speedKmh} km/h) — Slow down
                  </span>
                </div>
              )}

              {/* Big Real Google Maps Satellite Canvas */}
              <div className="h-[340px] w-full">
                {mapNode}
              </div>

              {/* Compact Real GPS Telemetry Strip */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-white/10 bg-[#0E1525] p-3">
                  <p className="text-[11px] text-slate-400">Speed</p>
                  <p className="font-display text-3xl font-bold text-white tabular-nums leading-tight">
                    {gps.reading ? gps.reading.speedKmh : '—'}
                    <span className="text-xs font-sans font-normal text-slate-400 ml-1">km/h</span>
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0E1525] p-3">
                  <p className="text-[11px] text-slate-400">Accuracy</p>
                  <p className="font-display text-2xl font-bold text-white tabular-nums leading-tight pt-1">
                    {accuracyDisplay}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0E1525] p-3">
                  <p className="text-[11px] text-slate-400">Trip</p>
                  <p className="font-display text-2xl font-bold text-white tabular-nums leading-tight pt-1">
                    {gps.totalDistanceKm.toFixed(1)}
                    <span className="text-xs font-sans font-normal text-slate-400 ml-1">km</span>
                  </p>
                </div>
              </div>

              {/* Live Coordinates Line */}
              <div className="rounded-xl border border-white/10 bg-[#0E1525] px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400">
                    {signal.label} · {headingToCompass(gps.reading?.heading ?? null)}
                  </p>
                  <p className="font-mono text-xs text-sky-300 tabular-nums truncate">
                    {gps.reading
                      ? `${gps.reading.lat.toFixed(6)}, ${gps.reading.lng.toFixed(6)}`
                      : 'Tap Start GPS to connect satellite location'}
                  </p>
                </div>
                {gps.reading && (
                  <button
                    type="button"
                    onClick={handleCopyCoords}
                    aria-label="Copy GPS coordinates"
                    className="p-2 rounded-lg border border-white/15 bg-white/5 text-slate-200 min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
                  >
                    {copiedCoords ? (
                      <Check className="w-4 h-4 text-emerald-300" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                )}
              </div>

              {(gps.errorMessage || isRoughNetworkFix) && (
                <div className="text-xs text-amber-200 bg-amber-950/60 border border-amber-400/30 rounded-lg px-3 py-2.5 flex flex-col gap-2">
                  <span>
                    {gps.errorMessage ??
                      `Approximate network location (${accuracyDisplay}) — ISPs often route to a major city like Chennai. Use the Route tab to search your town and tap "Use as My Location", or open in a full tab with GPS outdoors.`}
                  </span>
                  {gps.isEmbedded && typeof window !== 'undefined' && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-amber-400 text-[#070B14] font-semibold"
                    >
                      Open in Full Tab for Real GPS
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              )}

              {/* Primary One-Thumb Action Row */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={gps.isTracking ? gps.stopTracking : gps.startTracking}
                  className={`inline-flex items-center justify-center gap-1.5 py-3.5 text-xs sm:text-sm font-semibold rounded-xl min-h-[52px] ${
                    gps.isTracking
                      ? 'bg-red-500/20 text-red-200 border border-red-400/50'
                      : 'bg-amber-400 text-[#070B14]'
                  }`}
                >
                  {gps.isTracking ? (
                    <>
                      <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                      Stop
                    </>
                  ) : (
                    <>
                      <Navigation className="w-4 h-4" aria-hidden="true" />
                      Start GPS
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleTestVoice}
                  className="inline-flex items-center justify-center gap-1.5 py-3.5 text-xs sm:text-sm font-medium text-white bg-[#0E1525] border border-white/15 rounded-xl min-h-[52px]"
                >
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                  {voiceLang === 'ta' ? 'குரல்' : 'Voice'}
                </button>
                <button
                  type="button"
                  onClick={() => setSosOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 py-3.5 text-xs sm:text-sm font-bold text-white bg-red-600 hover:bg-red-500 rounded-xl min-h-[52px]"
                >
                  <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                  SOS
                </button>
              </div>
            </>
          )}

          {mobileTab === 'route' && (
            <div className="flex flex-col gap-3">
              {MAPS_API_KEY ? (
                <DestinationSearch
                  biasLat={gps.reading?.lat}
                  biasLng={gps.reading?.lng}
                  activeDestination={destination}
                  onSelect={(dest) => {
                    setDestination(dest);
                    setFollowGps(false);
                    setMobileTab('map');
                  }}
                  onClear={() => {
                    setDestination(null);
                    setRouteSummary(null);
                    setRouteError(null);
                  }}
                />
              ) : (
                <p className="text-sm text-amber-300">Google Maps API key required for routing.</p>
              )}

              {routeSummary && (
                <div className="rounded-xl border border-sky-400/35 bg-[#0E1525] p-4">
                  <p className="text-xs text-sky-300 mb-1">Active Route</p>
                  <p className="text-base font-semibold text-white mb-2">
                    {routeSummary.destinationLabel}
                  </p>
                  <p className="text-sm text-slate-200 tabular-nums">
                    {(routeSummary.distanceMeters / 1000).toFixed(1)} km ·{' '}
                    <span className="text-amber-300 font-semibold">
                      {formatDuration(routeSummary.durationMillis)}
                    </span>
                  </p>
                </div>
              )}

              <div className="rounded-2xl border border-white/10 bg-[#0E1525] p-4 flex flex-col gap-3">
                <div>
                  <p className="text-[11px] font-medium text-slate-400 mb-1.5">
                    Vehicle Type (Normal &amp; Electric)
                  </p>
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        ['car', 'Car'],
                        ['ev_car', 'EV Car'],
                        ['ev_scooter', 'E-Scooter'],
                        ['ev_bus', 'EV Bus'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => selectVehicleType(id)}
                        className={`px-1.5 py-2 text-[11px] font-medium rounded-lg border transition-colors min-h-[36px] whitespace-nowrap ${
                          vehicleType === id
                            ? 'bg-emerald-400 text-[#070B14] border-emerald-300 font-semibold'
                            : 'bg-[#070B14]/70 text-slate-300 border-white/10'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">Speed Limit Alert</span>
                  <span className="font-mono text-sm text-amber-300 tabular-nums">
                    {speedLimitKmh} km/h
                  </span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={120}
                  step={5}
                  value={speedLimitKmh}
                  onChange={(e) => setSpeedLimitKmh(Number(e.target.value))}
                  aria-label="Speed limit alert threshold"
                  className="w-full accent-amber-400"
                />
                <p className="text-xs text-slate-400 leading-relaxed">
                  While GPS tracking is active, ROADGUARD 360 speaks a warning if your road speed
                  exceeds this threshold.
                </p>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={gps.clearTrail}
                    className="px-3.5 py-2.5 text-xs font-medium rounded-lg border border-white/15 bg-white/5 text-slate-200 min-h-[42px]"
                  >
                    Reset Trip Distance
                  </button>
                  {googleMapsExternalUrl && (
                    <a
                      href={googleMapsExternalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-sky-300"
                    >
                      Open Google Maps
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}

          {mobileTab === '3d' && <RoadGuard3DModel compact voiceLang={voiceLang} />}

          {mobileTab === 'analytics' && (
            <div>
              <RiskAnalyticsPanel compact sessionOverspeedCount={sessionOverspeedCount} />
              {savedAlertLogCard}
            </div>
          )}

          {mobileTab === 'route' && (
            <div className="mt-1">
              <DashCamAnalyzer compact reading={gps.reading} voiceLang={voiceLang} />
            </div>
          )}

          {/* Fixed Bottom Thumb Navigation Bar */}
          <nav
            className="fixed bottom-0 left-0 right-0 z-40 bg-[#070B14]/95 backdrop-blur-md border-t border-white/10 pb-safe"
            aria-label="Mobile navigation"
          >
            <div className="max-w-lg mx-auto grid grid-cols-4 h-16">
              {[
                { id: 'map', label: 'Map', Icon: MapIcon },
                { id: 'route', label: 'Route', Icon: Route },
                { id: '3d', label: '3D Model', Icon: Box },
                { id: 'analytics', label: 'Charts', Icon: BarChart3 },
              ].map(({ id, label, Icon }) => {
                const active = mobileTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMobileTab(id as MobileTab)}
                    className={`flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors ${
                      active ? 'text-amber-400' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                    <span className="text-[10px] font-medium">{label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </main>
      )}

      <SosDrawer
        open={sosOpen}
        onClose={() => setSosOpen(false)}
        reading={gps.reading}
        vehicleLabel={VEHICLE_LABELS[vehicleType]}
        voiceLang={voiceLang}
        contact={emergencyContact}
        onSaveContact={handleSaveEmergencyContact}
      />
    </div>
  );

  if (!MAPS_API_KEY) {
    return content;
  }

  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      libraries={['marker', 'places', 'routes', 'streetView']}
      language="en"
    >
      {content}
    </APIProvider>
  );
}
