import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Camera,
  Eye,
  ShieldCheck,
  Square,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { speakWarning, stopSpeaking, type VoiceLanguage } from '../lib/voiceAlert';
import type { GpsReading } from '../types/maps';

export type DashCamRoadMode = 'city' | 'highway' | 'narrow' | 'mountain';

interface ZoneMetrics {
  left: number;
  center: number;
  right: number;
  brightness: number;
  riskLevel: 'safe' | 'caution' | 'critical';
  headline: string;
}

const DEFAULT_METRICS: ZoneMetrics = {
  left: 0,
  center: 0,
  right: 0,
  brightness: 0,
  riskLevel: 'safe',
  headline: 'Camera standby — start feed to analyze road zones',
};

const ROAD_MODE_CONFIG: Record<
  DashCamRoadMode,
  { label: string; cautionAt: number; criticalAt: number; tip: string }
> = {
  city: {
    label: 'City',
    cautionAt: 18,
    criticalAt: 36,
    tip: 'Watches crossing pedestrians, scooters & sudden stops',
  },
  highway: {
    label: 'Highway',
    cautionAt: 15,
    criticalAt: 30,
    tip: 'Faster center-lane closing sensitivity for cut-ins & stalls',
  },
  narrow: {
    label: 'Narrow Street',
    cautionAt: 12,
    criticalAt: 26,
    tip: 'High side-margin sensitivity for parked doors & blind turns',
  },
  mountain: {
    label: 'Mountain',
    cautionAt: 14,
    criticalAt: 28,
    tip: 'Prioritizes low-visibility fog/night & oncoming curve motion',
  },
};

interface DashCamAnalyzerProps {
  reading: GpsReading | null;
  voiceLang: VoiceLanguage;
  compact?: boolean;
}

const ANALYZE_W = 160;
const ANALYZE_H = 90;

