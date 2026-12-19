export const MEDIA_ASSETS = {
  heroIntersection: '/src/assets/images/hero_smart_intersection_1797675743305.jpg',
  rainHazard: '/src/assets/images/rain_intersection_hazard_1797675743511.jpg',
  roadsideCamera: '/src/assets/images/roadside_ai_camera_1797675742328.jpg',
  carCockpit: '/src/assets/images/car_cockpit_safety_hud_1797675743164.jpg',
  mobileMount: '/src/assets/images/mobile_mount_driving_1797675742594.jpg',
  pedestrianCrosswalk: '/src/assets/images/safe_pedestrian_crosswalk_1797675746623.jpg',
} as const;

export const PITCH_PDF_URL = '/assets/aistudio/ROADGUARD_360_1f2a5315.pdf';

export interface ProblemPoint {
  index: string;
  title: string;
  detail: string;
}

export const PROBLEM_POINTS: ProblemPoint[] = [
  {
    index: '01',
    title: 'Conflicting paths at intersections go unseen',
    detail: 'Cross-traffic angles obscure approaching vehicles until seconds before impact.',
  },
  {
    index: '02',
    title: 'Approaching vehicles hide in blind spots',
    detail: 'A-pillars, buses, and heavy rain mask fast-moving cars and two-wheelers.',
  },
  {
    index: '03',
    title: 'Conventional systems detect incidents, not predict them',
    detail: 'Most roadside cameras only record crashes after they have already occurred.',
  },
  {
    index: '04',
    title: 'Warnings arrive too late — or never at all',
    detail: 'Drivers need calm, actionable voice guidance seconds before a conflict zone closes.',
  },
  {
    index: '05',
    title: 'No vehicle-specific, real-time alerts',
    detail: 'Generic caution signs fail to call out the exact vehicle, lane, or braking action.',
  },
];

export interface SolutionStep {
  number: string;
  title: string;
  engine: string;
  summary: string;
}

export const SOLUTION_STEPS: SolutionStep[] = [
  {
    number: '01',
    title: 'Vehicle Detection',
    engine: 'YOLO + OpenCV',
    summary: 'Identifies cars, buses, motorcycles, and pedestrians in every camera frame.',
  },
  {
    number: '02',
    title: 'Vehicle Tracking',
    engine: 'ByteTrack',
    summary: 'Follows each road user continuously to estimate speed, heading, and future path.',
  },
  {
    number: '03',
    title: 'Number Plate Recognition',
    engine: 'ANPR + PaddleOCR',
    summary: 'Reads registration numbers so alerts can reference the specific conflicting vehicle.',
  },
  {
    number: '04',
    title: 'Collision Prediction',
    engine: 'TTC & PET Scoring',
    summary: 'Computes Time-to-Collision and Post-Encroachment Time before paths intersect.',
  },
  {
    number: '05',
    title: 'Smart Voice Alerts',
    engine: 'Text-to-Speech',
    summary: 'Announces crisp spoken warnings through roadside speakers, phones, or car audio.',
  },
];

export interface PipelineStage {
  id: string;
  step: string;
  label: string;
  role: string;
  tech: string;
  sampleOutput: string;
}

export const PIPELINE_STAGES: PipelineStage[] = [
  {
    id: 'cctv',
    step: '01',
    label: 'CCTV Camera',
    role: 'Overhead intersection cameras capture wide-angle road video day and night.',
    tech: 'OpenCV video stream',
    sampleOutput: '1080p stream · 30 fps · North-East Junction',
  },
  {
    id: 'detection',
    step: '02',
    label: 'Vehicle Detection',
    role: 'Separates cars, buses, two-wheelers, and pedestrians from glare, rain, and shadows.',
    tech: 'YOLO object detector',
    sampleOutput: '6 objects classified (4 vehicles, 2 pedestrians)',
  },
  {
    id: 'tracking',
    step: '03',
    label: 'Vehicle Tracking',
    role: 'Assigns persistent tracking IDs across frames to build live velocity vectors.',
    tech: 'ByteTrack trajectory tracker',
    sampleOutput: 'Track #14 heading West at 46 km/h',
  },
  {
    id: 'anpr',
    step: '04',
    label: 'Plate Recognition',
    role: 'Extracts visible registration plates for targeted alerts and incident records.',
    tech: 'ANPR + PaddleOCR',
    sampleOutput: 'Plate read: TN 09 CK 4821',
  },
  {
    id: 'risk',
    step: '05',
    label: 'Risk Prediction',
    role: 'Scores intersection conflict risk by estimating Time-to-Collision (TTC) and PET.',
    tech: 'Python risk engine · MySQL log',
    sampleOutput: 'TTC 1.9 s · PET 0.8 s · High conflict risk',
  },
  {
    id: 'voice',
    step: '06',
    label: 'Voice Alert',
    role: 'Converts risk level and vehicle context into a short, unmistakable spoken warning.',
    tech: 'On-device text-to-speech',
    sampleOutput: '“Warning! Potential vehicle conflict ahead. Reduce speed immediately.”',
  },
  {
    id: 'speakers',
    step: '07',
    label: 'Roadside & Cabin Output',
    role: 'Delivers audio simultaneously via roadside speakers, mobile phones, and car displays.',
    tech: 'Roadside PA · Mobile & Car web app',
    sampleOutput: 'Warning played in cabin and junction speaker',
  },
];

