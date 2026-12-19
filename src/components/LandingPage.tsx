import { useState } from 'react';
import {
  ArrowRight,
  CarFront,
  ChevronRight,
  FileText,
  Menu,
  Play,
  Smartphone,
  Volume2,
  X,
} from 'lucide-react';
import {
  GALLERY_ITEMS,
  IMPACT_COLUMNS,
  MEDIA_ASSETS,
  PIPELINE_STAGES,
  PITCH_PDF_URL,
  PROBLEM_POINTS,
  SOLUTION_STEPS,
} from '../data/content';
import { speakWarning } from '../lib/voiceAlert';
import { SafeImage } from './SafeImage';
import { RiskAnalyticsPanel } from './RiskAnalyticsPanel';
import { RoadGuard3DModel } from './RoadGuard3DModel';

export type PrototypeDeviceMode = 'car' | 'mobile';

interface LandingPageProps {
  onLaunchPrototype: (mode: PrototypeDeviceMode) => void;
}

export function LandingPage({ onLaunchPrototype }: LandingPageProps) {
  const [selectedStageId, setSelectedStageId] = useState(PIPELINE_STAGES[4].id);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [voicePlayed, setVoicePlayed] = useState(false);

  const selectedStage =
    PIPELINE_STAGES.find((stage) => stage.id === selectedStageId) ?? PIPELINE_STAGES[0];

  const handlePlaySampleAlert = () => {
    speakWarning(
      'Warning! Potential vehicle conflict ahead. Reduce speed immediately and maintain a safe distance.',
      'critical',
      { force: true, chime: true }
    );
    setVoicePlayed(true);
    window.setTimeout(() => setVoicePlayed(false), 3200);
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-[#F1F5F9]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#070B14]/90 backdrop-blur-md border-b border-white/10 pt-safe">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-2xl font-bold tracking-wide text-white whitespace-nowrap shrink-0"
          >
            ROADGUARD 360
          </a>

          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
            aria-label="Primary navigation"
          >
            <a
              href="#problem"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Problem
            </a>
            <a
              href="#devices"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Mobile &amp; Car
            </a>
            <a
              href="#model-3d"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              3D Model
            </a>
            <a
              href="#analytics"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Analytics
            </a>
            <a
              href="#impact"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Impact
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onLaunchPrototype('car')}
              className="px-4 py-2 text-sm font-semibold text-[#070B14] bg-amber-400 rounded-lg hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              Launch Prototype
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden w-11 h-11 flex items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 transition-colors"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/10 bg-[#0B1220] px-5 py-4 flex flex-col gap-1">
            {[
              { href: '#problem', label: 'Problem' },
              { href: '#devices', label: 'Mobile & Car' },
              { href: '#model-3d', label: '3D Model' },
              { href: '#analytics', label: 'Analytics' },
              { href: '#gallery', label: 'Gallery' },
              { href: '#impact', label: 'Impact' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="py-3 text-base font-medium text-slate-200 hover:text-amber-300 border-b border-white/5 last:border-b-0"
              >
                {item.label}
              </a>
            ))}
          </div>
        )}
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="relative min-h-[78vh] lg:min-h-[82vh] flex items-end overflow-hidden border-b border-white/10">
          <div className="absolute inset-0">
            <SafeImage
              src={MEDIA_ASSETS.heroIntersection}
              alt="Aerial twilight view of a busy city intersection monitored by smart road safety cameras"
              fallbackTitle="ROADGUARD 360 Smart Intersection"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#070B14]/95 via-[#070B14]/75 to-[#070B14]/35" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#070B14] via-[#070B14]/30 to-transparent" />
          </div>

          <div className="relative z-10 w-full max-w-7xl mx-auto px-5 sm:px-8 pt-20 pb-14 lg:pb-16">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-amber-300 tracking-wide mb-4">
                Team LIFELINK · Road Safety Hackathon 2027 · IIT Madras
              </p>
              <h1
                className="font-display font-bold text-white leading-[0.98] tracking-tight mb-5"
                style={{ fontSize: 'clamp(3rem, 6vw, 5.25rem)' }}
              >
                Predict. Warn. Prevent.
              </h1>
              <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-xl mb-8">
                Live GPS tracking, Google Maps satellite imagery with real-time traffic, route
                guidance, and spoken speed-limit alerts built for mobile phones and in-car displays.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onLaunchPrototype('car')}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 text-sm sm:text-base font-semibold text-[#070B14] bg-amber-400 rounded-lg hover:bg-amber-300 transition-colors min-h-[48px] whitespace-nowrap shrink-0"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  Open Live GPS Map
                </button>
                <button
                  type="button"
                  onClick={handlePlaySampleAlert}
                  className="inline-flex items-center gap-2 px-5 py-3.5 text-sm sm:text-base font-medium text-white border border-white/25 bg-white/5 hover:bg-white/10 rounded-lg transition-colors min-h-[48px] whitespace-nowrap shrink-0"
                >
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                  {voicePlayed ? 'Playing Voice Warning' : 'Hear Voice Alert'}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Full-width 4-Column Unboxed Spec Strip */}
        <section className="border-b border-white/10 bg-[#0A101D]">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 py-8 grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <p className="text-xs text-slate-400 mb-1">Detection Engine</p>
              <p className="text-base font-semibold text-white">YOLO + OpenCV</p>
              <p className="text-sm text-slate-400 mt-1">Vehicles &amp; pedestrians per frame</p>
            </div>
            <div>
              <p className="text-xs text-slate-400 mb-1">Trajectory Tracking</p>
              <p className="text-base font-semibold text-white">ByteTrack</p>
              <p className="text-sm text-slate-400 mt-1">Continuous speed and path vectors</p>
            </div>
            <div>
              <p className="text-xs text-slate-400 mb-1">Conflict Scoring</p>
              <p className="text-base font-semibold text-white tabular-nums">TTC &amp; PET Model</p>
              <p className="text-sm text-slate-400 mt-1">Predicts danger before collision</p>
            </div>
            <div>
              <p className="text-xs text-slate-400 mb-1">Driver Warning</p>
              <p className="text-base font-semibold text-white">Live Voice Alerts</p>
              <p className="text-sm text-slate-400 mt-1">Phone, car cabin &amp; roadside PA</p>
            </div>
          </div>
        </section>

        {/* Problem Statement Split */}
        <section id="problem" className="max-w-7xl mx-auto px-5 sm:px-8 py-20 lg:py-24">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-sky-400 mb-3">Problem Statement</p>
              <h2 className="font-display text-4xl sm:text-5xl font-bold text-white tracking-tight leading-[1.02] mb-5">
                Accidents happen before anyone can react
              </h2>
              <p className="text-base text-slate-300 leading-relaxed mb-8">
                Traditional road safety infrastructure documents crashes after impact. Drivers need
                vehicle-specific warnings seconds earlier while there is still time to brake or yield.
              </p>

              <div className="divide-y divide-white/10 border-t border-b border-white/10">
                {PROBLEM_POINTS.map((point) => (
                  <div key={point.index} className="py-4 flex items-start gap-4">
                    <span className="font-mono text-xs text-amber-400 tabular-nums pt-1 shrink-0">
                      {point.index}
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-white">{point.title}</h3>
                      <p className="text-sm text-slate-400 mt-0.5 leading-relaxed">{point.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="relative w-full min-h-[340px] lg:min-h-full rounded-2xl overflow-hidden border border-white/10 bg-[#0E1525]">
                <SafeImage
                  src={MEDIA_ASSETS.rainHazard}
                  alt="Rainy city intersection at dusk showing reflections on wet asphalt and approaching bus and sedans"
                  fallbackTitle="Rainy Intersection Hazard"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#070B14]/90 via-[#070B14]/25 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-8">
                  <p className="text-xs text-amber-300 mb-1.5">Our Core Challenge</p>
                  <p className="text-lg sm:text-xl font-semibold text-white leading-snug max-w-md">
                    How can we identify conflicting vehicles and warn drivers before a potential collision?
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Dual-Device Preview: Car Display & Mobile Phone */}
        <section id="devices" className="border-t border-b border-white/10 bg-[#0A101D] py-20 lg:py-24">
          <div className="max-w-7xl mx-auto px-5 sm:px-8">
            <div className="max-w-2xl mb-12">
              <p className="text-sm font-medium text-amber-400 mb-3">Built for Every Screen</p>
              <h2 className="font-display text-4xl sm:text-5xl font-bold text-white tracking-tight leading-[1.02] mb-4">
                Runs on your phone and in your car
              </h2>
              <p className="text-base text-slate-300 leading-relaxed">
                Open the exact same web application on a mounted smartphone in portrait mode or on a
                widescreen car infotainment browser in landscape cockpit mode.
              </p>
            </div>

            <div className="grid lg:grid-cols-12 gap-8 items-stretch">
              {/* Car Display Card */}
              <div className="lg:col-span-7 flex flex-col rounded-2xl overflow-hidden border border-white/10 bg-[#0E1525]">
                <div className="aspect-[16/9] w-full overflow-hidden bg-[#070B14]">
                  <SafeImage
                    src={MEDIA_ASSETS.carCockpit}
                    alt="Modern car dashboard displaying a clean widescreen road safety radar screen at dusk"
                    fallbackTitle="In-Car Cockpit Display"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6 sm:p-8 flex flex-col flex-1">
                  <div className="flex items-center gap-2 text-xs text-slate-400 mb-2">
                    <span>Landscape head-unit mode</span>
                    <span aria-hidden="true">·</span>
                    <span>High-contrast cockpit</span>
                  </div>
                  <h3 className="text-2xl font-semibold text-white mb-2">Car Infotainment Display</h3>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-6 flex-1">
                    Glanceable Time-to-Collision readout, live overhead conflict map, license plate
                    identification, and instant voice alert mute designed for widescreen vehicle
                    consoles.
                  </p>
                  <div>
                    <button
                      type="button"
                      onClick={() => onLaunchPrototype('car')}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#070B14] bg-amber-400 rounded-lg hover:bg-amber-300 transition-colors min-h-[44px] whitespace-nowrap shrink-0"
                    >
                      <CarFront className="w-4 h-4" aria-hidden="true" />
                      Open Car Display Mode
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Mobile Phone Card */}
              <div className="lg:col-span-5 flex flex-col rounded-2xl overflow-hidden border border-white/10 bg-[#0E1525]">
                <div className="aspect-[16/9] lg:aspect-auto lg:h-[260px] w-full overflow-hidden bg-[#070B14]">
                  <SafeImage
                    src={MEDIA_ASSETS.mobileMount}
                    alt="Smartphone mounted cleanly on a car dashboard showing a twilight driving safety interface"
                    fallbackTitle="Mobile Companion Mode"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
                <div className="p-6 sm:p-8 flex flex-col flex-1">
                  <div className="flex items-center gap-2 text-xs text-slate-400 mb-2">
                    <span>Portrait thumb mode</span>
                    <span aria-hidden="true">·</span>
                    <span>GPS &amp; camera ready</span>
                  </div>
                  <h3 className="text-2xl font-semibold text-white mb-2">Mobile Phone Companion</h3>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-6 flex-1">
                    One-thumb bottom navigation, bold directional warning banner, optional live GPS
                    speedometer, rear camera HUD preview, and hands-free spoken warnings.
                  </p>
                  <div>
                    <button
                      type="button"
                      onClick={() => onLaunchPrototype('mobile')}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white border border-white/25 bg-white/5 hover:bg-white/10 rounded-lg transition-colors min-h-[44px] whitespace-nowrap shrink-0"
                    >
                      <Smartphone className="w-4 h-4" aria-hidden="true" />
                      Open Mobile Mode
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Universal Vehicle Compatibility Row */}
            <div className="mt-12 pt-8 border-t border-white/10 grid grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <p className="text-xs text-amber-400 mb-1">Petrol &amp; Diesel Cars</p>
                <p className="text-base font-semibold text-white">All Standard Cars</p>
                <p className="text-sm text-slate-400 mt-1">
                  Works on any car dashboard or mounted phone without built-in ADAS.
                </p>
              </div>
              <div>
                <p className="text-xs text-emerald-400 mb-1">Electric Cars (EVs)</p>
                <p className="text-base font-semibold text-white">All Electric Sedans &amp; SUVs</p>
                <p className="text-sm text-slate-400 mt-1">
                  Adds silent-EV pedestrian alertness alongside live GPS and voice warnings.
                </p>
              </div>
              <div>
                <p className="text-xs text-sky-400 mb-1">Two-Wheelers</p>
                <p className="text-base font-semibold text-white">E-Scooters &amp; Bikes</p>
                <p className="text-sm text-slate-400 mt-1">
                  Portrait one-thumb mode with Bluetooth/headset voice speed alerts.
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400 mb-1">Public &amp; Fleet</p>
                <p className="text-base font-semibold text-white">EV &amp; City Buses</p>
                <p className="text-sm text-slate-400 mt-1">
                  Supports lower speed limits and wide-turn blind-spot awareness.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Solution & Interactive 7-Stage Pipeline */}
        <section id="architecture" className="max-w-7xl mx-auto px-5 sm:px-8 py-20 lg:py-24">
          <div className="grid lg:grid-cols-12 gap-12 mb-16">
            <div className="lg:col-span-5">
              <p className="text-sm font-medium text-sky-400 mb-3">Intelligent Accident Prevention</p>
              <h2 className="font-display text-4xl sm:text-5xl font-bold text-white tracking-tight leading-[1.02] mb-4">
                One pipeline from camera frame to spoken warning
              </h2>
              <p className="text-base text-slate-300 leading-relaxed">
                No human in the loop. Every approaching vehicle is detected, tracked, read via OCR,
                scored for conflict risk, and announced before paths collide.
              </p>
            </div>
            <div className="lg:col-span-7 divide-y divide-white/10 border-t border-b border-white/10">
              {SOLUTION_STEPS.map((step) => (
                <div
                  key={step.number}
                  className="py-4 grid sm:grid-cols-12 gap-2 sm:gap-4 items-baseline"
                >
                  <span className="font-mono text-xs text-amber-400 tabular-nums sm:col-span-1">
                    {step.number}
                  </span>
                  <h3 className="text-base font-semibold text-white sm:col-span-4">{step.title}</h3>
                  <p className="text-sm text-slate-300 sm:col-span-5">{step.summary}</p>
                  <span className="text-xs text-slate-400 sm:col-span-2 sm:text-right">
                    {step.engine}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Interactive 7-Stage Architecture Selector */}
          <div className="rounded-2xl border border-white/10 bg-[#0E1525] p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div>
                <p className="text-xs text-slate-400 mb-1">System Workflow</p>
                <h3 className="text-xl sm:text-2xl font-semibold text-white">
                  Inspect each stage of ROADGUARD 360
                </h3>
              </div>
              <button
                type="button"
                onClick={handlePlaySampleAlert}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-amber-300 hover:text-amber-200 border border-amber-400/30 rounded-lg transition-colors min-h-[40px] whitespace-nowrap shrink-0"
              >
                <Volume2 className="w-4 h-4" aria-hidden="true" />
                Play Example Alert
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mb-8">
              {PIPELINE_STAGES.map((stage) => {
                const isActive = stage.id === selectedStageId;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => setSelectedStageId(stage.id)}
                    className={`p-3 rounded-lg text-left transition-colors min-h-[68px] border ${
                      isActive
                        ? 'bg-amber-400 text-[#070B14] border-amber-400 font-semibold'
                        : 'bg-[#070B14]/70 text-slate-200 border-white/10 hover:border-white/25'
                    }`}
                  >
                    <span
                      className={`block font-mono text-xs tabular-nums mb-1 ${
                        isActive ? 'text-[#070B14]/75' : 'text-sky-400'
                      }`}
                    >
                      {stage.step}
                    </span>
                    <span className="block text-xs sm:text-sm leading-tight">{stage.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid md:grid-cols-12 gap-6 pt-6 border-t border-white/10 items-start">
              <div className="md:col-span-5">
                <p className="font-mono text-xs text-amber-400 tabular-nums mb-1">
                  Stage {selectedStage.step}
                </p>
                <h4 className="text-2xl font-semibold text-white mb-2">{selectedStage.label}</h4>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  {selectedStage.role}
                </p>
              </div>
              <div className="md:col-span-3">
                <p className="text-xs text-slate-400 mb-1">Primary Technology</p>
                <p className="text-base font-medium text-white">{selectedStage.tech}</p>
              </div>
              <div className="md:col-span-4">
                <p className="text-xs text-slate-400 mb-1">Sample Stage Output</p>
                <p className="font-mono text-sm text-sky-300 leading-relaxed">
                  {selectedStage.sampleOutput}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive 3D Explaining Model */}
        <section id="model-3d" className="max-w-7xl mx-auto px-5 sm:px-8 pb-20 lg:pb-24">
          <div className="max-w-2xl mb-8">
            <p className="text-sm font-medium text-sky-400 mb-3">Interactive 3D Explainer</p>
            <h2 className="font-display text-4xl sm:text-5xl font-bold text-white tracking-tight leading-[1.02] mb-3">
              Explore ROADGUARD 360 in 3D
            </h2>
            <p className="text-base text-slate-300 leading-relaxed">
              Rotate the intersection model and step through each stage from the overhead optical
              camera and detection cone to path tracking, risk scoring, and spoken alerts.
            </p>
          </div>
          <RoadGuard3DModel />
        </section>

        {/* Predictive Collision Risk Analytics Dashboard */}
        <section id="analytics" className="max-w-7xl mx-auto px-5 sm:px-8 pb-20 lg:pb-24">
          <div className="max-w-2xl mb-8">
            <p className="text-sm font-medium text-amber-400 mb-3">Conflict Frequency Trends</p>
            <h2 className="font-display text-4xl sm:text-5xl font-bold text-white tracking-tight leading-[1.02] mb-3">
              Collision risk analytics over time
            </h2>
            <p className="text-base text-slate-300 leading-relaxed">
              Filter predicted critical and caution conflicts by timeframe and scenario to spot
              peak-hour risk spikes and average Time-to-Collision margins.
            </p>
          </div>
          <RiskAnalyticsPanel />
        </section>

        {/* Road Safety Photography Gallery */}
        <section id="gallery" className="border-t border-white/10 bg-[#0A101D] py-20 lg:py-24">
          <div className="max-w-7xl mx-auto px-5 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-12">
              <div className="max-w-xl">
                <p className="text-sm font-medium text-amber-400 mb-3">Road Safety in Focus</p>
                <h2 className="font-display text-4xl sm:text-5xl font-bold text-white tracking-tight leading-[1.02]">
                  Real environments where early alerts save lives
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onLaunchPrototype('car')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-200 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0"
              >
                Open live map &amp; Street View
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid md:grid-cols-3 gap-6 items-stretch">
              {GALLERY_ITEMS.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col rounded-2xl overflow-hidden border border-white/10 bg-[#0E1525]"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#070B14]">
                    <SafeImage
                      src={item.image}
                      alt={item.title}
                      fallbackTitle={item.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-6 flex flex-col flex-1">
                    <p className="text-xs text-slate-400 mb-1.5">{item.category}</p>
                    <h3 className="text-lg font-semibold text-white mb-2">{item.title}</h3>
                    <p className="text-sm text-slate-300 leading-relaxed">{item.caption}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Innovation, Impact, Future Scope */}
        <section id="impact" className="max-w-7xl mx-auto px-5 sm:px-8 py-20 lg:py-24">
          <div className="max-w-2xl mb-12">
            <p className="text-sm font-medium text-sky-400 mb-3">Why It Matters</p>
            <h2 className="font-display text-4xl sm:text-5xl font-bold text-white tracking-tight leading-[1.02]">
              From accident detection to accident prevention
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-10 border-t border-white/10 pt-10">
            {IMPACT_COLUMNS.map((column) => (
              <div key={column.heading}>
                <h3 className="text-lg font-semibold text-white mb-4">{column.heading}</h3>
                <ul className="space-y-3 text-sm sm:text-base text-slate-300 leading-relaxed">
                  {column.items.map((item) => (
                    <li key={item} className="pb-3 border-b border-white/5 last:border-b-0">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Final CTA Banner */}
          <div className="mt-16 rounded-2xl border border-white/10 bg-[#0E1525] p-8 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div>
              <h3 className="font-display text-3xl sm:text-4xl font-bold text-white mb-2">
                Experience the working prototype
              </h3>
              <p className="text-sm sm:text-base text-slate-300 max-w-xl">
                Switch between Car Display and Mobile Companion modes, track live GPS across all
                of India, explore any road in Street View, and inspect the interactive 3D safety model.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onLaunchPrototype('car')}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-[#070B14] bg-amber-400 rounded-lg hover:bg-amber-300 transition-colors min-h-[48px] whitespace-nowrap shrink-0"
              >
                Launch Live Prototype
              </button>
              <a
                href={PITCH_PDF_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-medium text-slate-200 border border-white/20 hover:bg-white/5 rounded-lg transition-colors min-h-[48px] whitespace-nowrap shrink-0"
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                View Original Deck
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/10 bg-[#070B14] py-10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <p className="font-display text-xl font-bold text-white">ROADGUARD 360</p>
            <p className="text-sm text-slate-400">
              Team LIFELINK · Road Safety Hackathon 2027 · IIT Madras
            </p>
          </div>
          <div className="flex items-center gap-6 text-sm text-slate-400">
            <a href="#problem" className="hover:text-white transition-colors">
              Problem
            </a>
            <a href="#architecture" className="hover:text-white transition-colors">
              Architecture
            </a>
            <a href={PITCH_PDF_URL} target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">
              PDF Pitch
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
