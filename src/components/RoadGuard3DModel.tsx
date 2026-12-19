import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AlertTriangle,
  CloudRain,
  Leaf,
  Moon,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Snowflake,
  Sun,
  Sunrise,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { speakWarning, stopSpeaking, type VoiceLanguage } from '../lib/voiceAlert';

export type ModelStageId = 'overview' | 'camera' | 'detection' | 'tracking' | 'risk' | 'voice';
export type RiskScenarioId =
  | 'tbone'
  | 'blindspot'
  | 'pedestrian'
  | 'tailgate'
  | 'safe'
  | 'hw_cutin'
  | 'hw_wrongway'
  | 'hw_stall'
  | 'hw_debris'
  | 'ns_squeeze'
  | 'ns_door'
  | 'mt_hairpin'
  | 'mt_landslide'
  | 'ot_animal'
  | 'ot_flood'
  | 'ot_rail';
export type VehicleProfileId = 'car' | 'ev_car' | 'ev_scooter' | 'ev_bus';
export type DemoRiskLevel = 'safe' | 'caution' | 'critical';
export type LightingMood = 'dusk' | 'night' | 'day';
export type SeasonId = 'summer' | 'monsoon' | 'autumn' | 'winter';

interface SeasonConfig {
  id: SeasonId;
  label: string;
  roadNote: string;
  gripFactor: number;
  ttcWarnBoost: number;
  leafColors: [number, number, number];
  groundHex: number;
  plazaHex: number;
  fogDensity: number;
  roadRoughness: number;
  roadMetalness: number;
}

const SEASON_CONFIGS: SeasonConfig[] = [
  {
    id: 'summer',
    label: 'Summer',
    roadNote: 'Dry road · Normal grip',
    gripFactor: 1.0,
    ttcWarnBoost: 0,
    leafColors: [0x14532d, 0x166534, 0x15803d],
    groundHex: 0x132018,
    plazaHex: 0xffffff,
    fogDensity: 0.014,
    roadRoughness: 0.88,
    roadMetalness: 0.08,
  },
  {
    id: 'monsoon',
    label: 'Monsoon',
    roadNote: 'Wet road · Longer braking',
    gripFactor: 0.72,
    ttcWarnBoost: 0.5,
    leafColors: [0x0f3d28, 0x115e38, 0x14532d],
    groundHex: 0x0b151e,
    plazaHex: 0xcbd5e1,
    fogDensity: 0.022,
    roadRoughness: 0.24,
    roadMetalness: 0.45,
  },
  {
    id: 'autumn',
    label: 'Autumn',
    roadNote: 'Fallen leaves · Watch slip',
    gripFactor: 0.85,
    ttcWarnBoost: 0.25,
    leafColors: [0xb45309, 0xd97706, 0xc2410c],
    groundHex: 0x221810,
    plazaHex: 0xfde68a,
    fogDensity: 0.018,
    roadRoughness: 0.76,
    roadMetalness: 0.12,
  },
  {
    id: 'winter',
    label: 'Winter',
    roadNote: 'Snow / Ice · Slow down',
    gripFactor: 0.58,
    ttcWarnBoost: 0.85,
    leafColors: [0xcbd5e1, 0xe2e8f0, 0x94a3b8],
    groundHex: 0xdbeafe,
    plazaHex: 0xf1f5f9,
    fogDensity: 0.026,
    roadRoughness: 0.34,
    roadMetalness: 0.32,
  },
];

interface VehicleProfileConfig {
  id: VehicleProfileId;
  label: string;
  note: string;
  speedLimitFactor: number;
  silentEv: boolean;
}

const VEHICLE_PROFILES: VehicleProfileConfig[] = [
  { id: 'car', label: 'Car', note: 'Petrol / diesel sedan', speedLimitFactor: 1.0, silentEv: false },
  { id: 'ev_car', label: 'EV Car', note: 'Silent electric sedan', speedLimitFactor: 1.0, silentEv: true },
  { id: 'ev_scooter', label: 'E-Scooter', note: 'Compact EV 2-wheeler', speedLimitFactor: 0.78, silentEv: true },
  { id: 'ev_bus', label: 'EV Bus', note: 'Heavy electric transit', speedLimitFactor: 0.82, silentEv: true },
];

interface StagePreset {
  id: ModelStageId;
  step: string;
  label: string;
  title: string;
  description: string;
  cameraPos: [number, number, number];
  target: [number, number, number];
}

interface RiskScenarioConfig {
  id: RiskScenarioId;
  category: 'city' | 'highway' | 'terrain';
  label: string;
  shortTitle: string;
  severity: DemoRiskLevel;
  summary: string;
  actionText: string;
  voicePhrase: string;
  voicePhraseTa: string;
  vehicleTag: string;
  cameraPos: [number, number, number];
  target: [number, number, number];
}

interface LiveRiskTelemetry {
  level: DemoRiskLevel;
  ttcSeconds: number | null;
  distanceMeters: number;
  speedKmh: number;
  detectedObjects: number;
  conflictLabel: string;
  actionText: string;
}

const STAGE_PRESETS: StagePreset[] = [
  {
    id: 'overview',
    step: '00',
    label: 'Full View',
    title: 'Smart Intersection Architecture',
    description:
      'Orbit the 3D twilight intersection to see how the elevated optical node, spinning LiDAR dome, and PA speaker monitor all lanes in real time.',
    cameraPos: [17, 11.8, 18],
    target: [0, 1.2, 0],
  },
  {
    id: 'camera',
    step: '01',
    label: 'Sensor Node',
    title: 'Truss Gantry, Optical Camera & LiDAR',
    description:
      'A weather-sealed optical camera pod and 360° spinning LiDAR sit high on the steel truss gantry so tall buses never block the system sightline.',
    cameraPos: [-1.8, 7.2, 4.8],
    target: [-4.2, 5.2, -4.2],
  },
  {
    id: 'detection',
    step: '02',
    label: 'Detection',
    title: 'Vision Cone & 3D Target Brackets',
    description:
      'High-contrast corner brackets isolate cars, EV buses, e-scooters, and pedestrians across every lane—even in dim twilight or rain.',
    cameraPos: [11.5, 8.2, 12.2],
    target: [0, 0.8, 0.2],
  },
  {
    id: 'tracking',
    step: '03',
    label: 'Tracking',
    title: 'Animated Trajectory & Sweep Radar',
    description:
      'Continuous radar sweeping and multi-object tracking project each road user’s path seconds before entering the junction box.',
    cameraPos: [1.8, 14.2, 12.5],
    target: [0.5, 0.3, 0],
  },
  {
    id: 'risk',
    step: '04',
    label: 'Risk Zone',
    title: 'Conflict Point & TTC Scoring',
    description:
      'As converging trajectories compress Time-to-Collision, the conflict beacon escalates from emerald to amber caution to critical red.',
    cameraPos: [7.2, 4.8, 8.4],
    target: [1.3, 0.6, -0.8],
  },
  {
    id: 'voice',
    step: '05',
    label: 'Voice Alert',
    title: 'Roadside Speaker & Cabin Audio',
    description:
      'Acoustic warning waves radiate from the gantry horn while matching English or Tamil spoken alerts play inside the driver’s vehicle.',
    cameraPos: [-1.2, 6.6, 9.6],
    target: [-4.0, 4.4, -3.5],
  },
];

const RISK_SCENARIOS: RiskScenarioConfig[] = [
  {
    id: 'tbone',
    category: 'city',
    label: 'T-Bone Cross',
    shortTitle: 'Side-Impact Cross-Traffic Risk',
    severity: 'critical',
    summary:
      'Two vehicles approach perpendicular lanes and converge simultaneously inside the illuminated junction box.',
    actionText: 'Reduce speed now and yield to cross-traffic from your right.',
    voicePhrase:
      'Critical risk! Cross traffic vehicle approaching from your right inside the intersection. Slow down immediately.',
    voicePhraseTa:
      'அவசர எச்சரிக்கை! வலது புறத்திலிருந்து குறுக்கு வாகனம் வருகிறது. உடனே வேகத்தைக் குறையுங்கள்.',
    vehicleTag: 'CROSS-02',
    cameraPos: [13.5, 9.2, 14.0],
    target: [1.4, 0.8, -1.0],
  },
  {
    id: 'blindspot',
    category: 'city',
    label: 'Blind-Spot Bus',
    shortTitle: 'Hidden Vehicle Behind Tall Bus',
    severity: 'caution',
    summary:
      'A tall city bus occludes the driver’s view while a sedan emerges quickly across the blind-spot shadow wedge.',
    actionText: 'Caution — vehicle emerging past the stopped bus ahead.',
    voicePhrase:
      'Caution! Blind spot risk. Another vehicle is moving past the city bus into your lane ahead.',
    voicePhraseTa:
      'கவனம்! பேருந்தின் பின்னாலிருந்து மற்றொரு வாகனம் உங்கள் பாதைக்கு வருகிறது.',
    vehicleTag: 'BLIND-04',
    cameraPos: [-10.8, 7.2, 12.6],
    target: [-0.2, 1.0, -0.4],
  },
  {
    id: 'pedestrian',
    category: 'city',
    label: 'Pedestrian',
    shortTitle: 'Crosswalk Pedestrian Conflict',
    severity: 'critical',
    summary:
      'A pedestrian steps onto the illuminated zebra crosswalk directly ahead of an approaching vehicle.',
    actionText: 'Brake immediately — pedestrian crossing your lane ahead.',
    voicePhrase:
      'Warning! Pedestrian detected entering the crosswalk ahead. Apply brakes now.',
    voicePhraseTa:
      'எச்சரிக்கை! முன்னால் பாதசாரி சாலையைக் கடக்கிறார். உடனே பிரேக் போடுங்கள்.',
    vehicleTag: 'PED-01',
    cameraPos: [9.4, 5.4, 11.6],
    target: [1.2, 0.9, 4.4],
  },
  {
    id: 'tailgate',
    category: 'city',
    label: 'Tailgate Brake',
    shortTitle: 'Sudden Lead-Vehicle Braking',
    severity: 'caution',
    summary:
      'The lead car brakes sharply in the lane ahead while the following vehicle closes the safe headway gap.',
    actionText: 'Increase following gap — vehicle ahead braking hard.',
    voicePhrase:
      'Alert! Lead vehicle braking hard ahead. Increase your following distance immediately.',
    voicePhraseTa:
      'கவனம்! முன்னால் செல்லும் வாகனம் திடீரென்று பிரேக் போடுகிறது. இடைவெளியை அதிகரியுங்கள்.',
    vehicleTag: 'LEAD-03',
    cameraPos: [10.6, 5.8, 12.8],
    target: [1.75, 0.8, 2.2],
  },
  {
    id: 'safe',
    category: 'city',
    label: 'Safe Flow',
    shortTitle: 'Clear Staggered Intersection Flow',
    severity: 'safe',
    summary:
      'All vehicles maintain healthy headway and staggered arrival timing through the intersection with green signal flow.',
    actionText: 'Corridor clear — continue at safe posted speed.',
    voicePhrase: 'Intersection clear. All monitored lanes are maintaining safe spacing.',
    voicePhraseTa: 'பாதை தெளிவாக உள்ளது. அனைத்து வாகனங்களும் பாதுகாப்பான இடைவெளியில் செல்கின்றன.',
    vehicleTag: 'CLEAR',
    cameraPos: [16.8, 11.6, 17.6],
    target: [0, 1.1, 0],
  },
  {
    id: 'hw_cutin',
    category: 'highway',
    label: 'Lane Cut-In',
    shortTitle: 'High-Speed Highway Cut-In',
    severity: 'caution',
    summary:
      'A speeding vehicle overtakes on the left lane and swerves abruptly into your fast lane with almost zero gap.',
    actionText: 'Ease off throttle — fast vehicle cutting into your lane.',
    voicePhrase:
      'Highway alert! Fast vehicle cutting sharply into your lane from the left. Slow down immediately.',
    voicePhraseTa:
      'நெடுஞ்சாலை எச்சரிக்கை! இடது புறத்திலிருந்து வாகனம் திடீரென உங்கள் பாதையில் நுழைகிறது. வேகத்தைக் குறையுங்கள்.',
    vehicleTag: 'HWY-CUT',
    cameraPos: [9.8, 6.2, 13.8],
    target: [1.2, 0.9, 1.8],
  },
  {
    id: 'hw_wrongway',
    category: 'highway',
    label: 'Wrong-Way',
    shortTitle: 'Wrong-Way Oncoming Vehicle',
    severity: 'critical',
    summary:
      'A vehicle drives the wrong way straight toward your lane at highway speed, creating severe head-on collision risk.',
    actionText: 'EMERGENCY — steer safely clear of wrong-way oncoming vehicle.',
    voicePhrase:
      'Critical highway danger! Wrong-way vehicle coming straight toward your lane. Move to the shoulder and brake now.',
    voicePhraseTa:
      'மிக அவசர எச்சரிக்கை! உங்கள் பாதையில் எதிர்த்திசையில் வாகனம் வேகமாக வருகிறது. உடனே ஓரமாகச் சென்று பிரேக் போடுங்கள்.',
    vehicleTag: 'WRONG-01',
    cameraPos: [10.4, 5.8, 13.4],
    target: [1.75, 0.9, -1.5],
  },
  {
    id: 'hw_stall',
    category: 'highway',
    label: 'Stalled Car',
    shortTitle: 'Stopped Breakdown in Fast Lane',
    severity: 'critical',
    summary:
      'A disabled vehicle sits completely stopped inside the active highway lane behind flashing cones and a warning triangle.',
    actionText: 'Brake & change lane — disabled vehicle stopped ahead.',
    voicePhrase:
      'Highway warning! Stalled vehicle stopped directly in your lane ahead. Slow down and change lanes carefully.',
    voicePhraseTa:
      'நெடுஞ்சாலை எச்சரிக்கை! முன்னால் உங்கள் பாதையில் வாகனம் பழுதாகி நிற்கிறது. மெதுவாகப் பாதையை மாற்றுங்கள்.',
    vehicleTag: 'STALL-02',
    cameraPos: [10.2, 5.6, 12.2],
    target: [1.75, 0.85, -3.0],
  },
  {
    id: 'hw_debris',
    category: 'highway',
    label: 'Road Debris',
    shortTitle: 'Fallen Barrier & Hazard Cones',
    severity: 'caution',
    summary:
      'Broken road barricade and traffic cones block the active lane ahead, forcing sudden swerving or emergency braking.',
    actionText: 'Reduce speed — fallen barrier blocking lane ahead.',
    voicePhrase:
      'Caution! Road debris and construction barricade blocking your lane ahead. Reduce speed safely.',
    voicePhraseTa:
      'கவனம்! முன்னால் சாலையில் தடுப்பு மற்றும் தடைகள் உள்ளன. வேகத்தைக் குறைத்துப் பாதுகாப்பாகச் செல்லுங்கள்.',
    vehicleTag: 'DEBRIS',
    cameraPos: [9.6, 5.4, 11.4],
    target: [1.75, 0.65, -2.5],
  },
  {
    id: 'ns_squeeze',
    category: 'terrain',
    label: 'Narrow Street',
    shortTitle: 'Tight Narrow-Street Oncoming Squeeze',
    severity: 'caution',
    summary:
      'Close building walls pinch the road width while an oncoming vehicle forces careful speed reduction and side clearance.',
    actionText: 'Slow to crawl & keep tight clearance to left wall.',
    voicePhrase:
      'Caution! Narrow street ahead with oncoming vehicle. Slow down and maintain side clearance.',
    voicePhraseTa:
      'கவனம்! குறுகிய தெருவில் எதிரே வாகனம் வருகிறது. மெதுவாகப் பக்க இடைவெளியுடன் செல்லுங்கள்.',
    vehicleTag: 'NARROW',
    cameraPos: [6.8, 7.6, 13.8],
    target: [0, 1.0, 0.5],
  },
  {
    id: 'ns_door',
    category: 'terrain',
    label: 'Door Zone',
    shortTitle: 'Narrow Lane Parked-Car Door Hazard',
    severity: 'caution',
    summary:
      'A parked vehicle along a tight residential street creates sudden door-opening risk for passing cars and e-scooters.',
    actionText: 'Keep safe side buffer past parked vehicle.',
    voicePhrase:
      'Alert! Door zone risk beside parked car in narrow street. Leave extra side clearance.',
    voicePhraseTa:
      'கவனம்! குறுகிய தெருவில் நிறுத்தப்பட்ட காரின் கதவு திடீரென திறக்கலாம். விலகிச் செல்லுங்கள்.',
    vehicleTag: 'DOOR-01',
    cameraPos: [8.4, 5.4, 11.2],
    target: [0.4, 0.9, 1.2],
  },
  {
    id: 'mt_hairpin',
    category: 'terrain',
    label: 'Mountain Curve',
    shortTitle: 'Steep Mountain Blind Hairpin Bend',
    severity: 'critical',
    summary:
      'Rocky cliff faces block visibility along a tight mountain pass while an oncoming vehicle approaches around the bend.',
    actionText: 'Sound horn, stay in lane & brake for blind curve.',
    voicePhrase:
      'Mountain warning! Blind cliff curve ahead with approaching oncoming vehicle. Slow down and sound horn.',
    voicePhraseTa:
      'மலைப்பாதை எச்சரிக்கை! குருட்டு வளைவில் எதிரே வாகனம் வருகிறது. வேகத்தைக் குறைத்து ஒலி எழுப்புங்கள்.',
    vehicleTag: 'GHAT-01',
    cameraPos: [12.8, 8.8, 13.8],
    target: [0.2, 1.2, -1.2],
  },
  {
    id: 'mt_landslide',
    category: 'terrain',
    label: 'Landslide Rock',
    shortTitle: 'Fallen Boulders Blocking Hill Road',
    severity: 'critical',
    summary:
      'Heavy boulders spilled down the steep mountainside block the active lane during low-visibility weather.',
    actionText: 'Stop immediately — landslide rocks blocking road ahead.',
    voicePhrase:
      'Critical mountain alert! Landslide boulders blocking the road ahead. Brake and stop safely.',
    voicePhraseTa:
      'மிக அவசர மலை எச்சரிக்கை! சாலையில் பாறைகள் விழுந்து பாதை அடைக்கப்பட்டுள்ளது. உடனே நிறுத்துங்கள்.',
    vehicleTag: 'ROCKFALL',
    cameraPos: [10.6, 6.4, 12.6],
    target: [1.2, 0.85, -2.0],
  },
  {
    id: 'ot_animal',
    category: 'terrain',
    label: 'Animal Cross',
    shortTitle: 'Cattle / Wildlife Crossing Ahead',
    severity: 'critical',
    summary:
      'An animal walks across a rural or forest road directly into the vehicle path without crosswalk markings.',
    actionText: 'Brake smoothly — animal crossing lane ahead.',
    voicePhrase:
      'Caution! Animal crossing the road directly ahead. Reduce speed and brake smoothly.',
    voicePhraseTa:
      'எச்சரிக்கை! முன்னால் விலங்கு சாலையைக் கடக்கிறது. வேகத்தைக் குறைத்து பிரேக் போடுங்கள்.',
    vehicleTag: 'ANIMAL',
    cameraPos: [9.8, 5.2, 11.8],
    target: [0.8, 0.9, 2.0],
  },
  {
    id: 'ot_flood',
    category: 'terrain',
    label: 'Waterlog Flood',
    shortTitle: 'Deep Flooded Road / Hydroplane Risk',
    severity: 'caution',
    summary:
      'Standing monsoon floodwater covers both lanes, hiding potholes and dramatically reducing braking grip and EV insulation safety.',
    actionText: 'Slow to low steady speed — deep water ahead.',
    voicePhrase:
      'Flood warning! Deep waterlogging detected ahead on the road. Slow down carefully or take an alternate route.',
    voicePhraseTa:
      'வெள்ள எச்சரிக்கை! முன்னால் சாலையில் அதிக நீர் தேங்கியுள்ளது. மெதுவாகச் செல்லுங்கள் அல்லது மாற்றுப் பாதையைப் பயன்படுத்துங்கள்.',
    vehicleTag: 'FLOOD',
    cameraPos: [10.4, 6.6, 12.8],
    target: [0.5, 0.35, -0.5],
  },
  {
    id: 'ot_rail',
    category: 'terrain',
    label: 'Rail Crossing',
    shortTitle: 'Closed Railway Level Crossing Gate',
    severity: 'critical',
    summary:
      'Twin flashing red beacons and a lowered striped boom barrier close the road ahead at an active railway crossing.',
    actionText: 'Full stop before barrier — rail crossing closed.',
    voicePhrase:
      'Stop! Railway level crossing gate closed ahead. Come to a complete stop behind the stop line.',
    voicePhraseTa:
      'நிறுத்துங்கள்! முன்னால் ரயில்வே கேட் மூடப்பட்டுள்ளது. கோட்டிற்குப் பின்னால் வாகனத்தை நிறுத்துங்கள்.',
    vehicleTag: 'RAIL-01',
    cameraPos: [9.8, 5.8, 12.4],
    target: [0.2, 1.0, -1.6],
  },
];