export interface GalleryItem {
  id: string;
  image: string;
  title: string;
  category: string;
  caption: string;
  span?: string;
}

export const GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'camera-node',
    image: MEDIA_ASSETS.roadsideCamera,
    title: 'Intersection Camera Hardware',
    category: 'Detection Layer',
    caption: 'Weather-sealed optical nodes monitor multi-lane junctions in low light and rain.',
  },
  {
    id: 'safe-crosswalk',
    image: MEDIA_ASSETS.pedestrianCrosswalk,
    title: 'Protected Pedestrian Crosswalks',
    category: 'Urban Safety',
    caption: 'Early pedestrian path prediction warns approaching drivers before crosswalk entry.',
  },
  {
    id: 'wet-visibility',
    image: MEDIA_ASSETS.rainHazard,
    title: 'Low-Visibility Rain Hazards',
    category: 'Risk Scenario',
    caption: 'Glare and spray increase braking distance while hiding cross-traffic behind buses.',
  },
];

export const IMPACT_COLUMNS = [
  {
    heading: 'Key Innovation',
    items: [
      'Predicts conflicts before collision instead of recording crashes after',
      'Identifies specific conflicting vehicles using plate recognition',
      'Delivers situation-specific spoken warnings, not generic beeps',
      'Recommends immediate safer driver actions in plain language',
      'Combines overhead vision analysis with live cabin and roadside audio',
    ],
  },
  {
    heading: 'Expected Impact',
    items: [
      'Earlier awareness of blind-spot and cross-traffic danger',
      'Faster driver braking and evasive response time',
      'Lower risk of intersection and crosswalk collisions',
      'Safer nighttime and rainy-weather urban driving',
      'Smart-city ready architecture using standard CCTV feeds',
    ],
  },
  {
    heading: 'Future Scope',
    items: [
      'Live municipal CCTV stream integration across junctions',
      'Multi-intersection corridor monitoring and hazard sharing',
      'Direct connected-vehicle warnings inside car dashboards',
      'Adaptive trajectory prediction for mixed two-wheeler traffic',
      'Fleet and emergency-vehicle priority safety alerts',
    ],
  },
];

export type ScenarioId = 'intersection' | 'blindspot' | 'pedestrian' | 'tailgate';
export type WeatherMode = 'clear' | 'rain' | 'fog';

export interface ScenarioConfig {
  id: ScenarioId;
  label: string;
  shortLabel: string;
  location: string;
  description: string;
  defaultSpeed: number;
  alertPhrase: string;
}

export const SCENARIOS: ScenarioConfig[] = [
  {
    id: 'intersection',
    label: 'Intersection Cross-Traffic',
    shortLabel: 'Intersection',
    location: 'Anna Salai · Junction 04',
    description: 'Cross-traffic vehicle approaches from the right at high speed while ego car enters the junction.',
    defaultSpeed: 48,
    alertPhrase:
      'Warning! Conflicting vehicle approaching from the right. Reduce speed immediately and yield at the intersection.',
  },
  {
    id: 'blindspot',
    label: 'Blind-Spot Merge',
    shortLabel: 'Blind Spot',
    location: 'OMR Expressway · Lane 2',
    description: 'Overtaking vehicle sits hidden in the rear-right blind spot during a planned lane change.',
    defaultSpeed: 64,
    alertPhrase:
      'Caution! Vehicle detected in your right blind spot. Hold your current lane and maintain safe spacing.',
  },
  {
    id: 'pedestrian',
    label: 'Pedestrian Crosswalk',
    shortLabel: 'Crosswalk',
    location: 'Adyar Signal · Zebra Zone',
    description: 'Pedestrians enter a wet illuminated crosswalk while visibility drops behind parked traffic.',
    defaultSpeed: 42,
    alertPhrase:
      'Warning! Pedestrians crossing ahead. Brake gently and stop before the white crosswalk line.',
  },
  {
    id: 'tailgate',
    label: 'Sudden Lead Braking',
    shortLabel: 'Tailgate',
    location: 'GST Corridor · Southbound',
    description: 'Lead vehicle decelerates abruptly ahead, compressing following distance below safe TTC.',
    defaultSpeed: 72,
    alertPhrase:
      'Warning! Vehicle ahead braking sharply. Reduce speed immediately and increase following distance.',
  },
];