export function DashCamAnalyzer({ reading, voiceLang, compact = false }: DashCamAnalyzerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const workCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevFrameRef = useRef<Uint8ClampedArray | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const rafRef = useRef<number>(0);
  const lastAnalyzeRef = useRef<number>(0);
  const lastSpokenRef = useRef<number>(0);

  const [sourceMode, setSourceMode] = useState<'none' | 'camera' | 'video'>('none');
  const [roadMode, setRoadMode] = useState<DashCamRoadMode>('city');
  const [voiceAlerts, setVoiceAlerts] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<ZoneMetrics>(DEFAULT_METRICS);
  const [alertCount, setAlertCount] = useState(0);

  const roadModeRef = useRef<DashCamRoadMode>(roadMode);
  const voiceAlertsRef = useRef(voiceAlerts);
  const voiceLangRef = useRef<VoiceLanguage>(voiceLang);

  useEffect(() => {
    roadModeRef.current = roadMode;
  }, [roadMode]);
  useEffect(() => {
    voiceAlertsRef.current = voiceAlerts;
  }, [voiceAlerts]);
  useEffect(() => {
    voiceLangRef.current = voiceLang;
  }, [voiceLang]);

  const stopFeed = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
      videoRef.current.removeAttribute('src');
      videoRef.current.load();
    }
    prevFrameRef.current = null;
    setSourceMode('none');
    setMetrics(DEFAULT_METRICS);
  }, []);

  const runAnalysisLoop = useCallback(() => {
    const tick = (now: number) => {
      rafRef.current = requestAnimationFrame(tick);
      if (now - lastAnalyzeRef.current < 100) return;
      lastAnalyzeRef.current = now;

      const video = videoRef.current;
      const canvas = workCanvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, ANALYZE_W, ANALYZE_H);
      const frame = ctx.getImageData(0, 0, ANALYZE_W, ANALYZE_H).data;

      let totalLuma = 0;
      const pixels = ANALYZE_W * ANALYZE_H;
      for (let i = 0; i < frame.length; i += 4) {
        totalLuma += frame[i] * 0.299 + frame[i + 1] * 0.587 + frame[i + 2] * 0.114;
      }
      const brightness = Math.round((totalLuma / pixels / 255) * 100);

      let leftPct = 0;
      let centerPct = 0;
      let rightPct = 0;

      const prev = prevFrameRef.current;
      if (prev && prev.length === frame.length) {
        let lSum = 0;
        let cSum = 0;
        let rSum = 0;
        let lCnt = 0;
        let cCnt = 0;
        let rCnt = 0;

        // Focus lower 68% of frame (actual road plane ahead, skip bright sky)
        const yStart = Math.floor(ANALYZE_H * 0.32);
        const leftEnd = Math.floor(ANALYZE_W * 0.33);
        const centerEnd = Math.floor(ANALYZE_W * 0.67);

        for (let y = yStart; y < ANALYZE_H; y += 1) {
          for (let x = 0; x < ANALYZE_W; x += 1) {
            const idx = (y * ANALYZE_W + x) * 4;
            const diff =
              Math.abs(frame[idx] - prev[idx]) +
              Math.abs(frame[idx + 1] - prev[idx + 1]) +
              Math.abs(frame[idx + 2] - prev[idx + 2]);
            const active = diff > 68 ? 1 : 0;
            if (x < leftEnd) {
              lSum += active;
              lCnt += 1;
            } else if (x < centerEnd) {
              cSum += active;
              cCnt += 1;
            } else {
              rSum += active;
              rCnt += 1;
            }
          }
        }
        leftPct = Math.min(100, Math.round((lSum / Math.max(1, lCnt)) * 100));
        centerPct = Math.min(100, Math.round((cSum / Math.max(1, cCnt)) * 100));
        rightPct = Math.min(100, Math.round((rSum / Math.max(1, rCnt)) * 100));
      }

      prevFrameRef.current = new Uint8ClampedArray(frame);

      const cfg = ROAD_MODE_CONFIG[roadModeRef.current];
      const sidePeak = Math.max(leftPct, rightPct);
      const isDarkOrFog = brightness < 24;

      let riskLevel: ZoneMetrics['riskLevel'] = 'safe';
      let headline = isDarkOrFog
        ? 'Low visibility detected — reduce speed & turn on fog lights'
        : 'Road zones clear — monitoring live camera feed';

      if (centerPct >= cfg.criticalAt) {
        riskLevel = 'critical';
        headline = 'Strong motion directly ahead — check braking distance';
      } else if (
        centerPct >= cfg.cautionAt ||
        (roadModeRef.current === 'narrow' && sidePeak >= cfg.criticalAt)
      ) {
        riskLevel = 'caution';
        headline =
          centerPct >= cfg.cautionAt
            ? 'Object movement entering center path ahead'
            : 'Close movement along narrow street side margin';
      } else if (sidePeak >= cfg.cautionAt) {
        riskLevel = 'caution';
        headline =
          leftPct >= rightPct
            ? 'Side activity detected on left lane margin'
            : 'Side activity detected on right lane margin';
      } else if (isDarkOrFog) {
        riskLevel = 'caution';
      }

      setMetrics({
        left: leftPct,
        center: centerPct,
        right: rightPct,
        brightness,
        riskLevel,
        headline,
      });

      if (riskLevel === 'critical' && now - lastSpokenRef.current > 6500) {
        lastSpokenRef.current = now;
        setAlertCount((c) => c + 1);
        if (voiceAlertsRef.current) {
          const phrase =
            voiceLangRef.current === 'ta'
              ? 'கேமரா எச்சரிக்கை! உங்கள் முன்னால் பாதையில் திடீர் அசைவு கண்டறியப்பட்டது. கவனமாகச் செல்லுங்கள்.'
              : 'Camera alert! Strong movement detected directly in your path ahead. Slow down carefully.';
          speakWarning(phrase, 'critical', {
            force: true,
            chime: true,
            lang: voiceLangRef.current,
          });
        }
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const startLiveCamera = async () => {
    stopFeed();
    setErrorMsg(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg('Live camera access is unavailable in this browser. Upload a dashcam video instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setSourceMode('camera');
      runAnalysisLoop();
    } catch {
      setErrorMsg('Camera permission denied or no camera found. You can still upload a dashcam clip below.');
    }
  };

  const handleVideoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopFeed();
    setErrorMsg(null);
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    if (videoRef.current) {
      videoRef.current.src = url;
      videoRef.current.loop = true;
      videoRef.current.play().catch(() => {
        setErrorMsg('Unable to play that video format in this browser.');
      });
    }
    setSourceMode('video');
    runAnalysisLoop();
  };

  useEffect(() => {
    return () => {
      stopFeed();
      stopSpeaking();
    };
  }, [stopFeed]);

  const badgeStyles =
    metrics.riskLevel === 'critical'
      ? 'bg-red-950/92 border-red-500 text-red-100'
      : metrics.riskLevel === 'caution'
      ? 'bg-amber-950/92 border-amber-400 text-amber-100'
      : 'bg-emerald-950/88 border-emerald-400/60 text-emerald-100';

  const cfg = ROAD_MODE_CONFIG[roadMode];

  const zoneBorder = (pct: number, isCenter = false) => {
    const crit = isCenter ? cfg.criticalAt : cfg.criticalAt + 4;
    const caut = isCenter ? cfg.cautionAt : cfg.cautionAt + 4;
    if (pct >= crit) return 'border-red-500 bg-red-500/15';
    if (pct >= caut) return 'border-amber-400 bg-amber-400/12';
    return 'border-emerald-400/40 bg-emerald-400/5';
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0E1525] overflow-hidden flex flex-col">
      {/* Hidden offscreen analysis canvas */}
      <canvas ref={workCanvasRef} width={ANALYZE_W} height={ANALYZE_H} className="hidden" />

      <div className={`grid ${compact ? 'grid-cols-1' : 'lg:grid-cols-12'} items-stretch`}>
        {/* Live Camera / Video Feed Viewport */}
        <div
          className={`relative bg-[#070B14] flex items-center justify-center overflow-hidden ${
            compact ? 'h-[320px]' : 'h-[400px] lg:h-[520px] lg:col-span-8'
          }`}
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${sourceMode === 'none' ? 'hidden' : 'block'}`}
          />

          {sourceMode !== 'none' && (
            <>
              {/* Live Optical Analysis 3-Zone Overlay (Lower 68% Road Plane) */}
              <div className="absolute inset-x-0 bottom-0 h-[68%] grid grid-cols-3 pointer-events-none">
                <div className={`border-t border-r transition-colors flex flex-col justify-end p-2.5 ${zoneBorder(metrics.left)}`}>
                  <span className="font-mono text-[11px] font-semibold text-white bg-[#070B14]/80 px-2 py-0.5 rounded self-start tabular-nums">
                    L {metrics.left}%
                  </span>
                </div>
                <div className={`border-t border-r transition-colors flex flex-col justify-end p-2.5 ${zoneBorder(metrics.center, true)}`}>
                  <span className="font-mono text-[11px] font-semibold text-white bg-[#070B14]/80 px-2 py-0.5 rounded self-center tabular-nums">
                    CENTER {metrics.center}%
                  </span>
                </div>
                <div className={`border-t transition-colors flex flex-col justify-end p-2.5 ${zoneBorder(metrics.right)}`}>
                  <span className="font-mono text-[11px] font-semibold text-white bg-[#070B14]/80 px-2 py-0.5 rounded self-end tabular-nums">
                    R {metrics.right}%
                  </span>
                </div>
              </div>

              {/* Top-Left Risk Banner */}
              <div
                className={`absolute top-3 left-3 rounded-lg border px-3 py-1.5 text-xs font-semibold flex items-center gap-2 pointer-events-none ${badgeStyles}`}
              >
                {metrics.riskLevel === 'safe' ? (
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span className="uppercase">{metrics.riskLevel}</span>
                {reading && (
                  <>
                    <span className="text-white/50">·</span>
                    <span className="font-mono tabular-nums">{reading.speedKmh} km/h</span>
                  </>
                )}
              </div>

              {/* Top-Right Visibility Readout */}
              <div className="absolute top-3 right-3 rounded-lg border border-white/15 bg-[#070B14]/88 px-2.5 py-1.5 text-[11px] font-mono text-slate-200 flex items-center gap-1.5 tabular-nums pointer-events-none">
                <Eye className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                <span>{metrics.brightness < 24 ? 'Low Light' : `Light ${metrics.brightness}%`}</span>
              </div>
            </>
          )}

          {sourceMode === 'none' && (
            <div className="text-center p-6 max-w-md flex flex-col items-center gap-3">
              <Camera className="w-11 h-11 text-amber-400" aria-hidden="true" />
              <h3 className="text-lg font-semibold text-white">
                Live Car Camera Risk Analyzer
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Analyze a live phone/car dash camera feed or upload any recorded road video right
                inside your browser. Monitors Left, Center, and Right lane motion plus low-light
                visibility in real time.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 mt-1">
                <button
                  type="button"
                  onClick={() => void startLiveCamera()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl bg-amber-400 hover:bg-amber-300 text-[#070B14] min-h-[44px]"
                >
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  Start Car Camera
                </button>
                <label className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-white min-h-[44px] cursor-pointer">
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  Analyze Dashcam Video
                  <input
                    type="file"
                    accept="video/*"
                    onChange={handleVideoUpload}
                    className="sr-only"
                  />
                </label>
              </div>
              {errorMsg && <p className="text-xs text-amber-300 mt-1">{errorMsg}</p>}
            </div>
          )}
        </div>

        {/* Right Side Control & Live Analysis Telemetry */}
        <div
          className={`p-5 flex flex-col justify-between gap-4 border-t ${
            compact ? '' : 'lg:border-t-0 lg:border-l lg:col-span-4'
          } border-white/10`}
        >
          <div className="space-y-4">
            <div>
              <p className="font-mono text-[11px] text-amber-400 mb-1">
                On-Device Optical Analysis
              </p>
              <h3 className="text-base sm:text-lg font-semibold text-white">
                {metrics.headline}
              </h3>
            </div>

            {/* Road Environment Sensitivity Switch */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-medium text-slate-400">Road Environment</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(ROAD_MODE_CONFIG) as DashCamRoadMode[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setRoadMode(id)}
                    className={`px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors min-h-[36px] ${
                      roadMode === id
                        ? 'bg-sky-400 text-[#070B14] border-sky-300 font-semibold'
                        : 'bg-[#070B14]/70 text-slate-200 border-white/10 hover:border-white/25'
                    }`}
                  >
                    {ROAD_MODE_CONFIG[id].label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5">{cfg.tip}</p>
            </div>

            {/* Live Zone Motion Bars */}
            <div className="space-y-2.5 py-3 border-t border-b border-white/10">
              {(
                [
                  ['Left Lane', metrics.left, false],
                  ['Center Path', metrics.center, true],
                  ['Right Lane', metrics.right, false],
                ] as const
              ).map(([label, pct, isCenter]) => (
                <div key={label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">{label}</span>
                    <span className="font-mono text-white tabular-nums">{pct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#070B14] overflow-hidden border border-white/5">
                    <div
                      className={`h-full transition-all duration-150 ${
                        pct >= (isCenter ? cfg.criticalAt : cfg.criticalAt + 4)
                          ? 'bg-red-500'
                          : pct >= (isCenter ? cfg.cautionAt : cfg.cautionAt + 4)
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                      }`}
                      style={{ width: `${Math.min(100, pct * 1.6)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-white/10 bg-[#070B14]/70 p-2.5">
                <p className="text-slate-400">Visibility</p>
                <p className="font-mono text-sm font-semibold text-white tabular-nums mt-0.5">
                  {sourceMode === 'none'
                    ? '—'
                    : metrics.brightness < 24
                    ? 'Low / Night'
                    : `${metrics.brightness}%`}
                </p>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#070B14]/70 p-2.5">
                <p className="text-slate-400">Camera Alerts</p>
                <p className="font-mono text-sm font-semibold text-amber-300 tabular-nums mt-0.5">
                  {alertCount}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setVoiceAlerts((v) => !v)}
                aria-pressed={voiceAlerts}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-xl border min-h-[42px] ${
                  voiceAlerts
                    ? 'bg-amber-400/15 border-amber-400/50 text-amber-200'
                    : 'bg-white/5 border-white/15 text-slate-400'
                }`}
              >
                {voiceAlerts ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                {voiceAlerts ? 'Voice On' : 'Muted'}
              </button>

              {sourceMode !== 'none' && (
                <button
                  type="button"
                  onClick={stopFeed}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl bg-red-500/20 border border-red-400/50 text-red-200 hover:bg-red-500/30 min-h-[42px]"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Stop
                </button>
              )}
            </div>

            <p className="text-[11px] text-slate-400 leading-snug">
              All video stays private on your device. Optical motion and brightness tracking run
              locally in your browser — driver awareness prototype only.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
