import { VehicleType } from './types';

// 8x8 City Grid -> 9x9 Roads
export const BLOCK_SIZE = 28;
export const ROAD_WIDTH = 12;
export const CELL_STRIDE = BLOCK_SIZE + ROAD_WIDTH; // 40m
export const GRID_BLOCKS = 8;
export const GRID_ROADS = 9;

// Road centers: -160, -120, -80, -40, 0, 40, 80, 120, 160
export const ROAD_COORDS: number[] = Array.from(
  { length: GRID_ROADS },
  (_, i) => (i - 4) * CELL_STRIDE
);

// Block centers: -140, -100, -60, -20, 20, 60, 100, 140
export const BLOCK_COORDS: number[] = Array.from(
  { length: GRID_BLOCKS },
  (_, i) => (i - 3.5) * CELL_STRIDE
);

// World boundary limits
export const WORLD_MIN_X = -168;
export const WORLD_MAX_X = 168;
export const WORLD_MIN_Z = -168;
export const WORLD_MAX_Z = 170; // South edge opens to boardwalk & pier
export const PIER_MIN_X = -7.5;
export const PIER_MAX_X = 7.5;
export const PIER_MAX_Z = 205;

export const SIDEWALK_HEIGHT = 0.16;

// Day/night full cycle duration in seconds
export const DAY_CYCLE_SECONDS = 150;

export interface VehicleSpec {
  type: VehicleType;
  label: string;
  maxSpeed: number;
  reverseSpeed: number;
  accel: number;
  brakeDecel: number;
  turnSpeed: number;
  grip: number;
  driftGrip: number;
  mass: number;
  width: number;
  length: number;
  height: number;
  isTwoWheeler?: boolean;
}

export const VEHICLE_SPECS: Record<VehicleType, VehicleSpec> = {
  compact: {
    type: 'compact',
    label: 'Breeze Hatch',
    maxSpeed: 24,
    reverseSpeed: 10,
    accel: 19,
    brakeDecel: 28,
    turnSpeed: 2.9,
    grip: 7.5,
    driftGrip: 2.3,
    mass: 1.0,
    width: 1.85,
    length: 3.6,
    height: 1.45,
  },
  sedan: {
    type: 'sedan',
    label: 'Solara Touring',
    maxSpeed: 28,
    reverseSpeed: 11,
    accel: 17,
    brakeDecel: 26,
    turnSpeed: 2.45,
    grip: 7.0,
    driftGrip: 2.0,
    mass: 1.35,
    width: 2.0,
    length: 4.3,
    height: 1.48,
  },
  sports: {
    type: 'sports',
    label: 'Veloce GT',
    maxSpeed: 37,
    reverseSpeed: 13,
    accel: 26,
    brakeDecel: 34,
    turnSpeed: 2.75,
    grip: 8.2,
    driftGrip: 2.1,
    mass: 1.15,
    width: 2.05,
    length: 4.4,
    height: 1.24,
  },
  performance_sedan: {
    type: 'performance_sedan',
    label: 'Solara Crown GT',
    maxSpeed: 38,
    reverseSpeed: 13,
    accel: 27,
    brakeDecel: 36,
    turnSpeed: 2.8,
    grip: 8.6,
    driftGrip: 2.05,
    mass: 1.38,
    width: 2.14,
    length: 4.54,
    height: 1.36,
  },
  police: {
    type: 'police',
    label: 'SPD Interceptor',
    maxSpeed: 33,
    reverseSpeed: 12,
    accel: 23,
    brakeDecel: 30,
    turnSpeed: 2.65,
    grip: 7.8,
    driftGrip: 2.2,
    mass: 1.45,
    width: 2.04,
    length: 4.4,
    height: 1.5,
  },
  suv: {
    type: 'suv',
    label: 'Solara Nomad',
    maxSpeed: 26,
    reverseSpeed: 10,
    accel: 16,
    brakeDecel: 24,
    turnSpeed: 2.25,
    grip: 6.8,
    driftGrip: 2.1,
    mass: 1.75,
    width: 2.12,
    length: 4.5,
    height: 1.78,
  },
  pickup: {
    type: 'pickup',
    label: 'Outback 4x4',
    maxSpeed: 27,
    reverseSpeed: 11,
    accel: 18,
    brakeDecel: 25,
    turnSpeed: 2.35,
    grip: 7.0,
    driftGrip: 1.95,
    mass: 1.7,
    width: 2.08,
    length: 4.65,
    height: 1.72,
  },
  van: {
    type: 'van',
    label: 'Bayliner Cargo',
    maxSpeed: 22,
    reverseSpeed: 9,
    accel: 14,
    brakeDecel: 22,
    turnSpeed: 2.05,
    grip: 6.4,
    driftGrip: 2.3,
    mass: 1.9,
    width: 2.1,
    length: 4.75,
    height: 1.98,
  },
  bicycle: {
    type: 'bicycle',
    label: 'Solara Cruiser',
    maxSpeed: 15,
    reverseSpeed: 4,
    accel: 14,
    brakeDecel: 22,
    turnSpeed: 3.5,
    grip: 9.5,
    driftGrip: 4.2,
    mass: 0.35,
    width: 0.72,
    length: 1.85,
    height: 1.15,
    isTwoWheeler: true,
  },
  motorcycle: {
    type: 'motorcycle',
    label: 'Apex 600',
    maxSpeed: 39,
    reverseSpeed: 6,
    accel: 30,
    brakeDecel: 34,
    turnSpeed: 3.3,
    grip: 8.8,
    driftGrip: 2.8,
    mass: 0.55,
    width: 0.85,
    length: 2.25,
    height: 1.2,
    isTwoWheeler: true,
  },
};