// Reusable math helpers at module scope to avoid per-frame allocations
const _camGoal = new THREE.Vector3();
const _targetGoal = new THREE.Vector3();

// ─── Procedural Canvas Textures (Zero external files, sRGB + Anisotropy) ───

function createAsphaltTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  ctx.fillStyle = '#1b2435';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#b8b8b8';
  rctx.fillRect(0, 0, size, size);

  // Subtle grain & micro-aggregate speckle
  for (let i = 0; i < 6500; i += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const shade = 22 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${shade},${shade + 7},${shade + 18})`;
    ctx.fillRect(x, y, 2, 2);

    const rShade = 135 + Math.floor(Math.random() * 85);
    rctx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
    rctx.fillRect(x, y, 3, 3);
  }

  // Faint glossy tire tracks along lane center
  const trackPositions = [size * 0.25, size * 0.75];
  trackPositions.forEach((tx) => {
    const grad = rctx.createLinearGradient(tx - 40, 0, tx + 40, 0);
    grad.addColorStop(0, 'rgba(90,90,90,0)');
    grad.addColorStop(0.5, 'rgba(65,65,65,0.55)');
    grad.addColorStop(1, 'rgba(90,90,90,0)');
    rctx.fillStyle = grad;
    rctx.fillRect(tx - 40, 0, 80, size);
  });

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 5);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 5);
  roughnessMap.anisotropy = maxAniso;

  return { map, roughnessMap };
}

function createSidewalkTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#253147';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#182233';
  ctx.lineWidth = 3;
  const step = 64;
  for (let p = 0; p <= size; p += step) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  for (let i = 0; i < 900; i += 1) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createBuildingFacadeTexture(
  baseHex: string,
  accentWarm: string,
  accentCool: string,
  maxAniso: number
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const w = 256;
  const h = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = w;
  cCanvas.height = h;
  const ctx = cCanvas.getContext('2d')!;

  const eCanvas = document.createElement('canvas');
  eCanvas.width = w;
  eCanvas.height = h;
  const ectx = eCanvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  // Subtle horizontal concrete bands
  const rows = 14;
  const cols = 6;
  const padX = 16;
  const padY = 18;
  const cellW = (w - padX * 2) / cols;
  const cellH = (h - padY * 2) / rows;

  for (let r = 0; r < rows; r += 1) {
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fillRect(0, padY + r * cellH - 3, w, 2);
    for (let c = 0; c < cols; c += 1) {
      const wx = padX + c * cellW + 4;
      const wy = padY + r * cellH + 5;
      const ww = cellW - 8;
      const wh = cellH - 12;
      const rnd = Math.random();
      if (rnd > 0.34) {
        const col = rnd > 0.62 ? accentWarm : accentCool;
        ctx.fillStyle = col;
        ctx.fillRect(wx, wy, ww, wh);
        ectx.fillStyle = col;
        ectx.fillRect(wx, wy, ww, wh);
      } else {
        ctx.fillStyle = '#0b1322';
        ctx.fillRect(wx, wy, ww, wh);
      }
    }
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const emissiveMap = new THREE.CanvasTexture(eCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAniso;

  return { map, emissiveMap };
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.48
  );
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.34)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHeadlightBeamTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, 'rgba(255, 248, 220, 0.58)');
  grad.addColorStop(0.5, 'rgba(255, 248, 220, 0.18)');
  grad.addColorStop(1, 'rgba(255, 248, 220, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(42, 256);
  ctx.lineTo(86, 256);
  ctx.lineTo(128, 0);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkyDome(): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#040914');
  grad.addColorStop(0.45, '#0b1830');
  grad.addColorStop(0.75, '#1b2b4a');
  grad.addColorStop(0.92, '#2d3150');
  grad.addColorStop(1, '#182235');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(78, 24, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
  );
  return dome;
}

// ─── Holographic Corner Bracket Box (sleek ADAS look instead of plain wireframe) ───

function createCornerBrackets(
  w: number,
  h: number,
  l: number,
  color: number
): { lines: THREE.LineSegments; material: THREE.LineBasicMaterial } {
  const hw = w / 2;
  const hl = l / 2;
  const seg = Math.min(w, h, l) * 0.28;
  const verts: number[] = [];

  const pushCorner = (sx: number, sy: number, sz: number) => {
    const x = sx * hw;
    const y = sy < 0 ? 0.08 : h;
    const z = sz * hl;
    verts.push(x, y, z, x - sx * seg, y, z);
    verts.push(x, y, z, x, y - sy * seg, z);
    verts.push(x, y, z, x, y, z - sz * seg);
  };

  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        pushCorner(sx, sy, sz);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  const material = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.95,
  });
  return { lines: new THREE.LineSegments(geo, material), material };
}

// ─── Sculpted Composite 3D Vehicles ───

interface VehicleRig {
  group: THREE.Group;
  boxWire: THREE.LineSegments;
  wireMat: THREE.LineBasicMaterial;
  brakeMats: THREE.MeshStandardMaterial[];
  headlightBeamMat?: THREE.MeshBasicMaterial;
  wheels: THREE.Object3D[];
}

function createSleekCarGroup(
  bodyColor: number,
  wireColor: number,
  shadowTex: THREE.CanvasTexture,
  beamTex: THREE.CanvasTexture,
  options?: { isEv?: boolean }
): VehicleRig {
  const group = new THREE.Group();
  const isEv = Boolean(options?.isEv);

  // Soft grounded contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.55, 4.45),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  // Sculpted side profile extruded along X
  const shape = new THREE.Shape();
  shape.moveTo(-1.82, 0.34);
  shape.lineTo(1.75, 0.34);
  shape.lineTo(1.88, 0.56);
  shape.quadraticCurveTo(1.82, 0.86, 1.38, 0.92);
  shape.lineTo(0.84, 0.98);
  shape.lineTo(0.32, 1.46);
  shape.quadraticCurveTo(-0.35, 1.54, -0.96, 1.42);
  shape.lineTo(-1.42, 0.98);
  shape.lineTo(-1.78, 0.92);
  shape.quadraticCurveTo(-1.92, 0.66, -1.82, 0.34);

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.52,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.08,
    bevelSegments: 3,
    curveSegments: 10,
  });
  bodyGeo.center();
  // Rotate so car faces +Z
  bodyGeo.rotateY(-Math.PI / 2);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.22,
    metalness: 0.55,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const body = new THREE.Mesh(bodyGeo, paintMat);
  body.position.y = 0.92;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Tinted glass canopy insert
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x091322,
    roughness: 0.06,
    metalness: 0.9,
    clearcoat: 1.0,
  });
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.44, 1.88), glassMat);
  canopy.position.set(0, 1.24, -0.14);
  group.add(canopy);

  // Sloped windshield + rear window accent
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.7), glassMat);
  frontGlass.position.set(0, 1.22, 0.76);
  frontGlass.rotation.x = -0.82;
  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.64), glassMat);
  rearGlass.position.set(0, 1.2, -1.16);
  rearGlass.rotation.x = Math.PI + 0.88;
  group.add(frontGlass, rearGlass);

  // Lower trim skirt & EV signature light strip
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.65,
    metalness: 0.3,
  });
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 3.62), trimMat);
  skirt.position.set(0, 0.36, -0.02);
  group.add(skirt);

  if (isEv) {
    const evStripMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 2.3), evStripMat);
    stripL.position.set(-0.86, 0.56, 0);
    const stripR = stripL.clone();
    stripR.position.x = 0.86;
    group.add(stripL, stripR);
  }

  // Side mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.24, 0.11, 0.18);
  const mirrorL = new THREE.Mesh(mirrorGeo, paintMat);
  mirrorL.position.set(-0.92, 1.04, 0.54);
  const mirrorR = mirrorL.clone();
  mirrorR.position.x = 0.92;
  group.add(mirrorL, mirrorR);

  // Continuous LED Headlight bar + Rear LED Brake bar
  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff8dc,
    emissiveIntensity: 2.6,
    roughness: 0.15,
  });
  const headBar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.08), drlMat);
  headBar.position.set(0, 0.72, 1.9);
  group.add(headBar);

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0xef4444,
    emissiveIntensity: 0.85,
    roughness: 0.22,
  });
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.11, 0.08), brakeMat);
  tailBar.position.set(0, 0.84, -1.89);
  group.add(tailBar);

  // Volumetric headlight road pool
  const headlightBeamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5.8), headlightBeamMat);
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0, 0.04, 4.75);
  group.add(beam);

  // Alloy Wheels
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.88, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.92 });
  const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.24, 20);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.26, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.BoxGeometry(0.28, 0.36, 0.05);

  const wheels: THREE.Object3D[] = [];
  (
    [
      [-0.84, 1.18],
      [0.84, 1.18],
      [-0.84, -1.16],
      [0.84, -1.16],
    ] as Array<[number, number]>
  ).forEach(([wx, wz]) => {
    const wPivot = new THREE.Group();
    wPivot.position.set(wx, 0.35, wz);
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    const spokeA = new THREE.Mesh(hubGeo, trimMat);
    const spokeB = new THREE.Mesh(hubGeo, trimMat);
    spokeB.rotation.x = Math.PI / 2;
    wPivot.add(tire, rim, spokeA, spokeB);
    group.add(wPivot);
    wheels.push(wPivot);
  });

  const brackets = createCornerBrackets(2.18, 1.9, 4.25, wireColor);
  group.add(brackets.lines);

  return {
    group,
    boxWire: brackets.lines,
    wireMat: brackets.material,
    brakeMats: [brakeMat],
    headlightBeamMat,
    wheels,
  };
}

function createModernBusGroup(
  bodyColor: number,
  wireColor: number,
  shadowTex: THREE.CanvasTexture,
  beamTex: THREE.CanvasTexture,
  isEv = true
): VehicleRig {
  const group = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.0, 6.8),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.28,
    metalness: 0.45,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x091322,
    roughness: 0.08,
    metalness: 0.88,
    clearcoat: 1.0,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72, metalness: 0.2 });

  // Lower skirt & rounded bus shell
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.04, 2.38, 5.7), paintMat);
  hull.position.set(0, 1.56, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  // Wrap-around panoramic window band
  const windowBand = new THREE.Mesh(new THREE.BoxGeometry(2.09, 1.08, 5.26), glassMat);
  windowBand.position.set(0, 1.92, 0.08);
  group.add(windowBand);

  // Rooftop EV battery & HVAC pods
  const podMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42, metalness: 0.25 });
  const podA = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.28, 1.8), podMat);
  podA.position.set(0, 2.88, -0.95);
  const podB = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.24, 1.35), podMat);
  podB.position.set(0, 2.86, 1.15);
  group.add(podA, podB);

  // Front LED Destination Sign
  const destLed = new THREE.Mesh(
    new THREE.BoxGeometry(1.25, 0.2, 0.06),
    new THREE.MeshStandardMaterial({
      color: isEv ? 0x34d399 : 0xfbbf24,
      emissive: isEv ? 0x10b981 : 0xf59e0b,
      emissiveIntensity: 2.0,
    })
  );
  destLed.position.set(0, 2.48, 2.87);
  group.add(destLed);

  // Headlights + Brakes
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff8dc,
    emissiveIntensity: 2.4,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0xef4444,
    emissiveIntensity: 0.85,
  });
  [-0.7, 0.7].forEach((lx) => {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), headMat);
    h.position.set(lx, 0.72, 2.87);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.08), brakeMat);
    b.position.set(lx, 0.88, -2.87);
    group.add(h, b);
  });

  if (isEv) {
    const evBar = new THREE.Mesh(
      new THREE.BoxGeometry(2.08, 0.09, 5.45),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 1.4 })
    );
    evBar.position.set(0, 0.92, 0);
    group.add(evBar);
  }

  const headlightBeamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 6.2), headlightBeamMat);
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0, 0.04, 5.8);
  group.add(beam);

  // Heavy Bus Wheels
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.9 });
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 20);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.3, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const wheels: THREE.Object3D[] = [];
  (
    [
      [-0.98, 1.85],
      [0.98, 1.85],
      [-0.98, -1.78],
      [0.98, -1.78],
    ] as Array<[number, number]>
  ).forEach(([wx, wz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(wx, 0.42, wz);
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    pivot.add(tire, rim);
    group.add(pivot);
    wheels.push(pivot);
  });

  // Side mirrors on stalks
  [-1.18, 1.18].forEach((mx) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.38, 0.12), darkMat);
    m.position.set(mx, 1.72, 2.55);
    group.add(m);
  });

  const brackets = createCornerBrackets(2.55, 3.25, 6.2, wireColor);
  group.add(brackets.lines);

  return {
    group,
    boxWire: brackets.lines,
    wireMat: brackets.material,
    brakeMats: [brakeMat],
    headlightBeamMat,
    wheels,
  };
}

function createScooterGroup(
  wireColor: number,
  shadowTex: THREE.CanvasTexture,
  beamTex: THREE.CanvasTexture
): VehicleRig {
  const group = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.25, 2.45),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x10b981,
    roughness: 0.22,
    metalness: 0.55,
    clearcoat: 1.0,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.48, metalness: 0.75 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
  const riderMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.12,
    metalness: 0.4,
    clearcoat: 1.0,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0xef4444,
    emissiveIntensity: 0.9,
  });

  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.15, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const fWheel = new THREE.Mesh(wheelGeo, tireMat);
  fWheel.position.set(0, 0.28, 0.76);
  const rWheel = new THREE.Mesh(wheelGeo, tireMat);
  rWheel.position.set(0, 0.28, -0.76);
  fWheel.castShadow = true;
  rWheel.castShadow = true;

  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 1.38), frameMat);
  deck.position.set(0, 0.36, 0);
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.96, 0.32), bodyMat);
  stem.position.set(0, 0.82, 0.56);
  stem.rotation.x = -0.18;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.28, 0.78), bodyMat);
  seat.position.set(0, 0.74, -0.42);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.08, 0.08), frameMat);
  bar.position.set(0, 1.24, 0.46);

  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.12, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xecfeff, emissiveIntensity: 2.8 })
  );
  head.position.set(0, 1.06, 0.74);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.06), brakeMat);
  tail.position.set(0, 0.78, -0.84);

  const headlightBeamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 3.8), headlightBeamMat);
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0, 0.04, 2.55);
  group.add(beam);

  const rider = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.48, 8, 12), riderMat);
  rider.position.set(0, 1.28, -0.22);
  rider.rotation.x = 0.15;
  rider.castShadow = true;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 16), helmetMat);
  helmet.position.set(0, 1.76, -0.15);
  helmet.castShadow = true;
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.11, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x091322, roughness: 0.08, metalness: 0.9 })
  );
  visor.position.set(0, 1.76, 0.01);

  const brackets = createCornerBrackets(1.25, 2.15, 2.25, wireColor);
  group.add(fWheel, rWheel, deck, stem, seat, bar, head, tail, rider, helmet, visor, brackets.lines);

  return {
    group,
    boxWire: brackets.lines,
    wireMat: brackets.material,
    brakeMats: [brakeMat],
    headlightBeamMat,
    wheels: [fWheel, rWheel],
  };
}

function createPedestrianGroup(shadowTex: THREE.CanvasTexture): {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  wireMat: THREE.LineBasicMaterial;
} {
  const group = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  const jacketMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.68 });
  const vestMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0x94a3b8,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a074, roughness: 0.65 });

  const legGeo = new THREE.CapsuleGeometry(0.1, 0.56, 6, 10);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.13, 0.42, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.13, 0.42, 0);
  rightLeg.castShadow = true;

  const armGeo = new THREE.CapsuleGeometry(0.068, 0.42, 6, 8);
  const leftArm = new THREE.Mesh(armGeo, jacketMat);
  leftArm.position.set(-0.3, 1.15, 0);
  const rightArm = new THREE.Mesh(armGeo, jacketMat);
  rightArm.position.set(0.3, 1.15, 0);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.48, 8, 12), jacketMat);
  torso.position.y = 1.16;
  torso.castShadow = true;

  const reflectBand = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.1, 14), vestMat);
  reflectBand.position.y = 1.14;

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.38, 0.18), pantsMat);
  pack.position.set(0, 1.2, -0.22);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), skinMat);
  head.position.y = 1.7;
  head.castShadow = true;

  const brackets = createCornerBrackets(0.95, 2.08, 0.95, 0xef4444);
  group.add(leftLeg, rightLeg, leftArm, rightArm, torso, reflectBand, pack, head, brackets.lines);

  return { group, leftLeg, rightLeg, leftArm, rightArm, wireMat: brackets.material };
}

function createTreeGroup(
  scale = 1,
  outCrownMats?: THREE.MeshStandardMaterial[]
): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14 * scale, 0.22 * scale, 1.8 * scale, 10),
    new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.92 })
  );
  trunk.position.y = 0.9 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  const leafColors = [0x14532d, 0x166534, 0x15803d];
  const offsets: Array<[number, number, number, number]> = [
    [0, 2.25, 0, 1.15],
    [-0.55, 1.95, 0.35, 0.78],
    [0.52, 2.02, -0.32, 0.82],
    [0.12, 2.75, 0.18, 0.75],
  ];
  offsets.forEach(([ox, oy, oz, rad], idx) => {
    const mat = new THREE.MeshStandardMaterial({
      color: leafColors[idx % leafColors.length],
      roughness: 0.82,
      flatShading: true,
    });
    if (outCrownMats) outCrownMats.push(mat);
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(rad * scale, 1), mat);
    crown.position.set(ox * scale, oy * scale, oz * scale);
    crown.castShadow = true;
    crown.receiveShadow = true;
    g.add(crown);
  });
  return g;
}

function createStreetLampGroup(
  x: number,
  z: number,
  rotY: number,
  bulbMat: THREE.MeshStandardMaterial
): { group: THREE.Group; lightPos: THREE.Vector3 } {
  const g = new THREE.Group();
  g.position.set(x, 0.2, z);
  g.rotation.y = rotY;
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.85 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.4, 10), metalMat);
  base.position.y = 0.2;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 5.2, 10), metalMat);
  pole.position.y = 2.8;
  pole.castShadow = true;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 1.6), metalMat);
  arm.position.set(0, 5.38, 0.72);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.56), metalMat);
  hood.position.set(0, 5.34, 1.44);
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.42), bulbMat);
  bulb.position.set(0, 5.28, 1.44);

  g.add(base, pole, arm, hood, bulb);
  const worldPos = new THREE.Vector3(0, 5.1, 1.44).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
  worldPos.add(new THREE.Vector3(x, 0.2, z));
  return { group: g, lightPos: worldPos };
}

interface RoadGuard3DModelProps {
  compact?: boolean;
  voiceLang?: VoiceLanguage;
}

const DEFAULT_TELEMETRY: LiveRiskTelemetry = {
  level: 'safe',
  ttcSeconds: null,
  distanceMeters: 22.4,
  speedKmh: 48,
  detectedObjects: 3,
  conflictLabel: 'Monitoring lanes',
  actionText: 'Watch live risk simulation',
};

export function RoadGuard3DModel({ compact = false, voiceLang = 'en' }: RoadGuard3DModelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [panelTab, setPanelTab] = useState<'risks' | 'stages'>('risks');
  const [riskCategory, setRiskCategory] = useState<'city' | 'highway' | 'terrain'>('city');
  const [activeStage, setActiveStage] = useState<ModelStageId>('overview');
  const [activeScenario, setActiveScenario] = useState<RiskScenarioId>('tbone');
  const [vehicleProfile, setVehicleProfile] = useState<VehicleProfileId>('ev_car');
  const [lightingMood, setLightingMood] = useState<LightingMood>('dusk');
  const [season, setSeason] = useState<SeasonId>('monsoon');
  const [isPlaying, setIsPlaying] = useState(true);
  const [autoVoice, setAutoVoice] = useState(false);
  const [telemetry, setTelemetry] = useState<LiveRiskTelemetry>(DEFAULT_TELEMETRY);

  const stageRef = useRef<ModelStageId>('overview');
  const scenarioRef = useRef<RiskScenarioId>('tbone');
  const vehicleProfileRef = useRef<VehicleProfileId>('ev_car');
  const lightingMoodRef = useRef<LightingMood>('dusk');
  const seasonRef = useRef<SeasonId>('monsoon');
  const panelTabRef = useRef<'risks' | 'stages'>('risks');
  const playingRef = useRef(true);
  const autoVoiceRef = useRef(false);
  const voiceLangRef = useRef<VoiceLanguage>(voiceLang);
  const simTimeRef = useRef(0.32);
  const lastVoiceAtRef = useRef(0);
  const transitionGoalRef = useRef<{
    cam: THREE.Vector3;
    target: THREE.Vector3;
    active: boolean;
  }>({
    cam: new THREE.Vector3(...RISK_SCENARIOS[0].cameraPos),
    target: new THREE.Vector3(...RISK_SCENARIOS[0].target),
    active: false,
  });

  const currentStage = STAGE_PRESETS.find((s) => s.id === activeStage) ?? STAGE_PRESETS[0];
  const currentScenario = RISK_SCENARIOS.find((s) => s.id === activeScenario) ?? RISK_SCENARIOS[0];
  const currentVehicle = VEHICLE_PROFILES.find((v) => v.id === vehicleProfile) ?? VEHICLE_PROFILES[1];
  const currentSeason = SEASON_CONFIGS.find((s) => s.id === season) ?? SEASON_CONFIGS[0];

  useEffect(() => {
    vehicleProfileRef.current = vehicleProfile;
  }, [vehicleProfile]);

  useEffect(() => {
    lightingMoodRef.current = lightingMood;
  }, [lightingMood]);

  useEffect(() => {
    seasonRef.current = season;
  }, [season]);

  useEffect(() => {
    panelTabRef.current = panelTab;
  }, [panelTab]);

  useEffect(() => {
    stageRef.current = activeStage;
    if (panelTabRef.current !== 'stages') return;
    const preset = STAGE_PRESETS.find((s) => s.id === activeStage) ?? STAGE_PRESETS[0];
    transitionGoalRef.current = {
      cam: new THREE.Vector3(...preset.cameraPos),
      target: new THREE.Vector3(...preset.target),
      active: true,
    };
  }, [activeStage]);

  useEffect(() => {
    scenarioRef.current = activeScenario;
    simTimeRef.current = activeScenario === 'tbone' ? 0.28 : 0.2;
    lastVoiceAtRef.current = 0;
    const cfg = RISK_SCENARIOS.find((s) => s.id === activeScenario) ?? RISK_SCENARIOS[0];
    transitionGoalRef.current = {
      cam: new THREE.Vector3(...cfg.cameraPos),
      target: new THREE.Vector3(...cfg.target),
      active: true,
    };
  }, [activeScenario]);

  useEffect(() => {
    playingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    autoVoiceRef.current = autoVoice;
    if (!autoVoice) stopSpeaking();
  }, [autoVoice]);

  useEffect(() => {
    voiceLangRef.current = voiceLang;
  }, [voiceLang]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b162a);
    const fog = new THREE.FogExp2(0x13223d, 0.017);
    scene.fog = fog;

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(260, container.clientHeight);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 160);
    camera.position.set(...RISK_SCENARIOS[0].cameraPos);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...RISK_SCENARIOS[0].target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.055;
    controls.minDistance = 5.5;
    controls.maxDistance = 38;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.addEventListener('start', () => {
      transitionGoalRef.current.active = false;
    });
    controls.update();

    // Procedural Textures (tracked for clean disposal)
    const disposables: THREE.Texture[] = [];
    const asphalt = createAsphaltTextures(maxAniso);
    const sidewalkTex = createSidewalkTexture(maxAniso);
    const shadowTex = createContactShadowTexture();
    const beamTex = createHeadlightBeamTexture();
    const bldgTexA = createBuildingFacadeTexture('#172236', '#f59e0b', '#38bdf8', maxAniso);
    const bldgTexB = createBuildingFacadeTexture('#1a2538', '#fbbf24', '#22d3ee', maxAniso);
    const bldgTexC = createBuildingFacadeTexture('#151f33', '#fde68a', '#60a5fa', maxAniso);
    disposables.push(
      asphalt.map,
      asphalt.roughnessMap,
      sidewalkTex,
      shadowTex,
      beamTex,
      bldgTexA.map,
      bldgTexA.emissiveMap,
      bldgTexB.map,
      bldgTexB.emissiveMap,
      bldgTexC.map,
      bldgTexC.emissiveMap
    );

    const skyDome = createSkyDome();
    scene.add(skyDome);

    // ─── Dynamic Lighting Rig (warm/cool contrast) ───
    const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x1e293b, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffedd5, 1.55);
    keyLight.position.set(16, 22, 13);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 60;
    keyLight.shadow.camera.left = -18;
    keyLight.shadow.camera.right = 18;
    keyLight.shadow.camera.top = 18;
    keyLight.shadow.camera.bottom = -18;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.72);
    rimLight.position.set(-14, 12, -16);
    scene.add(rimLight);

    const hazardPointLight = new THREE.PointLight(0xef4444, 0, 16, 1.6);
    hazardPointLight.position.set(1.75, 2.2, -1.75);
    scene.add(hazardPointLight);

    // ─── Ground, Textured Asphalt Roads, Curbs & Modern City Blocks ───
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140),
      new THREE.MeshStandardMaterial({ color: 0x0c1526, roughness: 0.94, metalness: 0.04 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.03;
    ground.receiveShadow = true;
    scene.add(ground);

    const roadMat = new THREE.MeshStandardMaterial({
      map: asphalt.map,
      roughnessMap: asphalt.roughnessMap,
      roughness: 0.78,
      metalness: 0.14,
    });
    const roadNS = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.06, 68), roadMat);
    roadNS.position.y = 0.0;
    roadNS.receiveShadow = true;
    const roadEW = new THREE.Mesh(new THREE.BoxGeometry(68, 0.06, 7.6), roadMat);
    roadEW.position.y = 0.006;
    roadEW.receiveShadow = true;
    scene.add(roadNS, roadEW);

    // Smooth dark junction center pad (subtle wet reflection)
    const centerPad = new THREE.Mesh(
      new THREE.PlaneGeometry(7.6, 7.6),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.25 })
    );
    centerPad.rotation.x = -Math.PI / 2;
    centerPad.position.y = 0.038;
    centerPad.receiveShadow = true;
    scene.add(centerPad);

    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      roughness: 0.84,
      metalness: 0.08,
    });
    const curbRimMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.72,
      metalness: 0.18,
    });
    const roofTrimMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.4,
      metalness: 0.7,
    });

    const buildingSpecs: Array<{
      cx: number;
      cz: number;
      bw: number;
      bd: number;
      bh: number;
      tex: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture };
      accent: number;
    }> = [
      { cx: -9.8, cz: -9.8, bw: 5.2, bd: 5.2, bh: 7.4, tex: bldgTexA, accent: 0x38bdf8 },
      { cx: 9.8, cz: -9.8, bw: 5.4, bd: 4.8, bh: 9.2, tex: bldgTexB, accent: 0x10b981 },
      { cx: -9.8, cz: 9.8, bw: 4.8, bd: 4.8, bh: 5.8, tex: bldgTexC, accent: 0xf59e0b },
      { cx: 9.8, cz: 9.8, bw: 5.2, bd: 5.2, bh: 6.8, tex: bldgTexA, accent: 0x38bdf8 },
    ];

    const buildingEmissiveMats: THREE.MeshStandardMaterial[] = [];

    buildingSpecs.forEach(({ cx, cz, bw, bd, bh, tex, accent }) => {
      const plaza = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.22, 11.6), sidewalkMat);
      plaza.position.set(cx, 0.09, cz);
      plaza.receiveShadow = true;
      scene.add(plaza);

      // Subtle beveled curb edge
      const curb = new THREE.Mesh(new THREE.BoxGeometry(11.75, 0.08, 11.75), curbRimMat);
      curb.position.set(cx, 0.02, cz);
      scene.add(curb);

      const bMat = new THREE.MeshStandardMaterial({
        map: tex.map,
        emissiveMap: tex.emissiveMap,
        emissive: 0xffffff,
        emissiveIntensity: 0.9,
        roughness: 0.48,
        metalness: 0.35,
      });
      buildingEmissiveMats.push(bMat);

      const bx = cx + (cx > 0 ? 2.4 : -2.4);
      const bz = cz + (cz > 0 ? 2.4 : -2.4);
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bMat);
      bldg.position.set(bx, 0.2 + bh / 2, bz);
      bldg.castShadow = true;
      bldg.receiveShadow = true;
      scene.add(bldg);

      // Stepped crown & glowing skyline edge strip
      const crown = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.72, 0.9, bd * 0.72), roofTrimMat);
      crown.position.set(bx, 0.2 + bh + 0.45, bz);
      crown.castShadow = true;
      scene.add(crown);

      const skyStrip = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.08, 0.14, bd + 0.08),
        new THREE.MeshStandardMaterial({
          color: accent,
          emissive: accent,
          emissiveIntensity: 1.8,
        })
      );
      skyStrip.position.set(bx, 0.2 + bh - 0.15, bz);
      scene.add(skyStrip);
    });

    // Distant silhouette skyline towers for depth
    const farMat = new THREE.MeshStandardMaterial({
      color: 0x0f1a2f,
      roughness: 0.75,
      metalness: 0.25,
    });
    const farTowers: Array<[number, number, number, number, number]> = [
      [-24, -22, 6, 15, 6],
      [-14, -28, 7, 20, 6],
      [12, -28, 6, 18, 6],
      [25, -20, 7, 14, 7],
      [-26, 16, 6, 12, 6],
      [24, 18, 6, 14, 6],
      [0, -34, 8, 22, 7],
      [-28, -4, 5, 11, 8],
    ];
    farTowers.forEach(([fx, fz, fw, fh, fd]) => {
      const t = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, fd), farMat);
      t.position.set(fx, fh / 2 - 0.05, fz);
      scene.add(t);
    });

    // Corner Trees (with material refs for live seasonal foliage swap)
    const treeCrownMats: THREE.MeshStandardMaterial[] = [];
    scene.add(
      createTreeGroup(1.05, treeCrownMats).translateX(-6.0).translateZ(-9.4),
      createTreeGroup(0.95, treeCrownMats).translateX(6.1).translateZ(-9.1),
      createTreeGroup(1.0, treeCrownMats).translateX(-9.2).translateZ(6.0),
      createTreeGroup(0.9, treeCrownMats).translateX(9.0).translateZ(5.9)
    );

    // ─── Seasonal Weather Particle Systems (Rain streaks, Snowflakes, Falling Leaves) ───
    const rainCount = 420;
    const rainVerts = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i += 1) {
      const rx = (Math.random() - 0.5) * 38;
      const ry = Math.random() * 20;
      const rz = (Math.random() - 0.5) * 38;
      rainVerts[i * 6] = rx;
      rainVerts[i * 6 + 1] = ry;
      rainVerts[i * 6 + 2] = rz;
      rainVerts[i * 6 + 3] = rx - 0.14;
      rainVerts[i * 6 + 4] = ry - 1.15;
      rainVerts[i * 6 + 5] = rz;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainVerts, 3));
    const rainLines = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.45 })
    );
    scene.add(rainLines);

    const snowCount = 320;
    const snowPositions = new Float32Array(snowCount * 3);
    const snowPhases = new Float32Array(snowCount);
    for (let i = 0; i < snowCount; i += 1) {
      snowPositions[i * 3] = (Math.random() - 0.5) * 38;
      snowPositions[i * 3 + 1] = Math.random() * 20;
      snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 38;
      snowPhases[i] = Math.random() * Math.PI * 2;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
    const snowPoints = new THREE.Points(
      snowGeo,
      new THREE.PointsMaterial({ color: 0xf8fafc, size: 0.22, transparent: true, opacity: 0.9 })
    );
    scene.add(snowPoints);

    const leafCount = 95;
    const leafPositions = new Float32Array(leafCount * 3);
    const leafPhases = new Float32Array(leafCount);
    for (let i = 0; i < leafCount; i += 1) {
      leafPositions[i * 3] = (Math.random() - 0.5) * 30;
      leafPositions[i * 3 + 1] = Math.random() * 14 + 0.5;
      leafPositions[i * 3 + 2] = (Math.random() - 0.5) * 30;
      leafPhases[i] = Math.random() * Math.PI * 2;
    }
    const leafGeo = new THREE.BufferGeometry();
    leafGeo.setAttribute('position', new THREE.BufferAttribute(leafPositions, 3));
    const leafPoints = new THREE.Points(
      leafGeo,
      new THREE.PointsMaterial({ color: 0xd97706, size: 0.32, transparent: true, opacity: 0.92 })
    );
    scene.add(leafPoints);

    // Subtle snow blanket layer over ground (only visible in Winter)
    const winterSnowBlanket = new THREE.Mesh(
      new THREE.PlaneGeometry(130, 130),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.88, metalness: 0.04 })
    );
    winterSnowBlanket.rotation.x = -Math.PI / 2;
    winterSnowBlanket.position.y = -0.015;
    winterSnowBlanket.receiveShadow = true;
    winterSnowBlanket.visible = false;
    scene.add(winterSnowBlanket);

    // Streetlamps illuminating crosswalks
    const lampBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff7ed,
      emissive: 0xfde68a,
      emissiveIntensity: 2.6,
    });
    const lampCoords: Array<[number, number, number]> = [
      [-4.6, 4.6, Math.PI * 0.75],
      [4.6, 4.6, -Math.PI * 0.75],
      [4.6, -4.6, -Math.PI * 0.25],
    ];
    const streetLampLights: THREE.PointLight[] = [];
    lampCoords.forEach(([lx, lz, lrot]) => {
      const lamp = createStreetLampGroup(lx, lz, lrot, lampBulbMat);
      scene.add(lamp.group);
      const pl = new THREE.PointLight(0xffedd5, 11, 16, 1.8);
      pl.position.copy(lamp.lightPos);
      scene.add(pl);
      streetLampLights.push(pl);
    });

    // Traffic Signal Mast (NE & SW corners) with dynamic red/amber/green lights
    const signalNsGreen = new THREE.MeshStandardMaterial({ color: 0x064e3b, emissive: 0x10b981, emissiveIntensity: 0.2 });
    const signalNsAmber = new THREE.MeshStandardMaterial({ color: 0x78350f, emissive: 0xf59e0b, emissiveIntensity: 0.2 });
    const signalNsRed = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xef4444, emissiveIntensity: 2.2 });

    const createSignalHead = (x: number, z: number, rotY: number) => {
      const sg = new THREE.Group();
      sg.position.set(x, 0.2, z);
      sg.rotation.y = rotY;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 8), roofTrimMat);
      post.position.y = 1.8;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.96, 0.26), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }));
      box.position.y = 3.55;
      const rLens = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), signalNsRed);
      rLens.position.set(0, 3.82, 0.13);
      const aLens = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), signalNsAmber);
      aLens.position.set(0, 3.55, 0.13);
      const gLens = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), signalNsGreen);
      gLens.position.set(0, 3.28, 0.13);
      sg.add(post, box, rLens, aLens, gLens);
      scene.add(sg);
    };
    createSignalHead(4.45, -4.45, 0);
    createSignalHead(-4.45, 4.45, Math.PI);

    // Zebra crosswalk stripes (offset slightly to prevent Z-fighting)
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.72,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    for (let i = -3; i <= 3; i += 1) {
      const sN = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.02, 1.9), stripeMat);
      sN.position.set(i * 0.98, 0.044, -4.65);
      const sS = sN.clone();
      sS.position.z = 4.65;
      const sE = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.02, 0.54), stripeMat);
      sE.position.set(4.65, 0.044, i * 0.98);
      const sW = sE.clone();
      sW.position.x = -4.65;
      scene.add(sN, sS, sE, sW);
    }

    // Center amber lane dashes
    const dashMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.6,
      emissive: 0xb45309,
      emissiveIntensity: 0.35,
    });
    for (let d = 7.4; d <= 28; d += 3.2) {
      [-d, d].forEach((pos) => {
        const dNS = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.02, 1.65), dashMat);
        dNS.position.set(0, 0.044, pos);
        const dEW = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.02, 0.15), dashMat);
        dEW.position.set(pos, 0.044, 0);
        scene.add(dNS, dEW);
      });
    }

    // ─── Hero Roadside Optical Sensor Gantry + Spinning LiDAR + PA Speaker ───
    const gantry = new THREE.Group();
    gantry.position.set(-5.0, 0.2, -5.0);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.88 });
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.38, metalness: 0.62 });

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 0.55, 16), curbRimMat);
    plinth.position.y = 0.275;
    plinth.castShadow = true;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 6.4, 16), poleMat);
    pole.position.y = 3.65;
    pole.castShadow = true;
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.04, 10, 24),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 2.2 })
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 5.9;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 3.6), poleMat);
    arm.position.set(1.05, 5.95, 1.05);
    arm.rotation.y = Math.PI / 4;
    arm.castShadow = true;

    // Solar micro-panel perched above mast
    const solarPanel = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.06, 0.75),
      new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.18, metalness: 0.8 })
    );
    solarPanel.position.set(0, 7.0, 0);
    solarPanel.rotation.x = 0.28;
    gantry.add(plinth, pole, collar, arm, solarPanel);

    // Dual optical camera pod
    const cameraUnit = new THREE.Group();
    cameraUnit.position.set(2.05, 5.6, 2.05);
    cameraUnit.lookAt(1.5, 0.5, 1.5);
    const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 1.12), housingMat);
    camBody.castShadow = true;
    const lensRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.23, 0.28, 20),
      poleMat
    );
    lensRing.rotation.x = Math.PI / 2;
    lensRing.position.z = 0.6;
    const lensGlass = new THREE.Mesh(
      new THREE.CircleGeometry(0.17, 20),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 2.4,
        roughness: 0.06,
      })
    );
    lensGlass.position.z = 0.75;
    cameraUnit.add(camBody, lensRing, lensGlass);
    gantry.add(cameraUnit);

    // Spinning LiDAR dome perched atop camera pod
    const lidarSpinner = new THREE.Group();
    lidarSpinner.position.set(2.05, 6.26, 2.05);
    const lidarBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.22, 18), housingMat);
    const lidarEye = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.1, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 2.4 })
    );
    lidarEye.position.y = 0.04;
    lidarSpinner.add(lidarBase, lidarEye);
    gantry.add(lidarSpinner);

    // PA Horn Speaker
    const speaker = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 0.58, 18, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xb45309,
        emissiveIntensity: 0.4,
        roughness: 0.35,
        metalness: 0.5,
        side: THREE.DoubleSide,
      })
    );
    speaker.position.set(1.05, 5.05, 1.05);
    speaker.rotation.set(Math.PI / 3, 0, -Math.PI / 4);
    gantry.add(speaker);
    scene.add(gantry);

    // Wide-angle holographic camera vision cone
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.11,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const scanCone = new THREE.Mesh(new THREE.ConeGeometry(5.9, 9.2, 32, 1, true), coneMat);
    scanCone.position.set(-0.9, 3.05, -0.9);
    scanCone.lookAt(1.0, -0.8, 1.0);
    scanCone.rotateX(-Math.PI / 2);
    scene.add(scanCone);

    // Rotating subtle ground LiDAR radar sweep ring
    const radarRing = new THREE.Mesh(
      new THREE.RingGeometry(1.0, 1.12, 48),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    radarRing.rotation.x = -Math.PI / 2;
    radarRing.position.set(0, 0.055, 0);
    scene.add(radarRing);

    // Acoustic wave rings radiating from PA speaker
    const waveRings: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i += 1) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.75, 0.05, 12, 36),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0 })
      );
      ring.position.set(-3.95, 5.05, -3.95);
      ring.rotation.x = Math.PI / 2;
      scene.add(ring);
      waveRings.push(ring);
    }

    // Dramatic Multi-Layer Conflict Zone Beacon
    const conflictRingMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const conflictRing = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.9, 44), conflictRingMat);
    conflictRing.rotation.x = -Math.PI / 2;
    conflictRing.position.set(1.75, 0.09, -1.75);

    const conflictDiskMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const conflictDisk = new THREE.Mesh(new THREE.CircleGeometry(1.45, 36), conflictDiskMat);
    conflictDisk.rotation.x = -Math.PI / 2;
    conflictDisk.position.set(1.75, 0.08, -1.75);

    const hazardPillarMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const hazardPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.38, 1.62, 5.2, 32, 1, true),
      hazardPillarMat
    );
    hazardPillar.position.set(1.75, 2.6, -1.75);
    scene.add(conflictRing, conflictDisk, hazardPillar);

    // Blind-spot occlusion shadow wedge
    const blindWedgeGeo = new THREE.ConeGeometry(4.4, 8.8, 3);
    blindWedgeGeo.rotateX(Math.PI / 2);
    const blindWedgeMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const blindWedge = new THREE.Mesh(blindWedgeGeo, blindWedgeMat);
    blindWedge.scale.set(0.68, 0.08, 1);
    blindWedge.position.set(-0.2, 0.14, 2.2);
    scene.add(blindWedge);

    // Glowing Trajectory Ribbons
    const egoTrail = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.LineCurve3(new THREE.Vector3(1.75, 0.12, 15), new THREE.Vector3(1.75, 0.12, -13)),
        12,
        0.09,
        8,
        false
      ),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 })
    );
    const crossTrail = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.LineCurve3(new THREE.Vector3(15, 0.12, -1.75), new THREE.Vector3(-13, 0.12, -1.75)),
        12,
        0.09,
        8,
        false
      ),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.7 })
    );
    scene.add(egoTrail, crossTrail);

    // Sculpted Composite Ego Actors
    const egoCar = createSleekCarGroup(0x0284c7, 0x38bdf8, shadowTex, beamTex);
    egoCar.group.rotation.y = Math.PI;
    const egoEvCar = createSleekCarGroup(0x0d9488, 0x10b981, shadowTex, beamTex, { isEv: true });
    egoEvCar.group.rotation.y = Math.PI;
    const egoScooter = createScooterGroup(0x10b981, shadowTex, beamTex);
    egoScooter.group.rotation.y = Math.PI;
    const egoEvBus = createModernBusGroup(0x0f766e, 0x10b981, shadowTex, beamTex, true);
    egoEvBus.group.rotation.y = Math.PI;

    const egoMap: Record<VehicleProfileId, VehicleRig> = {
      car: egoCar,
      ev_car: egoEvCar,
      ev_scooter: egoScooter,
      ev_bus: egoEvBus,
    };

    const crossVehicle = createSleekCarGroup(0xd97706, 0xef4444, shadowTex, beamTex);
    crossVehicle.group.rotation.y = -Math.PI / 2;
    const leadVehicle = createSleekCarGroup(0x64748b, 0xf59e0b, shadowTex, beamTex);
    leadVehicle.group.rotation.y = Math.PI;
    const cityBus = createModernBusGroup(0x334155, 0x38bdf8, shadowTex, beamTex, false);
    cityBus.group.rotation.y = 0;
    const pedestrian = createPedestrianGroup(shadowTex);

    // ─── Highway Hazard Props (Safety Cones, Barricade & Warning Triangle) ───
    const highwayHazardGroup = new THREE.Group();
    const coneOrangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
    const coneWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xe2e8f0, emissiveIntensity: 0.35, roughness: 0.35 });
    const beaconRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.4 });
    const createTrafficCone = (cx: number, cz: number) => {
      const c = new THREE.Group();
      c.position.set(cx, 0.04, cz);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.46), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 }));
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.68, 12), coneOrangeMat);
      body.position.y = 0.36;
      body.castShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.13, 12), coneWhiteMat);
      band.position.y = 0.38;
      c.add(base, body, band);
      return c;
    };
    highwayHazardGroup.add(
      createTrafficCone(0.85, 1.35),
      createTrafficCone(1.75, 0.45),
      createTrafficCone(2.65, -0.45)
    );
    const barricadeBeam = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.38, 0.18),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.48 })
    );
    barricadeBeam.position.set(1.75, 0.68, -2.5);
    barricadeBeam.rotation.z = 0.06;
    barricadeBeam.castShadow = true;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), coneWhiteMat);
    legL.position.set(0.65, 0.45, -2.5);
    const legR = legL.clone();
    legR.position.x = 2.85;
    const warnBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), beaconRedMat);
    warnBeacon.position.set(1.75, 1.18, -2.5);
    const debrisBracket = createCornerBrackets(3.1, 1.5, 4.4, 0xf59e0b);
    debrisBracket.lines.position.set(1.75, 0, -0.6);
    highwayHazardGroup.add(barricadeBeam, legL, legR, warnBeacon, debrisBracket.lines);
    highwayHazardGroup.visible = false;

    const warningTriangleGroup = new THREE.Group();
    const triMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 0.72, 3),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.0, roughness: 0.3 })
    );
    triMesh.position.set(1.75, 0.38, 0.35);
    warningTriangleGroup.add(triMesh, createTrafficCone(1.15, 0.35), createTrafficCone(2.35, 0.35));
    warningTriangleGroup.visible = false;

    // ─── Narrow Street Walls Group ───
    const narrowWallsGroup = new THREE.Group();
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88 });
    const shutterMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.35 });
    const wallL = new THREE.Mesh(new THREE.BoxGeometry(1.8, 5.4, 30), brickMat);
    wallL.position.set(-3.35, 2.7, 0);
    wallL.castShadow = true;
    wallL.receiveShadow = true;
    const wallR = new THREE.Mesh(new THREE.BoxGeometry(1.8, 5.0, 30), brickMat);
    wallR.position.set(3.55, 2.5, 0);
    wallR.castShadow = true;
    wallR.receiveShadow = true;
    const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.25, 30), shutterMat);
    stripL.position.set(-2.45, 0.14, 0);
    const stripR = stripL.clone();
    stripR.position.x = 2.65;
    narrowWallsGroup.add(wallL, wallR, stripL, stripR);
    narrowWallsGroup.visible = false;

    // ─── Mountain Cliff & Guardrail Group ───
    const mountainGroup = new THREE.Group();
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x3f4756, roughness: 0.92, flatShading: true });
    const rockPeakA = new THREE.Mesh(new THREE.ConeGeometry(8.5, 16, 7), rockMat);
    rockPeakA.position.set(-9.5, 7.6, -4.5);
    rockPeakA.castShadow = true;
    const rockPeakB = new THREE.Mesh(new THREE.ConeGeometry(6.8, 12.5, 6), rockMat);
    rockPeakB.position.set(-8.6, 6.0, 6.5);
    const rockPeakC = new THREE.Mesh(new THREE.ConeGeometry(7.2, 11.2, 7), rockMat);
    rockPeakC.position.set(-1.5, 5.2, -11.5);
    const guardRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.45, 26),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.38, metalness: 0.8 })
    );
    guardRail.position.set(3.6, 0.65, 0);
    const railStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.12, 26),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.4 })
    );
    railStripe.position.set(3.6, 0.65, 0);
    mountainGroup.add(rockPeakA, rockPeakB, rockPeakC, guardRail, railStripe);
    mountainGroup.visible = false;

    // ─── Landslide Boulder Pile Group ───
    const boulderGroup = new THREE.Group();
    const boulderMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.95, flatShading: true });
    (
      [
        [1.1, 0.65, -2.2, 0.72],
        [2.2, 0.55, -1.8, 0.58],
        [1.65, 0.85, -2.9, 0.85],
        [0.45, 0.35, -1.4, 0.4],
      ] as Array<[number, number, number, number]>
    ).forEach(([bx, by, bz, r]) => {
      const b = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), boulderMat);
      b.position.set(bx, by, bz);
      b.rotation.set(bx, bz, by);
      b.castShadow = true;
      boulderGroup.add(b);
    });
    const boulderBracket = createCornerBrackets(3.2, 1.9, 3.0, 0xef4444);
    boulderBracket.lines.position.set(1.5, 0, -2.1);
    boulderGroup.add(boulderBracket.lines);
    boulderGroup.visible = false;

    // ─── Composite Animal Crossing Group ───
    const animalGroup = new THREE.Group();
    const hideMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.85 });
    const spotMat = new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.88 });
    const cowBody = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.68, 1.55), hideMat);
    cowBody.position.y = 0.95;
    cowBody.castShadow = true;
    const cowPatch = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.42, 0.6), spotMat);
    cowPatch.position.set(0, 1.0, -0.2);
    const cowHead = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 0.52), hideMat);
    cowHead.position.set(0, 1.25, 0.98);
    const cowLegs: THREE.Mesh[] = [];
    (
      [
        [-0.24, 0.52],
        [0.24, 0.52],
        [-0.24, -0.52],
        [0.24, -0.52],
      ] as Array<[number, number]>
    ).forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.72, 8), spotMat);
      leg.position.set(lx, 0.36, lz);
      leg.castShadow = true;
      animalGroup.add(leg);
      cowLegs.push(leg);
    });
    const animalBracket = createCornerBrackets(1.2, 1.7, 2.3, 0xef4444);
    animalGroup.add(cowBody, cowPatch, cowHead, animalBracket.lines);
    animalGroup.visible = false;

    // ─── Flooded Waterlog Zone Group ───
    const floodGroup = new THREE.Group();
    const waterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 13.5),
      new THREE.MeshPhysicalMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.52,
        roughness: 0.12,
        metalness: 0.45,
        clearcoat: 1.0,
      })
    );
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.set(0, 0.065, -0.5);
    const depthPostL = createTrafficCone(-2.9, 5.2);
    const depthPostR = createTrafficCone(2.9, 5.2);
    const floodBracket = createCornerBrackets(7.0, 0.65, 13.0, 0x38bdf8);
    floodBracket.lines.position.set(0, 0.02, -0.5);
    floodGroup.add(waterMesh, depthPostL, depthPostR, floodBracket.lines);
    floodGroup.visible = false;

    // ─── Railway Level Crossing Gate Group ───
    const railGateGroup = new THREE.Group();
    const gatePostMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.75 });
    const railLampMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 3.0 });
    const gatePost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.2, 10), gatePostMat);
    gatePost.position.set(-3.4, 1.6, -1.6);
    const boomArm = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.16, 0.16),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
    );
    boomArm.position.set(0.2, 1.35, -1.6);
    for (let s = -2.6; s <= 3.0; s += 1.4) {
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.18, 0.18),
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.5 })
      );
      band.position.set(s, 1.35, -1.6);
      railGateGroup.add(band);
    }
    const rLampL = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), railLampMat);
    rLampL.position.set(-3.1, 2.75, -1.4);
    const rLampR = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), railLampMat);
    rLampR.position.set(-3.7, 2.75, -1.4);
    const trackSteelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.9 });
    const rail1 = new THREE.Mesh(new THREE.BoxGeometry(36, 0.08, 0.14), trackSteelMat);
    rail1.position.set(0, 0.06, -3.2);
    const rail2 = rail1.clone();
    rail2.position.z = -4.6;
    railGateGroup.add(gatePost, boomArm, rLampL, rLampR, rail1, rail2);
    railGateGroup.visible = false;

    scene.add(
      egoCar.group,
      egoEvCar.group,
      egoScooter.group,
      egoEvBus.group,
      crossVehicle.group,
      leadVehicle.group,
      cityBus.group,
      pedestrian.group,
      highwayHazardGroup,
      warningTriangleGroup,
      narrowWallsGroup,
      mountainGroup,
      boulderGroup,
      animalGroup,
      floodGroup,
      railGateGroup
    );

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let prevNow = performance.now();
    let lastUiSync = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const animate = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;

      const scen = scenarioRef.current;
      const stage = stageRef.current;
      const mood = lightingMoodRef.current;
      const activeSeasonId = seasonRef.current;
      const seasonCfg = SEASON_CONFIGS.find((s) => s.id === activeSeasonId) ?? SEASON_CONFIGS[0];
      const inStageTab = panelTabRef.current === 'stages';
      const activeProfileId = vehicleProfileRef.current;
      const profileCfg = VEHICLE_PROFILES.find((v) => v.id === activeProfileId) ?? VEHICLE_PROFILES[1];

      // Smooth Lighting Mood + Season atmosphere adaptation
      const targetBg =
        activeSeasonId === 'winter' && mood === 'day'
          ? 0x94a3b8
          : mood === 'day'
          ? 0x6488b4
          : activeSeasonId === 'autumn' && mood === 'dusk'
          ? 0x2a1c19
          : activeSeasonId === 'monsoon' && mood === 'dusk'
          ? 0x0b1726
          : mood === 'night'
          ? 0x050912
          : 0x0b162a;
      const targetFog =
        activeSeasonId === 'winter'
          ? mood === 'night'
            ? 0x1e293b
            : 0x64748b
          : activeSeasonId === 'autumn' && mood !== 'night'
          ? mood === 'day'
            ? 0xb48c6a
            : 0x3b261f
          : mood === 'day'
          ? 0x7b9cc4
          : mood === 'night'
          ? 0x070d1c
          : 0x13223d;
      (scene.background as THREE.Color).lerp(new THREE.Color(targetBg), isSoftwareGl ? 1 : dt * 4);
      fog.color.lerp(new THREE.Color(targetFog), isSoftwareGl ? 1 : dt * 4);
      fog.density = seasonCfg.fogDensity;
      skyDome.visible = mood !== 'day' && activeSeasonId !== 'winter';

      // Road grip surface & seasonal foliage/ground updates
      roadMat.roughness = seasonCfg.roadRoughness;
      roadMat.metalness = seasonCfg.roadMetalness;
      sidewalkMat.color.setHex(seasonCfg.plazaHex);
      (ground.material as THREE.MeshStandardMaterial).color.setHex(seasonCfg.groundHex);
      winterSnowBlanket.visible = activeSeasonId === 'winter';
      treeCrownMats.forEach((m, idx) => {
        m.color.setHex(seasonCfg.leafColors[idx % seasonCfg.leafColors.length]);
      });

      // Animate seasonal weather particles
      rainLines.visible = activeSeasonId === 'monsoon';
      if (rainLines.visible) {
        const attr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        const dropSpeed = dt * 24;
        for (let i = 0; i < rainCount; i += 1) {
          let y = arr[i * 6 + 1] - dropSpeed;
          if (y < 0.1) y = 19 + Math.random() * 2;
          arr[i * 6 + 1] = y;
          arr[i * 6 + 4] = y - 1.15;
        }
        attr.needsUpdate = true;
      }

      snowPoints.visible = activeSeasonId === 'winter';
      if (snowPoints.visible) {
        const attr = snowGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        for (let i = 0; i < snowCount; i += 1) {
          let y = arr[i * 3 + 1] - dt * 2.4;
          arr[i * 3] += Math.sin(now * 0.001 + snowPhases[i]) * dt * 0.7;
          if (y < 0.1) y = 19;
          arr[i * 3 + 1] = y;
        }
        attr.needsUpdate = true;
      }

      leafPoints.visible = activeSeasonId === 'autumn';
      if (leafPoints.visible) {
        const attr = leafGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        for (let i = 0; i < leafCount; i += 1) {
          let y = arr[i * 3 + 1] - dt * 1.65;
          arr[i * 3] += Math.sin(now * 0.0018 + leafPhases[i]) * dt * 1.3;
          arr[i * 3 + 2] += Math.cos(now * 0.0013 + leafPhases[i]) * dt * 0.8;
          if (y < 0.15) y = 13 + Math.random() * 2;
          arr[i * 3 + 1] = y;
        }
        attr.needsUpdate = true;
      }

      const lampMult = mood === 'day' ? 0 : mood === 'night' ? 1.5 : 1.0;
      keyLight.intensity =
        activeSeasonId === 'monsoon'
          ? mood === 'day'
            ? 1.6
            : 0.9
          : mood === 'day'
          ? 2.4
          : mood === 'night'
          ? 0.55
          : 1.55;
      keyLight.color.setHex(
        activeSeasonId === 'autumn' && mood === 'day'
          ? 0xfde68a
          : mood === 'day'
          ? 0xffffff
          : mood === 'night'
          ? 0x93c5fd
          : 0xffedd5
      );
      hemiLight.intensity = mood === 'day' ? 1.35 : mood === 'night' ? 0.48 : 0.95;
      renderer.toneMappingExposure = mood === 'day' ? 1.08 : mood === 'night' ? 1.35 : 1.22;
      lampBulbMat.emissiveIntensity = mood === 'day' ? 0.1 : 2.6;
      streetLampLights.forEach((pl) => {
        pl.intensity = 11 * lampMult;
      });
      buildingEmissiveMats.forEach((m) => {
        m.emissiveIntensity = mood === 'day' ? 0.08 : mood === 'night' ? 1.3 : 0.9;
      });

      // Spin LiDAR dome & pulse ground radar sweep
      lidarSpinner.rotation.y += dt * 4.5;
      const sweep = (now * 0.00055) % 1;
      const radarScale = 1 + sweep * 13.5;
      radarRing.scale.set(radarScale, radarScale, 1);
      (radarRing.material as THREE.MeshBasicMaterial).opacity = (1 - sweep) * 0.28;

      // Active ego vehicle profile
      (Object.keys(egoMap) as VehicleProfileId[]).forEach((pid) => {
        egoMap[pid].group.visible = pid === activeProfileId;
      });
      const egoVehicle = egoMap[activeProfileId];

      if (playingRef.current) {
        const pace = (scen === 'safe' ? 0.11 : 0.145) * profileCfg.speedLimitFactor;
        simTimeRef.current = (simTimeRef.current + dt * pace) % 1;
        // Spin wheels visibly
        const spin = dt * 8.5 * profileCfg.speedLimitFactor;
        egoVehicle.wheels.forEach((w) => { w.rotation.x += spin; });
        crossVehicle.wheels.forEach((w) => { w.rotation.x += spin; });
        leadVehicle.wheels.forEach((w) => { w.rotation.x += spin * 0.5; });
        cityBus.wheels.forEach((w) => { w.rotation.x += spin * 0.7; });
      }

      const t = simTimeRef.current;

      crossVehicle.group.visible = false;
      leadVehicle.group.visible = false;
      cityBus.group.visible = false;
      pedestrian.group.visible = false;
      highwayHazardGroup.visible = false;
      warningTriangleGroup.visible = false;
      narrowWallsGroup.visible = false;
      mountainGroup.visible = false;
      boulderGroup.visible = false;
      animalGroup.visible = false;
      floodGroup.visible = false;
      railGateGroup.visible = false;
      blindWedgeMat.opacity = 0;
      crossTrail.visible = false;

      let riskLevel: DemoRiskLevel = 'safe';
      let ttcSeconds: number | null = null;
      let distMeters = 24;
      let egoSpeed = 46;
      let detectedObjects = 2;
      let conflictX = 1.75;
      let conflictZ = -1.75;
      let conflictLabel = 'Clear corridor';
      let actionText = 'Maintain safe speed';
      let brakeIntensity = 0.85;
      let leadBrakeIntensity = 0.85;

      if (scen === 'tbone') {
        crossVehicle.group.visible = true;
        cityBus.group.visible = true;
        crossTrail.visible = true;
        const egoZ = 14.5 - t * 27;
        const crossX = 14.5 - t * 27;
        const busZ = -16 + t * 30;
        egoVehicle.group.position.set(1.75, 0, egoZ);
        crossVehicle.group.position.set(crossX, 0, -1.75);
        crossVehicle.group.rotation.y = -Math.PI / 2;
        cityBus.group.position.set(-1.75, 0, busZ);

        distMeters = Math.hypot(egoZ + 1.75, crossX - 1.75);
        egoSpeed = 54;
        detectedObjects = 3;
        conflictX = 1.75;
        conflictZ = -1.75;
        if (egoZ > -1.75 && distMeters < 14.5) {
          ttcSeconds = Math.max(0.5, (distMeters / 10.5) * seasonCfg.gripFactor);
          if (ttcSeconds < 1.8 + seasonCfg.ttcWarnBoost * 0.4) {
            riskLevel = 'critical';
            conflictLabel = 'Cross-traffic impact risk';
            actionText =
              activeSeasonId === 'winter' || activeSeasonId === 'monsoon'
                ? `${seasonCfg.label} surface — brake much earlier`
                : 'Brake now & yield to right';
            brakeIntensity = 3.8;
          } else {
            riskLevel = 'caution';
            conflictLabel = 'Converging vehicles';
            actionText = 'Slow down approaching junction';
            brakeIntensity = 2.2;
          }
        }
      } else if (scen === 'blindspot') {
        cityBus.group.visible = true;
        crossVehicle.group.visible = true;
        crossTrail.visible = true;
        const busZ = 0.8;
        const egoZ = 14.2 - t * 24.5;
        const emergeX = -6.8 + t * 14.5;
        cityBus.group.position.set(-1.85, 0, busZ);
        egoVehicle.group.position.set(1.75, 0, egoZ);
        crossVehicle.group.position.set(emergeX, 0, -1.75);
        crossVehicle.group.rotation.y = Math.PI / 2;
        blindWedge.position.set(-0.1, 0.14, 1.5);
        blindWedgeMat.opacity = 0.24;

        distMeters = Math.hypot(egoZ + 1.75, emergeX - 1.75);
        egoSpeed = 42;
        detectedObjects = 3;
        conflictX = 1.75;
        conflictZ = -1.75;
        if (egoZ > -2.5 && emergeX < 2.2 && distMeters < 13.5) {
          ttcSeconds = Math.max(0.7, distMeters / 7.8);
          riskLevel = ttcSeconds < 1.5 ? 'critical' : 'caution';
          conflictLabel = 'Blind-spot vehicle emerging';
          actionText = 'Ease off throttle & scan left';
          brakeIntensity = 2.8;
        }
      } else if (scen === 'pedestrian') {
        pedestrian.group.visible = true;
        const egoZ = 17 - t * 20;
        const pedX = -4.2 + t * 8.4;
        egoVehicle.group.position.set(1.75, 0, egoZ);
        pedestrian.group.position.set(pedX, 0, 4.65);
        pedestrian.group.rotation.y = Math.PI / 2;
        const swing = Math.sin(now * 0.011) * 0.45;
        pedestrian.leftLeg.rotation.x = swing;
        pedestrian.rightLeg.rotation.x = -swing;
        pedestrian.leftArm.rotation.x = -swing * 0.7;
        pedestrian.rightArm.rotation.x = swing * 0.7;

        distMeters = Math.hypot(egoZ - 4.65, pedX - 1.75);
        egoSpeed = 44;
        detectedObjects = 2;
        conflictX = 1.75;
        conflictZ = 4.65;
        if (egoZ > 4.2 && distMeters < 12.2) {
          ttcSeconds = Math.max(0.6, (egoZ - 4.65) / 7.5);
          if (ttcSeconds < 1.9) {
            riskLevel = 'critical';
            conflictLabel = 'Pedestrian on crosswalk';
            actionText = 'Emergency brake for crosswalk';
            brakeIntensity = 3.8;
          } else {
            riskLevel = 'caution';
            conflictLabel = 'Pedestrian nearing lane';
            actionText = 'Prepare to stop at zebra line';
            brakeIntensity = 2.2;
          }
        }
      } else if (scen === 'tailgate') {
        leadVehicle.group.visible = true;
        const leadZ = 6.2 - Math.min(1, t * 1.1) * 9.5;
        const egoZ = 16.0 - t * 17.5;
        leadVehicle.group.position.set(1.75, 0, leadZ);
        egoVehicle.group.position.set(1.75, 0, egoZ);

        const gap = Math.max(0.4, egoZ - leadZ - 3.6);
        distMeters = gap;
        egoSpeed = 62;
        detectedObjects = 2;
        conflictX = 1.75;
        conflictZ = leadZ + 2.0;
        leadBrakeIntensity = 4.0;
        if (gap < 9.5) {
          ttcSeconds = Math.max(0.5, gap / 6.2);
          riskLevel = gap < 4.5 ? 'critical' : 'caution';
          conflictLabel = 'Closing following gap';
          actionText = 'Brake hard — lead car stopped';
          brakeIntensity = 3.5;
        }
      } else if (scen === 'hw_cutin') {
        crossVehicle.group.visible = true;
        const egoZ = 16.5 - t * 26;
        const cutProgress = Math.max(0, Math.min(1, (t - 0.16) / 0.45));
        const smoothCut = cutProgress * cutProgress * (3 - 2 * cutProgress);
        const cutX = -1.75 + smoothCut * 3.5;
        const cutZ = 13.0 - t * 24;
        egoVehicle.group.position.set(1.75, 0, egoZ);
        crossVehicle.group.position.set(cutX, 0, cutZ);
        crossVehicle.group.rotation.y = Math.PI - (cutProgress > 0 && cutProgress < 1 ? 0.34 : 0);

        const gap = Math.abs(egoZ - cutZ) - 2.6;
        distMeters = Math.max(0.6, gap + 1.2);
        egoSpeed = 92;
        detectedObjects = 2;
        conflictX = 1.75;
        conflictZ = cutZ + 1.8;
        if (cutProgress > 0.15 && distMeters < 10.5) {
          ttcSeconds = Math.max(0.5, (distMeters / 11.2) * seasonCfg.gripFactor);
          riskLevel = ttcSeconds < 1.3 + seasonCfg.ttcWarnBoost * 0.4 ? 'critical' : 'caution';
          conflictLabel = 'Sudden highway cut-in';
          actionText = 'Ease off throttle — car merging close';
          brakeIntensity = 3.2;
        } else {
          conflictLabel = 'Fast overtaking vehicle';
          actionText = 'Monitor adjacent lane merge';
        }
      } else if (scen === 'hw_wrongway') {
        crossVehicle.group.visible = true;
        const egoZ = 16.0 - t * 22;
        const wrongZ = -18.0 + t * 29;
        egoVehicle.group.position.set(1.75, 0, egoZ);
        crossVehicle.group.position.set(1.75, 0, wrongZ);
        crossVehicle.group.rotation.y = 0; // oncoming wrong-way straight toward ego!

        const gap = Math.max(0.5, egoZ - wrongZ - 3.6);
        distMeters = gap;
        egoSpeed = 96;
        detectedObjects = 2;
        conflictX = 1.75;
        conflictZ = (egoZ + wrongZ) / 2;
        if (egoZ > wrongZ && gap < 26) {
          ttcSeconds = Math.max(0.4, (gap / 19.0) * seasonCfg.gripFactor);
          riskLevel = 'critical';
          conflictLabel = 'Wrong-way oncoming vehicle';
          actionText = 'Move to shoulder & brake NOW';
          brakeIntensity = 4.2;
        }
      } else if (scen === 'hw_stall') {
        leadVehicle.group.visible = true;
        warningTriangleGroup.visible = true;
        const stalledZ = -3.8;
        const egoZ = 16.5 - t * 20;
        leadVehicle.group.position.set(1.75, 0, stalledZ);
        warningTriangleGroup.position.set(0, 0, stalledZ + 3.2);
        egoVehicle.group.position.set(1.75, 0, egoZ);

        const gap = Math.max(0.5, egoZ - stalledZ - 3.8);
        distMeters = gap;
        egoSpeed = 88;
        detectedObjects = 2;
        conflictX = 1.75;
        conflictZ = stalledZ + 2.2;
        leadBrakeIntensity = Math.sin(now * 0.015) > 0 ? 4.4 : 0.4; // hazard flashers!
        if (egoZ > stalledZ && gap < 18) {
          ttcSeconds = Math.max(0.5, (gap / 11.5) * seasonCfg.gripFactor);
          riskLevel = ttcSeconds < 1.6 + seasonCfg.ttcWarnBoost * 0.4 ? 'critical' : 'caution';
          conflictLabel = 'Stopped vehicle in lane';
          actionText = 'Brake & merge left safely';
          brakeIntensity = 3.8;
        }
      } else if (scen === 'hw_debris') {
        highwayHazardGroup.visible = true;
        const debrisZ = -2.5;
        const egoZ = 16.5 - t * 19;
        egoVehicle.group.position.set(1.75, 0, egoZ);
        beaconRedMat.emissiveIntensity = Math.sin(now * 0.012) > 0 ? 3.8 : 0.4;

        const gap = Math.max(0.5, egoZ - debrisZ - 2.2);
        distMeters = gap;
        egoSpeed = 82;
        detectedObjects = 2;
        conflictX = 1.75;
        conflictZ = debrisZ + 1.0;
        if (egoZ > debrisZ && gap < 16) {
          ttcSeconds = Math.max(0.6, (gap / 10.5) * seasonCfg.gripFactor);
          riskLevel = ttcSeconds < 1.4 + seasonCfg.ttcWarnBoost * 0.4 ? 'critical' : 'caution';
          conflictLabel = 'Barrier & cones in lane';
          actionText = 'Slow down & avoid debris';
          brakeIntensity = 3.2;
        }
      } else if (scen === 'ns_squeeze') {
        narrowWallsGroup.visible = true;
        crossVehicle.group.visible = true;
        const egoZ = 14.5 - t * 25;
        const oncZ = -14.5 + t * 25;
        egoVehicle.group.position.set(1.25, 0, egoZ);
        crossVehicle.group.position.set(-1.15, 0, oncZ);
        crossVehicle.group.rotation.y = 0;

        const gap = Math.abs(egoZ - oncZ);
        distMeters = Math.max(0.8, gap - 2.6);
        egoSpeed = 24;
        detectedObjects = 2;
        conflictX = 0;
        conflictZ = (egoZ + oncZ) / 2;
        if (egoZ > oncZ && gap < 11) {
          ttcSeconds = Math.max(0.7, (gap / 7.5) * seasonCfg.gripFactor);
          riskLevel = 'caution';
          conflictLabel = 'Narrow lane oncoming pass';
          actionText = 'Hold crawl speed & watch side mirrors';
          brakeIntensity = 2.2;
        }
      } else if (scen === 'ns_door') {
        narrowWallsGroup.visible = true;
        leadVehicle.group.visible = true;
        const egoZ = 15.0 - t * 23;
        leadVehicle.group.position.set(-1.15, 0, 1.5);
        egoVehicle.group.position.set(1.35, 0, egoZ);

        const gap = Math.max(0.5, egoZ - 1.5);
        distMeters = Math.hypot(egoZ - 1.5, 2.5);
        egoSpeed = 28;
        detectedObjects = 2;
        conflictX = -0.1;
        conflictZ = 1.5;
        leadBrakeIntensity = 2.6;
        if (egoZ > 0 && gap < 10) {
          ttcSeconds = Math.max(0.7, (gap / 7.2) * seasonCfg.gripFactor);
          riskLevel = gap < 4.5 ? 'critical' : 'caution';
          conflictLabel = 'Parked car door zone';
          actionText = 'Leave side margin — watch door opening';
          brakeIntensity = 2.4;
        }
      } else if (scen === 'mt_hairpin') {
        mountainGroup.visible = true;
        crossVehicle.group.visible = true;
        const egoZ = 14.5 - t * 24;
        const oncZ = -14.5 + t * 24;
        egoVehicle.group.position.set(1.55, 0, egoZ);
        crossVehicle.group.position.set(-0.9 + Math.sin(t * Math.PI) * 1.4, 0, oncZ);
        crossVehicle.group.rotation.y = 0.12;

        const gap = Math.max(0.6, Math.abs(egoZ - oncZ) - 3.0);
        distMeters = gap;
        egoSpeed = 32;
        detectedObjects = 2;
        conflictX = 0.35;
        conflictZ = (egoZ + oncZ) / 2;
        if (egoZ > oncZ && gap < 14) {
          ttcSeconds = Math.max(0.5, (gap / 9.2) * seasonCfg.gripFactor);
          riskLevel = 'critical';
          conflictLabel = 'Blind mountain bend conflict';
          actionText = 'Brake & sound horn around curve';
          brakeIntensity = 3.6;
        }
      } else if (scen === 'mt_landslide') {
        mountainGroup.visible = true;
        boulderGroup.visible = true;
        const egoZ = 16.0 - t * 18;
        egoVehicle.group.position.set(1.5, 0, egoZ);

        const gap = Math.max(0.5, egoZ - -1.4 - 2.0);
        distMeters = gap;
        egoSpeed = 36;
        detectedObjects = 2;
        conflictX = 1.5;
        conflictZ = -2.0;
        if (egoZ > -1.4 && gap < 14) {
          ttcSeconds = Math.max(0.5, (gap / 8.2) * seasonCfg.gripFactor);
          riskLevel = 'critical';
          conflictLabel = 'Landslide boulders on road';
          actionText = 'FULL STOP — boulders block lane';
          brakeIntensity = 4.0;
        }
      } else if (scen === 'ot_animal') {
        animalGroup.visible = true;
        const egoZ = 16.5 - t * 19;
        const cowX = -4.2 + t * 8.4;
        egoVehicle.group.position.set(1.75, 0, egoZ);
        animalGroup.position.set(cowX, 0, 2.0);
        animalGroup.rotation.y = Math.PI / 2;
        const step = Math.sin(now * 0.008) * 0.25;
        cowLegs.forEach((leg, idx) => {
          leg.rotation.x = idx % 2 === 0 ? step : -step;
        });

        distMeters = Math.hypot(egoZ - 2.0, cowX - 1.75);
        egoSpeed = 48;
        detectedObjects = 2;
        conflictX = 1.75;
        conflictZ = 2.0;
        if (egoZ > 1.8 && distMeters < 14) {
          ttcSeconds = Math.max(0.6, (egoZ - 2.0) / 8.0 * seasonCfg.gripFactor);
          riskLevel = ttcSeconds < 1.8 ? 'critical' : 'caution';
          conflictLabel = 'Animal crossing lane';
          actionText = 'Brake smoothly — animal ahead';
          brakeIntensity = 3.4;
        }
      } else if (scen === 'ot_flood') {
        floodGroup.visible = true;
        const egoZ = 15.5 - t * 23;
        egoVehicle.group.position.set(1.75, 0, egoZ);
        waterMesh.position.y = 0.062 + Math.sin(now * 0.006) * 0.012;

        const gap = Math.max(0, egoZ - 6.0);
        distMeters = gap;
        egoSpeed = 42;
        detectedObjects = 2;
        conflictX = 1.75;
        conflictZ = 0;
        riskLevel = 'caution';
        conflictLabel = 'Deep flooded road surface';
        actionText = 'Slow to steady crawl — hydroplane risk';
        brakeIntensity = 2.0;
      } else if (scen === 'ot_rail') {
        railGateGroup.visible = true;
        const egoZ = 16.0 - t * 16.5;
        egoVehicle.group.position.set(1.75, 0, egoZ);
        railLampMat.emissiveIntensity = Math.sin(now * 0.016) > 0 ? 4.2 : 0.25;

        const gap = Math.max(0.5, egoZ - -1.6 - 2.0);
        distMeters = gap;
        egoSpeed = 46;
        detectedObjects = 2;
        conflictX = 1.75;
        conflictZ = -1.6;
        if (egoZ > -1.6 && gap < 16) {
          ttcSeconds = Math.max(0.5, (gap / 8.5) * seasonCfg.gripFactor);
          riskLevel = 'critical';
          conflictLabel = 'Railway barrier closed';
          actionText = 'STOP behind railway line';
          brakeIntensity = 4.2;
        }
      } else {
        cityBus.group.visible = true;
        crossVehicle.group.visible = true;
        const egoZ = 16.5 - t * 31;
        const crossX = -15.5 + ((t + 0.45) % 1) * 31;
        const busZ = -16.5 + ((t + 0.3) % 1) * 31;
        egoVehicle.group.position.set(1.75, 0, egoZ);
        crossVehicle.group.position.set(crossX, 0, -1.75);
        crossVehicle.group.rotation.y = Math.PI / 2;
        cityBus.group.position.set(-1.75, 0, busZ);

        distMeters = Math.hypot(egoZ + 1.75, crossX - 1.75);
        egoSpeed = 38;
        detectedObjects = 3;
        conflictX = 1.75;
        conflictZ = -1.75;
        conflictLabel = 'Staggered safe flow';
        actionText = 'All lanes clear';
      }

      // Sync traffic signal lights to scenario risk level
      signalNsRed.emissiveIntensity = riskLevel === 'critical' ? 3.2 : 0.2;
      signalNsAmber.emissiveIntensity = riskLevel === 'caution' ? 3.0 : 0.2;
      signalNsGreen.emissiveIntensity = riskLevel === 'safe' ? 3.0 : 0.2;

      // Headlight beam intensity adapts to lighting mood
      const beamOp = mood === 'day' ? 0.08 : mood === 'night' ? 0.72 : 0.54;
      [egoVehicle, crossVehicle, leadVehicle, cityBus].forEach((v) => {
        if (v.headlightBeamMat) v.headlightBeamMat.opacity = beamOp;
      });

      // Dynamic Conflict Beacon & Hazard Pillar
      const ringHex =
        riskLevel === 'critical' ? 0xef4444 : riskLevel === 'caution' ? 0xf59e0b : 0x10b981;
      const pulse = 1 + Math.sin(now * 0.008) * (riskLevel === 'critical' ? 0.18 : 0.07);
      conflictRing.position.set(conflictX, 0.09, conflictZ);
      conflictDisk.position.set(conflictX, 0.08, conflictZ);
      hazardPillar.position.set(conflictX, 2.6, conflictZ);
      hazardPointLight.position.set(conflictX, 2.4, conflictZ);

      conflictRingMat.color.setHex(ringHex);
      conflictDiskMat.color.setHex(ringHex);
      hazardPillarMat.color.setHex(ringHex);
      hazardPointLight.color.setHex(ringHex);
      conflictRing.scale.set(pulse, pulse, 1);

      const emphRisk = riskLevel === 'critical' || (inStageTab && stage === 'risk');
      conflictRingMat.opacity = emphRisk ? 0.96 : riskLevel === 'caution' ? 0.72 : 0.38;
      conflictDiskMat.opacity = emphRisk ? 0.28 : riskLevel === 'caution' ? 0.16 : 0.08;
      hazardPillarMat.opacity = riskLevel === 'critical' ? 0.16 : riskLevel === 'caution' ? 0.08 : 0;
      hazardPointLight.intensity = riskLevel === 'critical' ? 22 : riskLevel === 'caution' ? 9 : 0;

      // Holographic Corner Bracket emphasis
      const showBoxes = !inStageTab || (stage !== 'camera' && stage !== 'voice');
      egoVehicle.boxWire.visible = showBoxes;
      crossVehicle.boxWire.visible = showBoxes;
      leadVehicle.boxWire.visible = showBoxes;
      cityBus.boxWire.visible = showBoxes;
      crossVehicle.wireMat.color.setHex(ringHex);
      leadVehicle.wireMat.color.setHex(riskLevel === 'safe' ? 0x38bdf8 : ringHex);
      pedestrian.wireMat.color.setHex(riskLevel === 'safe' ? 0x38bdf8 : ringHex);
      coneMat.opacity = inStageTab && stage === 'detection' ? 0.24 : 0.09;

      egoVehicle.brakeMats.forEach((m) => {
        m.emissiveIntensity = brakeIntensity;
      });
      leadVehicle.brakeMats.forEach((m) => {
        m.emissiveIntensity = leadBrakeIntensity;
      });

      // PA Speaker Acoustic Waves
      const voiceActive =
        (inStageTab && stage === 'voice') || riskLevel === 'critical' || riskLevel === 'caution';
      waveRings.forEach((ring, idx) => {
        const wMat = ring.material as THREE.MeshBasicMaterial;
        if (!voiceActive) {
          wMat.opacity = 0;
          return;
        }
        wMat.color.setHex(riskLevel === 'critical' ? 0xef4444 : 0xf59e0b);
        const wavePhase = (now * 0.0012 + idx * 0.33) % 1;
        const s = 0.6 + wavePhase * 5.8;
        ring.scale.set(s, s, 1);
        wMat.opacity = (1 - wavePhase) * (riskLevel === 'critical' ? 0.85 : 0.52);
      });

      // Optional auto voice warning
      if (autoVoiceRef.current && riskLevel === 'critical' && now - lastVoiceAtRef.current > 6500) {
        lastVoiceAtRef.current = now;
        const cfg = RISK_SCENARIOS.find((s) => s.id === scen);
        if (cfg) {
          const phrase = voiceLangRef.current === 'ta' ? cfg.voicePhraseTa : cfg.voicePhrase;
          speakWarning(phrase, 'critical', {
            force: true,
            chime: true,
            lang: voiceLangRef.current,
          });
        }
      }

      // Smooth damped camera transition
      if (transitionGoalRef.current.active) {
        _camGoal.copy(transitionGoalRef.current.cam);
        _targetGoal.copy(transitionGoalRef.current.target);
        const alpha = isSoftwareGl ? 1 : 1 - Math.exp(-4.5 * dt);
        camera.position.lerp(_camGoal, alpha);
        controls.target.lerp(_targetGoal, alpha);
        if (
          camera.position.distanceTo(_camGoal) < 0.08 &&
          controls.target.distanceTo(_targetGoal) < 0.08
        ) {
          transitionGoalRef.current.active = false;
        }
      }

      // Sync UI telemetry at ~8 Hz
      if (now - lastUiSync > 125) {
        lastUiSync = now;
        setTelemetry({
          level: riskLevel,
          ttcSeconds,
          distanceMeters: Number(distMeters.toFixed(1)),
          speedKmh: egoSpeed,
          detectedObjects,
          conflictLabel,
          actionText,
        });
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(animate);
      } else {
        frameId = requestAnimationFrame(animate);
      }
    };

    const handleResize = () => {
      if (!container || disposed) return;
      const w = Math.max(280, container.clientWidth);
      const h = Math.max(240, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const ro = new ResizeObserver(handleResize);
    ro.observe(container);
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.dispose();
      disposables.forEach((t) => t.dispose());
      scene.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.LineSegments ||
          obj instanceof THREE.Points
        ) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const handleTriggerRiskAlert = () => {
    setPanelTab('risks');
    setIsPlaying(true);
    simTimeRef.current = activeScenario === 'tailgate' ? 0.36 : 0.3;
    transitionGoalRef.current = {
      cam: new THREE.Vector3(...currentScenario.cameraPos),
      target: new THREE.Vector3(...currentScenario.target),
      active: true,
    };
    const evSuffix =
      currentVehicle.silentEv && activeScenario === 'pedestrian'
        ? voiceLang === 'ta'
          ? ' மின்சார வாகனம் அமைதியாக வரும் — பாதசாரிகளை எச்சரிக்கவும்.'
          : ' Silent electric vehicle reminder: alert nearby pedestrians.'
        : '';
    const phrase =
      voiceLang === 'ta' ? currentScenario.voicePhraseTa : currentScenario.voicePhrase;
    speakWarning(
      `${phrase}${evSuffix}`,
      currentScenario.severity === 'critical' ? 'critical' : 'caution',
      { force: true, chime: currentScenario.severity !== 'safe', lang: voiceLang }
    );
  };

  const levelStyles =
    telemetry.level === 'critical'
      ? 'border-red-500/75 bg-red-950/92 text-red-200'
      : telemetry.level === 'caution'
      ? 'border-amber-400/75 bg-amber-950/92 text-amber-200'
      : 'border-emerald-400/55 bg-emerald-950/88 text-emerald-200';

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0E1525] overflow-hidden flex flex-col">
      <div className={`grid ${compact ? 'grid-cols-1' : 'lg:grid-cols-12'} items-stretch`}>
        {/* 3D Interactive Viewport (no backdrop-blur over WebGL) */}
        <div
          className={`relative bg-[#070B14] ${
            compact ? 'h-[360px]' : 'h-[430px] lg:h-[580px] lg:col-span-8'
          }`}
        >
          <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

          {/* Top-Left Live Risk Status Readout (static, zero pulsing dots) */}
          <div
            className={`absolute top-3 left-3 rounded-lg border px-3 py-1.5 text-xs font-semibold flex items-center gap-2 pointer-events-none ${levelStyles}`}
          >
            {telemetry.level === 'safe' ? (
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="uppercase tracking-wide">{telemetry.level}</span>
            <span className="text-white/50" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-white">
              TTC {telemetry.ttcSeconds !== null ? `${telemetry.ttcSeconds.toFixed(1)}s` : 'Clear'}
            </span>
          </div>

          {/* Top-Right Scene Lighting Switch (Dusk / Night / Day) */}
          <div className="absolute top-3 right-3 flex items-center gap-1 p-1 rounded-lg bg-[#070B14]/92 border border-white/15">
            {(
              [
                { id: 'dusk', label: 'Dusk', Icon: Sunrise },
                { id: 'night', label: 'Night', Icon: Moon },
                { id: 'day', label: 'Day', Icon: Sun },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setLightingMood(id)}
                title={`${label} lighting`}
                aria-pressed={lightingMood === id}
                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md transition-colors ${
                  lightingMood === id
                    ? 'bg-amber-400 text-[#070B14] font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>

          {/* Bottom Playback Bar */}
          <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-white/15 bg-[#070B14]/92 text-white hover:bg-[#141E33] min-h-[38px]"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  simTimeRef.current = 0.25;
                  transitionGoalRef.current = {
                    cam: new THREE.Vector3(...currentScenario.cameraPos),
                    target: new THREE.Vector3(...currentScenario.target),
                    active: true,
                  };
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-white/15 bg-[#070B14]/92 text-slate-200 hover:bg-[#141E33] min-h-[38px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setAutoVoice((v) => !v)}
              aria-pressed={autoVoice}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border min-h-[38px] ${
                autoVoice
                  ? 'bg-amber-400 text-[#070B14] border-amber-400 font-semibold'
                  : 'bg-[#070B14]/92 text-slate-200 border-white/15 hover:bg-[#141E33]'
              }`}
            >
              {autoVoice ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>{autoVoice ? 'Auto Voice On' : 'Auto Voice'}</span>
            </button>
          </div>
        </div>

        {/* Interactive Live Risk Demo & Stage Explainer Panel */}
        <div
          className={`p-5 sm:p-6 flex flex-col justify-between gap-4 border-t ${
            compact ? '' : 'lg:border-t-0 lg:border-l lg:col-span-4'
          } border-white/10`}
        >
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#070B14] border border-white/10">
              <button
                type="button"
                onClick={() => setPanelTab('risks')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors min-h-[36px] ${
                  panelTab === 'risks'
                    ? 'bg-amber-400 text-[#070B14]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Live Risks Demo
              </button>
              <button
                type="button"
                onClick={() => {
                  setPanelTab('stages');
                  const preset =
                    STAGE_PRESETS.find((s) => s.id === activeStage) ?? STAGE_PRESETS[0];
                  transitionGoalRef.current = {
                    cam: new THREE.Vector3(...preset.cameraPos),
                    target: new THREE.Vector3(...preset.target),
                    active: true,
                  };
                }}
                className={`py-2 text-xs font-semibold rounded-md transition-colors min-h-[36px] ${
                  panelTab === 'stages'
                    ? 'bg-amber-400 text-[#070B14]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                3D Stages
              </button>
            </div>

            {/* Vehicle Compatibility Switch */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-medium text-slate-400">Your Vehicle</span>
                <span className="text-[11px] text-emerald-300">{currentVehicle.note}</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {VEHICLE_PROFILES.map((vp) => {
                  const active = vp.id === vehicleProfile;
                  return (
                    <button
                      key={vp.id}
                      type="button"
                      onClick={() => setVehicleProfile(vp.id)}
                      className={`px-2 py-1.5 text-[11px] font-medium rounded-md border transition-colors min-h-[34px] whitespace-nowrap ${
                        active
                          ? 'bg-emerald-400 text-[#070B14] border-emerald-300 font-semibold'
                          : 'bg-[#070B14]/70 text-slate-300 border-white/10 hover:border-white/25'
                      }`}
                    >
                      {vp.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* All-Season Road Weather Switch */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-medium text-slate-400">Season</span>
                <span className="text-[11px] text-sky-300">{currentSeason.roadNote}</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: 'summer', label: 'Summer', Icon: Sun },
                    { id: 'monsoon', label: 'Rain', Icon: CloudRain },
                    { id: 'autumn', label: 'Autumn', Icon: Leaf },
                    { id: 'winter', label: 'Snow', Icon: Snowflake },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = id === season;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSeason(id)}
                      aria-pressed={active}
                      className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-md border transition-colors min-h-[34px] whitespace-nowrap ${
                        active
                          ? 'bg-sky-400 text-[#070B14] border-sky-300 font-semibold'
                          : 'bg-[#070B14]/70 text-slate-300 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {panelTab === 'risks' ? (
              <>
                <div>
                  <p className="font-mono text-[11px] text-amber-400 mb-1">
                    3D Live Risk Demo · {currentScenario.vehicleTag}
                  </p>
                  <h3 className="text-lg sm:text-xl font-semibold text-white mb-1.5">
                    {currentScenario.shortTitle}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {currentScenario.summary}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 py-3 border-t border-b border-white/10">
                  <div>
                    <p className="text-[11px] text-slate-400">TTC</p>
                    <p className="font-display text-2xl font-bold text-white tabular-nums leading-tight">
                      {telemetry.ttcSeconds !== null ? `${telemetry.ttcSeconds.toFixed(1)}s` : 'Safe'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">Gap</p>
                    <p className="font-display text-2xl font-bold text-sky-300 tabular-nums leading-tight">
                      {telemetry.distanceMeters.toFixed(1)}m
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">Objects</p>
                    <p className="font-display text-2xl font-bold text-white tabular-nums leading-tight">
                      {telemetry.detectedObjects}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-white/10 bg-[#070B14]/75 px-3 py-2.5 text-xs">
                  <p className="text-slate-400 mb-0.5">Live Action Guidance</p>
                  <p className="font-medium text-white">{telemetry.actionText}</p>
                </div>

                {/* City / Highway / Narrow, Mountain & More Switch */}
                <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#070B14] border border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setRiskCategory('city');
                      if (currentScenario.category !== 'city') {
                        setActiveScenario('tbone');
                      }
                    }}
                    className={`py-1.5 text-[11px] font-semibold rounded-md transition-colors min-h-[32px] ${
                      riskCategory === 'city'
                        ? 'bg-sky-400 text-[#070B14]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    City (5)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRiskCategory('highway');
                      if (currentScenario.category !== 'highway') {
                        setActiveScenario('hw_wrongway');
                      }
                    }}
                    className={`py-1.5 text-[11px] font-semibold rounded-md transition-colors min-h-[32px] ${
                      riskCategory === 'highway'
                        ? 'bg-red-500 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Highway (4)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRiskCategory('terrain');
                      if (currentScenario.category !== 'terrain') {
                        setActiveScenario('ns_squeeze');
                      }
                    }}
                    className={`py-1.5 text-[11px] font-semibold rounded-md transition-colors min-h-[32px] ${
                      riskCategory === 'terrain'
                        ? 'bg-amber-400 text-[#070B14]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    All Roads (7)
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {RISK_SCENARIOS.filter((item) => item.category === riskCategory).map((item) => {
                    const active = item.id === activeScenario;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveScenario(item.id)}
                        className={`px-3 py-2 text-left rounded-lg border transition-colors min-h-[40px] ${
                          active
                            ? item.severity === 'critical'
                              ? 'bg-red-500 text-white border-red-400 font-semibold'
                              : item.severity === 'caution'
                              ? 'bg-amber-400 text-[#070B14] border-amber-400 font-semibold'
                              : 'bg-emerald-500 text-[#070B14] border-emerald-400 font-semibold'
                            : 'bg-[#070B14]/70 text-slate-200 border-white/10 hover:border-white/25'
                        }`}
                      >
                        <span className="block text-xs">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <div>
                  <p className="font-mono text-xs text-amber-400 tabular-nums mb-1.5">
                    3D Explainer · Stage {currentStage.step}
                  </p>
                  <h3 className="text-lg sm:text-xl font-semibold text-white mb-2">
                    {currentStage.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {currentStage.description}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {STAGE_PRESETS.map((preset) => {
                    const active = preset.id === activeStage;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setActiveStage(preset.id)}
                        className={`px-3 py-2.5 text-left rounded-lg border transition-colors min-h-[46px] ${
                          active
                            ? 'bg-amber-400 text-[#070B14] border-amber-400 font-semibold'
                            : 'bg-[#070B14]/70 text-slate-200 border-white/10 hover:border-white/25'
                        }`}
                      >
                        <span
                          className={`block font-mono text-[10px] tabular-nums ${
                            active ? 'text-[#070B14]/75' : 'text-sky-400'
                          }`}
                        >
                          {preset.step}
                        </span>
                        <span className="block text-xs font-medium">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={handleTriggerRiskAlert}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-[#070B14] bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors min-h-[46px]"
          >
            <Volume2 className="w-4 h-4" aria-hidden="true" />
            Trigger Live Risk Alert
          </button>
        </div>
      </div>
    </div>
  );
}
