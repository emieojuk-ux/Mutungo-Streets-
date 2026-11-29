export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type VehicleType =
  | 'compact'
  | 'sedan'
  | 'sports'
  | 'performance_sedan'
  | 'police'
  | 'suv'
  | 'pickup'
  | 'van'
  | 'bicycle'
  | 'motorcycle';

export type VehicleConditionStage =
  | 'Showroom'
  | 'Very Light'
  | 'Minor'
  | 'Moderate'
  | 'Heavy'
  | 'Severe'
  | 'Critical'
  | 'Wrecked';

export type TouchMode = 'auto' | 'on' | 'off';

export type QualityMode = 'auto' | 'performance' | 'high';

export type WorldMapId = 'mutungo' | 'city';

export type MissionStatus = 'idle' | 'active' | 'completed';

export interface MissionSummary {
  id: number;
  title: string;
  objective: string;
  reward: number;
  timeLeft: number; // seconds, 0 if no timer
  maxTime: number;
  progressText?: string;
  targetHealthPct?: number; // for chase mission
}

export interface HudSnapshot {
  phase: GamePhase;
  health: number;
  maxHealth: number;
  cash: number;
  wantedLevel: number; // 0..3
  wantedEvading: boolean;
  wantedEvadeProgress: number; // 0..1
  inVehicle: boolean;
  vehicleType: VehicleType | null;
  vehicleName: string;
  speedKmh: number;
  vehicleCondition: VehicleConditionStage | null;
  vehicleHealthPct: number;
  vehicleWarning: string | null;
  nearVehicle: boolean;
  nearVehicleName: string;
  interiorName: string | null;
  timeOfDayLabel: string; // e.g. "17:40"
  isNight: boolean;
  mission: MissionSummary | null;
  missionsCompleted: number;
  peakWanted: number;
  gameOverReason: string;
  toastText: string | null;
  muted: boolean;
  hasCockpitCam?: boolean;
  cockpitCamActive?: boolean;
  worldId?: WorldMapId;
}

export interface MinimapEntity {
  x: number;
  z: number;
  type: 'cop' | 'traffic' | 'target' | 'pickup';
}

export interface MinimapData {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  markerX: number | null;
  markerZ: number | null;
  markerColor: string;
  entities: MinimapEntity[];
}

export interface InputState {
  // Movement / steering (-1..1)
  moveX: number;
  moveY: number; // +1 forward, -1 backward
  // Camera orbit delta accumulated per frame
  lookDeltaX: number;
  lookDeltaY: number;
  // Continuous held states
  sprint: boolean; // sprint on foot / brake & drift in car
  // Edge-triggered actions (consumed each frame)
  actionPressed: boolean; // enter/exit car
  attackPressed: boolean; // punch / honk
  pausePressed: boolean;
}