export const CAR_PALETTE: Record<VehicleType, number[]> = {
  compact: [0x2ec4b6, 0xff9f1c, 0xf7b801, 0x3a86ff, 0xef476f],
  sedan: [0xcbd5e1, 0x3b82f6, 0x9f1239, 0x334155, 0x0f766e],
  sports: [0xf97316, 0xef4444, 0xfacc15, 0x06b6d4, 0xe11d48],
  performance_sedan: [0xf8fafc, 0xf1f5f9, 0xe2e8f0],
  police: [0x111827],
  suv: [0x1e3a5f, 0x3f6212, 0x78350f, 0x475569, 0xe2e8f0],
  pickup: [0xb91c1c, 0x0369a1, 0xd97706, 0x334155, 0xf8fafc],
  van: [0xf1f5f9, 0x0284c7, 0xd97706, 0x475569],
  bicycle: [0x22c55e, 0x38bdf8, 0xf59e0b, 0xf43f5e],
  motorcycle: [0xdc2626, 0x0ea5e9, 0xfacc15, 0x18181b, 0x10b981],
};

export type EngineSampleLayer = 'idle' | 'accel' | 'cruise' | 'decel';

export interface EngineAudioProfile {
  hasEngine: boolean;
  gears: number;
  idleRpm: number; // normalized 0..1
  shiftRpm: number; // normalized shift ceiling 0..1
  rpmRiseRate: number; // throttle rev responsiveness
  rpmFallRate: number; // engine braking / decay rate
  minPitchRate: number; // playbackRate at idle
  maxPitchRate: number; // playbackRate at redline
  filterMinHz: number;
  filterMaxHz: number;
  volumeScale: number;
  isMotorcycle?: boolean;
  samples: Record<EngineSampleLayer, string>;
}

function defaultSamples(folder: string): Record<EngineSampleLayer, string> {
  return {
    idle: `/audio/engines/${folder}/idle.mp3`,
    accel: `/audio/engines/${folder}/accel.mp3`,
    cruise: `/audio/engines/${folder}/cruise.mp3`,
    decel: `/audio/engines/${folder}/decel.mp3`,
  };
}

export const ENGINE_AUDIO_PROFILES: Record<VehicleType, EngineAudioProfile> = {
  compact: {
    hasEngine: true,
    gears: 5,
    idleRpm: 0.18,
    shiftRpm: 0.88,
    rpmRiseRate: 4.5,
    rpmFallRate: 3.1,
    minPitchRate: 0.84,
    maxPitchRate: 1.85,
    filterMinHz: 460,
    filterMaxHz: 4400,
    volumeScale: 0.86,
    samples: defaultSamples('compact'),
  },
  sedan: {
    hasEngine: true,
    gears: 5,
    idleRpm: 0.16,
    shiftRpm: 0.86,
    rpmRiseRate: 4.0,
    rpmFallRate: 2.7,
    minPitchRate: 0.82,
    maxPitchRate: 1.76,
    filterMinHz: 420,
    filterMaxHz: 4000,
    volumeScale: 0.88,
    samples: defaultSamples('sedan'),
  },
  sports: {
    hasEngine: true,
    gears: 6,
    idleRpm: 0.2,
    shiftRpm: 0.93,
    rpmRiseRate: 6.8,
    rpmFallRate: 3.9,
    minPitchRate: 0.84,
    maxPitchRate: 2.15,
    filterMinHz: 520,
    filterMaxHz: 7200,
    volumeScale: 1.0,
    samples: defaultSamples('sports'),
  },
  performance_sedan: {
    hasEngine: true,
    gears: 6,
    idleRpm: 0.19,
    shiftRpm: 0.94,
    rpmRiseRate: 7.2,
    rpmFallRate: 4.1,
    minPitchRate: 0.85,
    maxPitchRate: 2.22,
    filterMinHz: 510,
    filterMaxHz: 7600,
    volumeScale: 1.02,
    samples: defaultSamples('sports'),
  },
  police: {
    hasEngine: true,
    gears: 5,
    idleRpm: 0.18,
    shiftRpm: 0.9,
    rpmRiseRate: 5.0,
    rpmFallRate: 3.2,
    minPitchRate: 0.82,
    maxPitchRate: 1.9,
    filterMinHz: 450,
    filterMaxHz: 5200,
    volumeScale: 0.94,
    samples: defaultSamples('police'),
  },
  suv: {
    hasEngine: true,
    gears: 5,
    idleRpm: 0.15,
    shiftRpm: 0.84,
    rpmRiseRate: 3.5,
    rpmFallRate: 2.4,
    minPitchRate: 0.78,
    maxPitchRate: 1.62,
    filterMinHz: 380,
    filterMaxHz: 3400,
    volumeScale: 0.94,
    samples: defaultSamples('suv'),
  },
  pickup: {
    hasEngine: true,
    gears: 5,
    idleRpm: 0.16,
    shiftRpm: 0.85,
    rpmRiseRate: 3.8,
    rpmFallRate: 2.5,
    minPitchRate: 0.76,
    maxPitchRate: 1.66,
    filterMinHz: 390,
    filterMaxHz: 3700,
    volumeScale: 0.96,
    samples: defaultSamples('pickup'),
  },
  van: {
    hasEngine: true,
    gears: 4,
    idleRpm: 0.15,
    shiftRpm: 0.82,
    rpmRiseRate: 3.1,
    rpmFallRate: 2.2,
    minPitchRate: 0.75,
    maxPitchRate: 1.54,
    filterMinHz: 350,
    filterMaxHz: 3100,
    volumeScale: 0.9,
    samples: defaultSamples('van'),
  },
  motorcycle: {
    hasEngine: true,
    gears: 6,
    idleRpm: 0.22,
    shiftRpm: 0.95,
    rpmRiseRate: 9.2,
    rpmFallRate: 5.8,
    minPitchRate: 0.88,
    maxPitchRate: 2.52,
    filterMinHz: 720,
    filterMaxHz: 8400,
    volumeScale: 0.96,
    isMotorcycle: true,
    samples: defaultSamples('motorcycle'),
  },
  bicycle: {
    hasEngine: false,
    gears: 1,
    idleRpm: 0,
    shiftRpm: 0,
    rpmRiseRate: 0,
    rpmFallRate: 0,
    minPitchRate: 1,
    maxPitchRate: 1,
    filterMinHz: 1000,
    filterMaxHz: 1000,
    volumeScale: 0,
    samples: defaultSamples('bicycle'),
  },
};

