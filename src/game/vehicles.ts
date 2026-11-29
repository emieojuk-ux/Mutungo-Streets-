import * as THREE from 'three';
import {
  CharacterAnimMemory,
  createAnimMemory,
  updateCharacterAnimation,
} from './characterAnimator';
import {
  CAR_PALETTE,
  ENGINE_AUDIO_PROFILES,
  ROAD_COORDS,
  VEHICLE_SPECS,
} from './constants';
import { CharacterRig, createCharacterRig, createVehicleRig, VehicleRig } from './models';
import {
  clampToWorldBounds,
  CollisionPush,
  groundHeightAt,
  resolveCircleBuildings,
} from './physics';
import {
  distToMutungoRoads,
  MUTUNGO_POTHOLES,
  MUTUNGO_TRAFFIC_ROUTES,
} from './mutungoLayout';
import { CityTextures } from './textures';
import { InputState, VehicleType, WorldMapId } from './types';
import {
  classifyImpactZone,
  createDamageState,
  DebrisPool,
  ImpactZone,
  PaintFinish,
  resetDamageState,
  VehicleDamageState,
  VehicleEffectsPool,
} from './vehicleDamage';
import { BuildingCollider } from './world';

// ============================================================================
// VEHICLES MODULE — Showroom Physics, Progressive Damage, Rollovers & Traffic
// ============================================================================

export type VehicleRole = 'parked' | 'traffic' | 'police' | 'missionTarget' | 'missionDelivery';

export interface VehicleEntity {
  id: number;
  type: VehicleType;
  role: VehicleRole;
  rig: VehicleRig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  steerAngle: number;
  wheelSpin: number;
  speed: number; // forward signed speed
  health: number;
  maxHealth: number;
  isDrifting: boolean;
  braking: boolean;
  occupiedByPlayer: boolean;
  // Engine audio telemetry (RPM, throttle load, gear, shutdown)
  throttle: number;
  rpm: number;
  gear: number;
  engineRunning: boolean;
  // Damage & Finish state
  damage: VehicleDamageState;
  paintFinish: PaintFinish;
  wheelStyle: 0 | 1;
  // AI Traffic / Pursuit fields
  aiAxis: 'x' | 'z';
  aiDir: 1 | -1;
  aiRoadIdx: number;
  aiWaypointIdx?: number;
  aiWaitTimer: number;
  stunTimer: number;
  disabled: boolean;
  npcRiderRig?: CharacterRig;
  npcRiderMem?: CharacterAnimMemory;
}

const _push: CollisionPush = { hit: false, nx: 0, nz: 0 };
const RIDER_JACKETS = [0x0f172a, 0xdc2626, 0x0284c7, 0x16a34a, 0xd97706];
const RIDER_PANTS = [0x1e293b, 0x27272a, 0x334155];
const FINISHES: PaintFinish[] = ['gloss', 'metallic', 'matte'];

function pickFinish(type: VehicleType, id: number): PaintFinish {
  if (type === 'police') return 'gloss';
  if (type === 'performance_sedan') return 'gloss';
  if (type === 'sports') return id % 3 === 0 ? 'metallic' : 'gloss';
  if (type === 'suv' || type === 'pickup' || type === 'van') {
    return FINISHES[id % 3];
  }
  return id % 4 === 0 ? 'metallic' : 'gloss';
}

function baseMaxHealth(type: VehicleType): number {
  switch (type) {
    case 'suv':
    case 'van':
      return 165;
    case 'pickup':
      return 160;
    case 'police':
      return 145;
    case 'performance_sedan':
      return 135;
    case 'sedan':
      return 125;
    case 'compact':
      return 115;
    case 'sports':
      return 110;
    case 'motorcycle':
      return 85;
    case 'bicycle':
      return 70;
  }
}

export class VehicleManager {
  public vehicles: VehicleEntity[] = [];
  private scene: THREE.Scene;
  private shadowTex: THREE.Texture;
  private castShadow: boolean;
  private textures?: CityTextures;
  private nextId = 1;

  constructor(
    scene: THREE.Scene,
    shadowTex: THREE.Texture,
    castShadow: boolean,
    textures?: CityTextures
  ) {
    this.scene = scene;
    this.shadowTex = shadowTex;
    this.castShadow = castShadow;
    this.textures = textures;
  }

  public spawnVehicle(
    type: VehicleType,
    role: VehicleRole,
    x: number,
    z: number,
    yaw: number,
    forcedColor?: number,
    conditionPreset: 'clean' | 'scuffed' | 'weathered' | 'wrecked' = 'clean'
  ): VehicleEntity {
    const id = this.nextId++;
    const palette = CAR_PALETTE[type];
    const color =
      forcedColor ?? palette[Math.floor(Math.random() * palette.length)];
    const paintFinish = pickFinish(type, id);
    const wheelStyle = (id % 2) as 0 | 1;

    const rig = createVehicleRig(type, color, this.shadowTex, this.castShadow, {
      paintFinish,
      wheelStyle,
      textures: this.textures,
    });
    const y = groundHeightAt(x, z);
    rig.group.position.set(x, y, z);
    rig.group.rotation.y = yaw;
    this.scene.add(rig.group);

    const maxHealth = baseMaxHealth(type);
    const damage = createDamageState(color, paintFinish, conditionPreset);
    let health = maxHealth;
    let disabled = false;
    if (conditionPreset === 'scuffed') health = Math.round(maxHealth * 0.88);
    else if (conditionPreset === 'weathered') health = Math.round(maxHealth * 0.7);
    else if (conditionPreset === 'wrecked') {
      health = 0;
      disabled = true;
      damage.exploded = true;
    }

    const entity: VehicleEntity = {
      id,
      type,
      role,
      rig,
      x,
      y,
      z,
      vx: 0,
      vz: 0,
      yaw,
      steerAngle: 0,
      wheelSpin: 0,
      speed: 0,
      health,
      maxHealth,
      isDrifting: false,
      braking: false,
      occupiedByPlayer: false,
      throttle: 0,
      rpm: ENGINE_AUDIO_PROFILES[type].idleRpm,
      gear: 1,
      engineRunning: ENGINE_AUDIO_PROFILES[type].hasEngine && !disabled,
      damage,
      paintFinish,
      wheelStyle,
      aiAxis: Math.abs(Math.sin(yaw)) > 0.7 ? 'x' : 'z',
      aiDir: 1,
      aiRoadIdx: 4,
      aiWaitTimer: 0,
      stunTimer: 0,
      disabled,
    };

    if (type === 'motorcycle' && role === 'traffic') {
      const jacket = RIDER_JACKETS[entity.id % RIDER_JACKETS.length];
      const riderRig = createCharacterRig({
        shirtColor: jacket,
        pantsColor: RIDER_PANTS[entity.id % RIDER_PANTS.length],
        skinColor: 0xe6b89c,
        hairColor: 0x18181b,
        shoeColor: 0x09090b,
        helmetColor: color,
        shadowTex: this.shadowTex,
        castShadow: this.castShadow,
      });
      riderRig.helmetGroup.visible = true;
      riderRig.shadow.visible = false;
      rig.chassisGroup.add(riderRig.group);
      const riderMem = createAnimMemory(entity.id);
      updateCharacterAnimation(riderRig, riderMem, {
        state: 'ride_moto',
        dt: 0.05,
        elapsed: 0,
        speed: 0,
        steerAngle: 0,
      });
      entity.npcRiderRig = riderRig;
      entity.npcRiderMem = riderMem;
    }

    this.syncVehicleDamageVisuals(entity, 0);
    this.vehicles.push(entity);
    return entity;
  }

  public detachNpcRider(v: VehicleEntity): void {
    if (v.npcRiderRig) {
      v.rig.chassisGroup.remove(v.npcRiderRig.group);
      v.npcRiderRig = undefined;
      v.npcRiderMem = undefined;
    }
  }

  public spawnInitialFleet(worldId: WorldMapId = 'city'): void {
    if (worldId === 'mutungo') {
      // 1. Parked neighborhood cars, 4x4s, matatu vans & boda-boda motorcycles along Mutungo roads
      this.spawnVehicle('performance_sedan', 'parked', 33, 40, -Math.PI * 0.62, 0xf8fafc, 'clean');
      this.spawnVehicle('motorcycle', 'parked', 46, 36, -Math.PI * 0.58, 0xdc2626);
      this.spawnVehicle('bicycle', 'parked', 24, 46, Math.PI * 0.5, 0x22c55e);

      // TJ Dream of Fitness / Dan's Place boda stage & roadside cars
      this.spawnVehicle('motorcycle', 'parked', 91, -15, -0.78, 0xfacc15);
      this.spawnVehicle('motorcycle', 'parked', 89, -18, -0.82, 0x0ea5e9);
      this.spawnVehicle('suv', 'parked', 74, 10, -0.68, 0x1e3a5f, 'scuffed');
      this.spawnVehicle('van', 'parked', 117, -9, Math.PI * 0.45, 0xf1f5f9, 'scuffed');

      // Zizas Bar & Pork Joint + Ssenyonjo Residence
      this.spawnVehicle('compact', 'parked', -49, 107, 0.14, 0x2ec4b6, 'scuffed');
      this.spawnVehicle('motorcycle', 'parked', -31, 101, 0.3, 0x10b981);
      this.spawnVehicle('pickup', 'parked', -82, 82, 0.05, 0xb91c1c, 'scuffed');
      this.spawnVehicle('bicycle', 'parked', -71, 52, Math.PI, 0xf59e0b);

      // Kudin Agric & Central Loop
      this.spawnVehicle('pickup', 'parked', -85, -24, 0.48, 0x0369a1, 'scuffed');
      this.spawnVehicle('sedan', 'parked', -22, 16, 0.05, 0xcbd5e1, 'clean');
      this.spawnVehicle('compact', 'parked', 86, 56, 0.12, 0xff9f1c, 'weathered');

      // 2 Quiet roadside abandoned wrecks
      this.spawnVehicle('sedan', 'parked', -124, 16, 0.55, 0x475569, 'wrecked');
      this.spawnVehicle('pickup', 'parked', 124, 76, -0.45, 0x78350f, 'wrecked');

      // 3. Mutungo AI Traffic (Cars, Pickups, Vans & Boda-Bodas cruising winding road loops)
      const mutungoTraffic: VehicleType[] = [
        'compact',
        'motorcycle',
        'sedan',
        'van',
        'pickup',
        'motorcycle',
        'suv',
        'sedan',
        'compact',
        'performance_sedan',
      ];
      for (let i = 0; i < 10; i++) {
        const routeIdx = i % MUTUNGO_TRAFFIC_ROUTES.length;
        const route = MUTUNGO_TRAFFIC_ROUTES[routeIdx];
        const pts = route.points;
        const wpIdx = (i * 3) % (pts.length - 1);
        const nxtIdx = (wpIdx + 1) % pts.length;
        const px = pts[wpIdx][0];
        const pz = pts[wpIdx][1];
        const nx = pts[nxtIdx][0];
        const nz = pts[nxtIdx][1];
        const yaw = Math.atan2(nx - px, nz - pz);

        const roll = i % 10;
        const preset = roll === 9 ? 'weathered' : roll >= 5 ? 'scuffed' : 'clean';
        const car = this.spawnVehicle(
          mutungoTraffic[i % mutungoTraffic.length],
          'traffic',
          px,
          pz,
          yaw,
          undefined,
          preset
        );
        car.aiRoadIdx = routeIdx;
        car.aiWaypointIdx = nxtIdx;
        car.aiDir = 1;
      }
      return;
    }

    // 1. Parked showroom starter vehicles near player spawn & landmarks
    this.spawnVehicle('performance_sedan', 'parked', 7.5, 141, Math.PI, 0xf8fafc, 'clean');
    this.spawnVehicle('sedan', 'parked', -9.5, 136, Math.PI, 0x3b82f6, 'clean');
    this.spawnVehicle('compact', 'parked', 9.5, 118, 0, 0x2ec4b6, 'clean');
    this.spawnVehicle('sports', 'parked', -43, 32, Math.PI * 0.5, 0xf97316, 'clean');
    this.spawnVehicle('performance_sedan', 'parked', -51, 32, Math.PI * 0.5, 0xf8fafc, 'clean');
    this.spawnVehicle('suv', 'parked', -11, 56, 0, 0x1e3a5f, 'clean');
    this.spawnVehicle('pickup', 'parked', 43, -44, -Math.PI * 0.5, 0xb91c1c, 'scuffed');
    this.spawnVehicle('van', 'parked', 51, 32, Math.PI, 0xf1f5f9, 'clean');
    this.spawnVehicle('sedan', 'parked', -83, -84, 0, 0xcbd5e1, 'clean');

    // Bicycles & Motorcycles near Spawn, Waterfront Cafe, Marco's House, Palm Park, Midtown Store
    this.spawnVehicle('bicycle', 'parked', 4.5, 148, Math.PI * 0.85, 0x22c55e);
    this.spawnVehicle('motorcycle', 'parked', -6.5, 149, Math.PI * 0.9, 0xdc2626);
    this.spawnVehicle('motorcycle', 'parked', -55.5, 110, Math.PI * 0.5, 0x0ea5e9);
    this.spawnVehicle('bicycle', 'parked', -64.5, 110, -Math.PI * 0.5, 0xf59e0b);
    this.spawnVehicle('motorcycle', 'parked', 49, 25, 0, 0xfacc15);
    this.spawnVehicle('bicycle', 'parked', -20, -4, Math.PI * 0.5, 0x38bdf8);

    // 2 Stationary Abandoned Wrecks for environmental storytelling
    this.spawnVehicle('sedan', 'parked', -94, 128, 0.35, 0x475569, 'wrecked');
    this.spawnVehicle('pickup', 'parked', 96, -104, -0.75, 0x78350f, 'wrecked');

    // 3. AI Traffic vehicles cruising along avenues (14 vehicles with condition variety)
    const trafficTypes: VehicleType[] = [
      'compact',
      'sedan',
      'suv',
      'motorcycle',
      'pickup',
      'performance_sedan',
      'van',
      'sports',
    ];
    for (let i = 0; i < 14; i++) {
      const axis: 'x' | 'z' = i % 2 === 0 ? 'x' : 'z';
      const dir: 1 | -1 = i % 4 < 2 ? 1 : -1;
      const roadIdx = (i * 2 + 1) % ROAD_COORDS.length;
      const roadPos = ROAD_COORDS[roadIdx];
      const laneOffset = dir * 2.8;
      const along = ((i * 53) % 240) - 120;

      const x = axis === 'x' ? along : roadPos - laneOffset;
      const z = axis === 'z' ? along : roadPos + laneOffset;
      const yaw =
        axis === 'x'
          ? dir === 1
            ? Math.PI / 2
            : -Math.PI / 2
          : dir === 1
          ? 0
          : Math.PI;

      const roll = i % 10;
      const preset = roll === 9 ? 'weathered' : roll >= 6 ? 'scuffed' : 'clean';

      const car = this.spawnVehicle(
        trafficTypes[i % trafficTypes.length],
        'traffic',
        x,
        z,
        yaw,
        undefined,
        preset
      );
      car.aiAxis = axis;
      car.aiDir = dir;
      car.aiRoadIdx = roadIdx;
    }
  }

  public clearAll(): void {
    for (const v of this.vehicles) {
      this.detachNpcRider(v);
      this.scene.remove(v.rig.group);
    }
    this.vehicles = [];
  }

  public findNearestEnterable(px: number, pz: number, maxDist = 4.6): number {
    let bestIdx = -1;
    let bestDistSq = maxDist * maxDist;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.disabled || v.damage.exploded || v.damage.isUpsideDown) continue;
      const dx = v.x - px;
      const dz = v.z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  // ==========================================================================
  // PROGRESSIVE IMPACT DAMAGE, GLASS BREAKING, PART DETACHMENT & EXPLOSION
  // ==========================================================================

  public applyImpact(
    v: VehicleEntity,
    intensity: number,
    hitX: number,
    hitZ: number,
    otherColor?: number,
    debris?: DebrisPool,
    fx?: VehicleEffectsPool,
    onGlassBreak?: () => void,
    onExplode?: (veh: VehicleEntity) => void,
    isRoof = false
  ): void {
    if (intensity < 0.25 || v.damage.exploded) return;
    const spec = VEHICLE_SPECS[v.type];
    const ds = v.damage;
    const isTwoWheeler = !!spec.isTwoWheeler;

    const zone: ImpactZone = classifyImpactZone(
      v.x,
      v.z,
      v.yaw,
      hitX,
      hitZ,
      spec.width * 0.5,
      spec.length * 0.5,
      isRoof,
      false
    );

    const toughness =
      v.type === 'suv' || v.type === 'van' || v.type === 'pickup'
        ? 0.78
        : v.type === 'police'
        ? 0.85
        : v.type === 'performance_sedan'
        ? 0.95
        : v.type === 'sports'
        ? 1.1
        : 1.0;

    const hpLoss = intensity * 24 * toughness;
    v.health = Math.max(0, v.health - hpLoss);

    const zDelta = Math.min(0.45, intensity * 0.34 * toughness);
    ds.scratchLevel = Math.min(1, ds.scratchLevel + intensity * 0.18);
    ds.dirtLevel = Math.min(1, ds.dirtLevel + intensity * 0.08);
    if (otherColor !== undefined && intensity > 0.45) {
      ds.transferColor = otherColor;
    }

    // Sparks at impact point
    if (intensity > 0.48 && fx) {
      fx.spawnSparks(hitX, v.y + 0.6, hitZ, Math.min(10, Math.round(intensity * 7)));
    }

    // Suspension & crash pitch/roll impulse
    ds.suspVel += intensity * 1.4;
    if (zone.startsWith('front')) {
      ds.pitchVel += intensity * 2.2;
    } else if (zone.startsWith('rear')) {
      ds.pitchVel -= intensity * 2.0;
    } else if (zone === 'left_side') {
      ds.rollVel += intensity * (intensity > 1.08 && !isTwoWheeler ? 3.8 : 2.1);
    } else if (zone === 'right_side') {
      ds.rollVel -= intensity * (intensity > 1.08 && !isTwoWheeler ? 3.8 : 2.1);
    }

    const spawnPart = (sx: number, sy: number, sz: number, col: number) => {
      if (!debris) return;
      debris.spawnPart(
        hitX,
        v.y + 0.75,
        hitZ,
        sx,
        sy,
        sz,
        col,
        v.vx * 0.45,
        2.5,
        v.vz * 0.45
      );
    };

    let brokeGlass = false;
    const damageGlass = (curr: 0 | 1 | 2, thresh: number): 0 | 1 | 2 => {
      if (curr === 0 && thresh > 0.36) return 1;
      if (curr < 2 && thresh > 0.78) {
        brokeGlass = true;
        return 2;
      }
      return curr;
    };

    switch (zone) {
      case 'front_left':
        ds.frontLeft = Math.min(1, ds.frontLeft + zDelta);
        ds.frontCenter = Math.min(1, ds.frontCenter + zDelta * 0.45);
        ds.engineDamage = Math.min(1, ds.engineDamage + intensity * 0.16);
        if (ds.frontLeft > 0.45) ds.hlLeftBroken = true;
        if (ds.frontLeft > 0.65 && !ds.wheels[0].flat) {
          ds.wheels[0].flat = true;
          ds.wheels[0].bent = Math.min(1, ds.wheels[0].bent + 0.4);
          ds.steeringBias = THREE.MathUtils.clamp(ds.steeringBias - 0.32, -1, 1);
        }
        if (ds.frontLeft > 0.92 && !ds.wheels[0].detached && !isTwoWheeler) {
          ds.wheels[0].detached = true;
          spawnPart(0.28, 0.55, 0.55, 0x18181b);
        }
        ds.windshieldCrack = damageGlass(ds.windshieldCrack, ds.frontLeft);
        break;
      case 'front_right':
        ds.frontRight = Math.min(1, ds.frontRight + zDelta);
        ds.frontCenter = Math.min(1, ds.frontCenter + zDelta * 0.45);
        ds.engineDamage = Math.min(1, ds.engineDamage + intensity * 0.16);
        if (ds.frontRight > 0.45) ds.hlRightBroken = true;
        if (ds.frontRight > 0.65 && !ds.wheels[1].flat) {
          ds.wheels[1].flat = true;
          ds.wheels[1].bent = Math.min(1, ds.wheels[1].bent + 0.4);
          ds.steeringBias = THREE.MathUtils.clamp(ds.steeringBias + 0.32, -1, 1);
        }
        if (ds.frontRight > 0.92 && !ds.wheels[1].detached && !isTwoWheeler) {
          ds.wheels[1].detached = true;
          spawnPart(0.28, 0.55, 0.55, 0x18181b);
        }
        ds.windshieldCrack = damageGlass(ds.windshieldCrack, ds.frontRight);
        break;
      case 'front_center':
        ds.frontCenter = Math.min(1, ds.frontCenter + zDelta);
        ds.engineDamage = Math.min(1, ds.engineDamage + intensity * 0.24);
        ds.engineTemp = Math.min(1, ds.engineTemp + intensity * 0.18);
        if (ds.frontCenter > 0.55 && !ds.frontBumperDetached && !isTwoWheeler) {
          ds.frontBumperDetached = true;
          spawnPart(spec.width * 0.85, 0.18, 0.2, 0x1e293b);
        }
        if (ds.frontCenter > 0.78 && !ds.hoodDetached && !isTwoWheeler) {
          ds.hoodDetached = true;
          spawnPart(spec.width * 0.72, 0.08, spec.length * 0.26, ds.baseColor);
        }
        if (ds.frontCenter > 0.65) {
          ds.hlLeftBroken = true;
          ds.hlRightBroken = true;
        }
        ds.windshieldCrack = damageGlass(ds.windshieldCrack, ds.frontCenter);
        break;
      case 'rear_left':
        ds.rearLeft = Math.min(1, ds.rearLeft + zDelta);
        ds.rearCenter = Math.min(1, ds.rearCenter + zDelta * 0.45);
        ds.brakeHealth = Math.max(0.25, ds.brakeHealth - intensity * 0.12);
        if (ds.rearLeft > 0.5) ds.tlLeftBroken = true;
        if (ds.rearLeft > 0.72 && !ds.wheels[2].flat) {
          ds.wheels[2].flat = true;
          ds.wheels[2].bent = 0.35;
        }
        ds.rearGlassCrack = damageGlass(ds.rearGlassCrack, ds.rearLeft);
        break;
      case 'rear_right':
        ds.rearRight = Math.min(1, ds.rearRight + zDelta);
        ds.rearCenter = Math.min(1, ds.rearCenter + zDelta * 0.45);
        ds.brakeHealth = Math.max(0.25, ds.brakeHealth - intensity * 0.12);
        if (ds.rearRight > 0.5) ds.tlRightBroken = true;
        if (ds.rearRight > 0.72 && !ds.wheels[3].flat) {
          ds.wheels[3].flat = true;
          ds.wheels[3].bent = 0.35;
        }
        ds.rearGlassCrack = damageGlass(ds.rearGlassCrack, ds.rearRight);
        break;
      case 'rear_center':
        ds.rearCenter = Math.min(1, ds.rearCenter + zDelta);
        ds.brakeHealth = Math.max(0.25, ds.brakeHealth - intensity * 0.16);
        if (ds.rearCenter > 0.56 && !ds.rearBumperDetached && !isTwoWheeler) {
          ds.rearBumperDetached = true;
          spawnPart(spec.width * 0.85, 0.18, 0.2, 0x1e293b);
        }
        if (ds.rearCenter > 0.6 && !ds.exhaustDetached) {
          ds.exhaustDetached = true;
          spawnPart(0.12, 0.12, 0.45, 0xd4d4d8);
        }
        if (
          ds.rearCenter > 0.72 &&
          !ds.spoilerDetached &&
          (v.type === 'sports' || v.type === 'performance_sedan')
        ) {
          ds.spoilerDetached = true;
          spawnPart(spec.width * 0.8, 0.1, 0.26, 0x1e293b);
        }
        if (ds.rearCenter > 0.82 && !ds.trunkDetached && !isTwoWheeler) {
          ds.trunkDetached = true;
          spawnPart(spec.width * 0.7, 0.1, spec.length * 0.2, ds.baseColor);
        }
        ds.rearGlassCrack = damageGlass(ds.rearGlassCrack, ds.rearCenter);
        break;
      case 'left_side':
        ds.leftSide = Math.min(1, ds.leftSide + zDelta);
        if (ds.leftSide > 0.42 && !ds.leftMirrorDetached && !isTwoWheeler) {
          ds.leftMirrorDetached = true;
          spawnPart(0.16, 0.1, 0.12, ds.baseColor);
        }
        if (ds.leftSide > 0.86 && !ds.leftDoorDetached && !isTwoWheeler) {
          ds.leftDoorDetached = true;
          spawnPart(0.1, 0.52, spec.length * 0.36, ds.baseColor);
        }
        if (ds.leftSide > 0.65 && !ds.wheels[0].flat) {
          ds.wheels[0].flat = true;
          ds.steeringBias = THREE.MathUtils.clamp(ds.steeringBias - 0.25, -1, 1);
        }
        ds.leftGlassCrack = damageGlass(ds.leftGlassCrack, ds.leftSide);
        break;
      case 'right_side':
        ds.rightSide = Math.min(1, ds.rightSide + zDelta);
        if (ds.rightSide > 0.42 && !ds.rightMirrorDetached && !isTwoWheeler) {
          ds.rightMirrorDetached = true;
          spawnPart(0.16, 0.1, 0.12, ds.baseColor);
        }
        if (ds.rightSide > 0.86 && !ds.rightDoorDetached && !isTwoWheeler) {
          ds.rightDoorDetached = true;
          spawnPart(0.1, 0.52, spec.length * 0.36, ds.baseColor);
        }
        if (ds.rightSide > 0.65 && !ds.wheels[1].flat) {
          ds.wheels[1].flat = true;
          ds.steeringBias = THREE.MathUtils.clamp(ds.steeringBias + 0.25, -1, 1);
        }
        ds.rightGlassCrack = damageGlass(ds.rightGlassCrack, ds.rightSide);
        break;
      case 'roof':
        ds.roof = Math.min(1, ds.roof + zDelta);
        ds.windshieldCrack = damageGlass(ds.windshieldCrack, ds.roof + 0.2);
        ds.rearGlassCrack = damageGlass(ds.rearGlassCrack, ds.roof + 0.2);
        break;
      case 'undercarriage':
        ds.undercarriage = Math.min(1, ds.undercarriage + zDelta);
        ds.transmissionSlip = Math.min(0.65, ds.transmissionSlip + intensity * 0.15);
        break;
    }

    if (brokeGlass) {
      fx?.spawnGlassShards(v.x, v.y + 1.15, v.z, 9);
      onGlassBreak?.();
    }

    // Wreck / Explosion when health drops to 0
    if (v.health <= 0 && !ds.exploded) {
      ds.exploded = true;
      ds.charred = true;
      ds.engineDamage = 1;
      ds.rustLevel = Math.max(ds.rustLevel, 0.55);
      ds.dirtLevel = 1;
      ds.windshieldCrack = 2;
      ds.rearGlassCrack = 2;
      ds.leftGlassCrack = 2;
      ds.rightGlassCrack = 2;
      ds.hlLeftBroken = true;
      ds.hlRightBroken = true;
      ds.tlLeftBroken = true;
      ds.tlRightBroken = true;
      ds.suspVel += 4.2;
      v.disabled = true;

      if (!ds.hoodDetached && !isTwoWheeler) {
        ds.hoodDetached = true;
        spawnPart(spec.width * 0.72, 0.08, spec.length * 0.25, 0x18181b);
      }
      if (!ds.frontBumperDetached && !isTwoWheeler) {
        ds.frontBumperDetached = true;
        spawnPart(spec.width * 0.85, 0.18, 0.2, 0x18181b);
      }
      if (fx) {
        for (let k = 0; k < 10; k++) fx.spawnFlame(v.x, v.y + 0.9, v.z);
        for (let k = 0; k < 8; k++) fx.spawnSmoke(v.x, v.y + 1.1, v.z, true);
        fx.spawnSparks(v.x, v.y + 0.8, v.z, 12);
      }
      onExplode?.(v);
    }

    ds.visualDirty = true;
  }

  public repairVehicle(v: VehicleEntity): void {
    v.health = v.maxHealth;
    v.disabled = false;
    v.engineRunning = ENGINE_AUDIO_PROFILES[v.type].hasEngine;
    v.rpm = ENGINE_AUDIO_PROFILES[v.type].idleRpm;
    v.gear = 1;
    resetDamageState(v.damage);
    v.rig.paintMat.color.setHex(v.damage.baseColor);
    if (v.paintFinish === 'gloss') {
      v.rig.paintMat.roughness = 0.2;
      v.rig.paintMat.clearcoat = 0.95;
    } else if (v.paintFinish === 'metallic') {
      v.rig.paintMat.roughness = 0.18;
      v.rig.paintMat.clearcoat = 0.96;
    } else {
      v.rig.paintMat.roughness = 0.72;
      v.rig.paintMat.clearcoat = 0.08;
    }
    this.syncVehicleDamageVisuals(v, 0);
  }

  // ==========================================================================
  // VISUAL DAMAGE SYNC (Dirty-Flagged + Distance LOD)
  // ==========================================================================

  public syncVehicleDamageVisuals(v: VehicleEntity, distSqToCam: number): void {
    const ds = v.damage;
    if (!ds.visualDirty) return;
    ds.visualDirty = false;

    const rig = v.rig;
    const farLod = distSqToCam > 110 * 110;

    // Paint color charring / dirt / paint transfer tint
    const baseCol = new THREE.Color(ds.baseColor);
    if (ds.charred) {
      baseCol.lerp(new THREE.Color(0x18181b), 0.78);
      rig.paintMat.roughness = 0.95;
      rig.paintMat.metalness = 0.08;
      rig.paintMat.clearcoat = 0;
    } else {
      if (ds.transferColor !== null) {
        baseCol.lerp(new THREE.Color(ds.transferColor), 0.12);
      }
      if (ds.rustLevel > 0) {
        baseCol.lerp(new THREE.Color(0x7c3f1d), ds.rustLevel * 0.45);
      }
      const baseRough =
        ds.paintFinish === 'matte' ? 0.72 : ds.paintFinish === 'metallic' ? 0.18 : 0.2;
      rig.paintMat.roughness = Math.min(0.92, baseRough + ds.scratchLevel * 0.45);
      rig.paintMat.clearcoat =
        ds.paintFinish === 'matte' ? 0.08 : Math.max(0.05, 0.95 - ds.scratchLevel * 0.8);
    }
    rig.paintMat.color.copy(baseCol);

    // Grime / Scratch / Mud Overlay
    if (rig.grimeMesh && rig.grimeMat) {
      const grimeOp = Math.min(
        0.92,
        ds.dirtLevel * 0.45 + ds.scratchLevel * 0.35 + (ds.charred ? 0.55 : 0)
      );
      rig.grimeMesh.visible = !farLod && grimeOp > 0.04;
      rig.grimeMat.opacity = grimeOp;
    }

    // Detachable Parts visibility
    if (rig.frontBumperGroup) rig.frontBumperGroup.visible = !ds.frontBumperDetached;
    if (rig.rearBumperGroup) rig.rearBumperGroup.visible = !ds.rearBumperDetached;
    if (rig.bonnetGroup) rig.bonnetGroup.visible = !ds.hoodDetached;
    if (rig.bootGroup) rig.bootGroup.visible = !ds.trunkDetached;
    if (rig.leftDoorGroup) rig.leftDoorGroup.visible = !ds.leftDoorDetached;
    if (rig.rightDoorGroup) rig.rightDoorGroup.visible = !ds.rightDoorDetached;
    if (rig.leftMirror) rig.leftMirror.visible = !ds.leftMirrorDetached;
    if (rig.rightMirror) rig.rightMirror.visible = !ds.rightMirrorDetached;
    if (rig.spoilerGroup) rig.spoilerGroup.visible = !ds.spoilerDetached;
    if (rig.exhaustGroup) rig.exhaustGroup.visible = !ds.exhaustDetached;

    // Broken light lenses
    if (rig.hlLeftMesh) rig.hlLeftMesh.visible = !ds.hlLeftBroken;
    if (rig.hlRightMesh) rig.hlRightMesh.visible = !ds.hlRightBroken;
    if (rig.tlLeftMesh) rig.tlLeftMesh.visible = !ds.tlLeftBroken;
    if (rig.tlRightMesh) rig.tlRightMesh.visible = !ds.tlRightBroken;

    if (farLod) return;

    // Panel crumple & bending deformations
    if (rig.bonnetGroup && !ds.hoodDetached) {
      const frontDmg = Math.max(ds.frontCenter, ds.frontLeft * 0.8, ds.frontRight * 0.8);
      rig.bonnetGroup.rotation.x = -frontDmg * 0.34;
      rig.bonnetGroup.scale.z = 1 - frontDmg * 0.12;
    }
    if (rig.bootGroup && !ds.trunkDetached) {
      const rearDmg = Math.max(ds.rearCenter, ds.rearLeft * 0.8, ds.rearRight * 0.8);
      rig.bootGroup.rotation.x = rearDmg * 0.32;
    }
    if (rig.frontBumperGroup && !ds.frontBumperDetached) {
      const f = Math.max(ds.frontLeft, ds.frontCenter, ds.frontRight);
      rig.frontBumperGroup.rotation.z = (ds.frontLeft - ds.frontRight) * 0.16;
      rig.frontBumperGroup.rotation.x = f * 0.18;
      rig.frontBumperGroup.scale.z = 1 - f * 0.22;
    }
    if (rig.rearBumperGroup && !ds.rearBumperDetached) {
      const r = Math.max(ds.rearLeft, ds.rearCenter, ds.rearRight);
      rig.rearBumperGroup.rotation.z = (ds.rearRight - ds.rearLeft) * 0.16;
      rig.rearBumperGroup.rotation.x = -r * 0.18;
      rig.rearBumperGroup.scale.z = 1 - r * 0.22;
    }
    if (rig.leftDoorGroup && !ds.leftDoorDetached) {
      rig.leftDoorGroup.scale.x = 1 - ds.leftSide * 0.35;
      rig.leftDoorGroup.rotation.y = ds.leftSide * 0.12;
    }
    if (rig.rightDoorGroup && !ds.rightDoorDetached) {
      rig.rightDoorGroup.scale.x = 1 - ds.rightSide * 0.35;
      rig.rightDoorGroup.rotation.y = -ds.rightSide * 0.12;
    }
    if (rig.roofGroup) {
      rig.roofGroup.scale.y = 1 - ds.roof * 0.42;
      rig.roofGroup.rotation.x = ds.roof * 0.08;
      rig.roofGroup.rotation.z = (ds.leftSide - ds.rightSide) * 0.06;
    }

    // Glass cracks & shattered missing glass
    const applyGlass = (
      pane?: THREE.Mesh,
      crackMesh?: THREE.Mesh,
      crackMat?: THREE.MeshBasicMaterial,
      state: 0 | 1 | 2 = 0
    ) => {
      if (!pane || !crackMesh || !crackMat) return;
      if (state === 0) {
        pane.visible = true;
        crackMesh.visible = false;
      } else if (state === 1) {
        pane.visible = true;
        crackMesh.visible = true;
        if (this.textures) {
          crackMat.map = ds.frontCenter > 0.5 ? this.textures.crackHeavy : this.textures.crackMinor;
        }
        crackMat.opacity = 0.85;
      } else {
        pane.visible = false;
        crackMesh.visible = false;
      }
    };
    applyGlass(rig.windshieldMesh, rig.windshieldCrackMesh, rig.windshieldCrackMat, ds.windshieldCrack);
    applyGlass(rig.rearGlassMesh, rig.rearCrackMesh, rig.rearCrackMat, ds.rearGlassCrack);
    applyGlass(rig.leftGlassMesh, rig.leftCrackMesh, rig.leftCrackMat, ds.leftGlassCrack);
    applyGlass(rig.rightGlassMesh, rig.rightCrackMesh, rig.rightCrackMat, ds.rightGlassCrack);

    // Wheel damage: detached, flat tire squash, bent camber
    if (rig.wheelPivots && rig.wheelTires && rig.wheelBaseY !== undefined) {
      for (let i = 0; i < Math.min(ds.wheels.length, rig.wheelPivots.length); i++) {
        const wd = ds.wheels[i];
        const piv = rig.wheelPivots[i];
        const tire = rig.wheelTires[i];
        piv.visible = !wd.detached;
        if (!wd.detached) {
          const sideSign = i % 2 === 0 ? 1 : -1;
          piv.rotation.z = sideSign * wd.bent * 0.26;
          piv.position.y = wd.flat ? rig.wheelBaseY * 0.78 : rig.wheelBaseY;
          tire.scale.set(1, wd.flat ? 0.74 : 1, wd.flat ? 1.08 : 1);
        }
      }
    }
  }

  // ==========================================================================
  // DRIVING PHYSICS + MECHANICAL DAMAGE EFFECTS
  // ==========================================================================

  public updatePlayerVehicle(
    v: VehicleEntity,
    dt: number,
    input: InputState,
    colliders: BuildingCollider[],
    onImpact: (x: number, z: number, intensity: number) => void,
    isMutungo = false
  ): void {
    const spec = VEHICLE_SPECS[v.type];
    const ds = v.damage;
    const isTwoWheeler = !!spec.isTwoWheeler;

    const throttle = ds.stalled || ds.isUpsideDown || v.disabled ? 0 : input.moveY;
    const steerInput = ds.isUpsideDown || v.disabled ? 0 : -input.moveX;
    const handbrake = input.sprint;

    // Mechanical degradation modifiers
    const engineFactor = Math.max(0.32, 1 - ds.engineDamage * 0.62);
    const flatCount = ds.wheels.reduce((acc, w) => acc + (w.flat || w.detached ? 1 : 0), 0);
    const tireGripFactor = Math.max(0.45, 1 - flatCount * 0.16);
    const tireSpeedFactor = Math.max(0.55, 1 - flatCount * 0.12);

    const effectiveMaxSpeed = spec.maxSpeed * engineFactor * tireSpeedFactor;
    const effectiveAccel = spec.accel * engineFactor;
    const effectiveBrake = spec.brakeDecel * ds.brakeHealth;

    const fwdX = Math.sin(v.yaw);
    const fwdZ = Math.cos(v.yaw);
    const rightX = Math.cos(v.yaw);
    const rightZ = -Math.sin(v.yaw);

    let fwdSpeed = v.vx * fwdX + v.vz * fwdZ;
    let latSpeed = v.vx * rightX + v.vz * rightZ;

    v.braking = handbrake || (throttle < -0.1 && fwdSpeed > 1.5);
    v.isDrifting =
      !ds.isUpsideDown &&
      handbrake &&
      Math.abs(fwdSpeed) > 7.5 &&
      Math.abs(steerInput) > 0.2;

    if (throttle > 0.08) {
      fwdSpeed += effectiveAccel * throttle * dt;
      ds.pitchVel -= 0.18 * throttle * dt * 8;
    } else if (throttle < -0.08) {
      if (fwdSpeed > 1) {
        fwdSpeed -= effectiveBrake * dt;
        ds.pitchVel += 0.26 * dt * 8;
      } else {
        fwdSpeed += effectiveAccel * 0.6 * throttle * dt;
      }
    } else {
      fwdSpeed *= Math.exp((ds.isUpsideDown ? -3.4 : -1.9) * dt);
    }

    if (handbrake) {
      fwdSpeed *= Math.exp(-2.8 * dt);
    }

    // Overheating & stall trigger when engine heavily damaged
    if (ds.engineDamage > 0.55 && Math.abs(throttle) > 0.2 && !ds.stalled && !v.disabled) {
      ds.engineTemp = Math.min(1, ds.engineTemp + dt * 0.22 * ds.engineDamage);
      if (ds.engineTemp > 0.94 || Math.random() < ds.engineDamage * 0.14 * dt) {
        ds.stalled = true;
        ds.stallTimer = 1.6 + ds.engineDamage * 1.4;
      }
    } else {
      ds.engineTemp = Math.max(0, ds.engineTemp - dt * 0.12);
    }

    fwdSpeed = THREE.MathUtils.clamp(fwdSpeed, -spec.reverseSpeed, effectiveMaxSpeed);

    const steerScale = THREE.MathUtils.clamp(Math.abs(fwdSpeed) / 4.5, 0, 1);
    const speedSteerFactor = 1 - THREE.MathUtils.clamp(Math.abs(fwdSpeed) / 55, 0, 0.35);
    const dirSign = fwdSpeed >= -0.3 ? 1 : -1;

    // Flat tire wobble + alignment pull
    const wobble =
      flatCount > 0 ? Math.sin(v.wheelSpin * 0.7) * 0.08 * Math.min(2, flatCount) : 0;
    const effectiveSteerInput = steerInput + ds.steeringBias * 0.24 + wobble;

    const targetSteer = THREE.MathUtils.clamp(effectiveSteerInput * 0.55, -0.62, 0.62);
    v.steerAngle = THREE.MathUtils.damp(v.steerAngle, targetSteer, 12, dt);

    const driftTurnBoost = v.isDrifting ? 1.28 : 1.0;
    v.yaw +=
      effectiveSteerInput *
      spec.turnSpeed *
      steerScale *
      speedSteerFactor *
      driftTurnBoost *
      dirSign *
      dt;

    const baseGrip = v.isDrifting ? spec.driftGrip : spec.grip;
    const grip = baseGrip * tireGripFactor;
    latSpeed *= Math.exp(-grip * dt);

    // High-speed hard cornering rollover impulse for tall SUV/Van/Pickup
    if (!isTwoWheeler && (v.type === 'suv' || v.type === 'van' || v.type === 'pickup')) {
      const latG = Math.abs(latSpeed);
      if (latG > 11.5 && Math.abs(fwdSpeed) > 16) {
        ds.rollVel += Math.sign(latSpeed) * 0.85 * dt;
      }
    }

    const newFwdX = Math.sin(v.yaw);
    const newFwdZ = Math.cos(v.yaw);
    const newRightX = Math.cos(v.yaw);
    const newRightZ = -Math.sin(v.yaw);

    v.vx = newFwdX * fwdSpeed + newRightX * latSpeed;
    v.vz = newFwdZ * fwdSpeed + newRightZ * latSpeed;
    v.speed = fwdSpeed;

    // Update engine RPM, throttle load & multi-gear state for audio system
    const engProfile = ENGINE_AUDIO_PROFILES[v.type];
    v.engineRunning =
      engProfile.hasEngine &&
      !v.disabled &&
      !ds.exploded &&
      !ds.stalled &&
      !ds.isUpsideDown;

    if (!v.engineRunning) {
      v.throttle = THREE.MathUtils.damp(v.throttle, 0, 10, dt);
      v.rpm = THREE.MathUtils.damp(v.rpm, 0, 5.5, dt);
      v.gear = 1;
    } else {
      const rawLoad =
        throttle > 0.08
          ? throttle
          : throttle < -0.08 && fwdSpeed <= 1
          ? Math.abs(throttle) * 0.68
          : 0;
      const throttleResp = engProfile.isMotorcycle ? 18 : 11;
      v.throttle = THREE.MathUtils.damp(v.throttle, rawLoad, throttleResp, dt);

      const speedRatio = THREE.MathUtils.clamp(
        Math.abs(fwdSpeed) / Math.max(1, spec.maxSpeed),
        0,
        1.15
      );
      const gearCount = engProfile.gears;
      const prevGear = v.gear;

      // Progressive transmission curve: shorter lower gears for punchy launch, taller top gears
      const curvedSpeed = Math.pow(Math.min(1.08, speedRatio), 0.82);

      if (fwdSpeed < -0.4) {
        v.gear = 0; // Reverse
      } else {
        const gearPos = curvedSpeed * gearCount;
        const targetGear = THREE.MathUtils.clamp(Math.floor(gearPos) + 1, 1, gearCount);
        v.gear = targetGear;
      }

      const gearSpan = 1 / Math.max(1, gearCount);
      const gearLow = v.gear <= 1 ? 0 : (v.gear - 1) * gearSpan * 0.78;
      const gearHigh = Math.max(gearLow + 0.16, v.gear * gearSpan);
      const inGearRatio =
        v.gear === 0
          ? THREE.MathUtils.clamp(Math.abs(fwdSpeed) / Math.max(1, spec.reverseSpeed), 0, 1)
          : THREE.MathUtils.clamp((curvedSpeed - gearLow) / (gearHigh - gearLow), 0, 1);

      const loadBoost = v.throttle * (engProfile.isMotorcycle ? 0.24 : 0.18);
      const launchFlare =
        v.throttle *
        (1 - Math.min(1, speedRatio * 3.4)) *
        (engProfile.isMotorcycle ? 0.28 : 0.21);
      const driftBoost = v.isDrifting ? 0.16 : 0;
      const downshiftBlip = v.gear > 0 && v.gear < prevGear ? 0.18 : 0;
      const damageCap = Math.max(0.55, 1 - ds.engineDamage * 0.35);

      const targetRpm = THREE.MathUtils.clamp(
        (engProfile.idleRpm +
          inGearRatio * (engProfile.shiftRpm - engProfile.idleRpm) +
          loadBoost +
          launchFlare +
          driftBoost +
          downshiftBlip) *
          damageCap,
        engProfile.idleRpm * 0.88,
        1.0
      );

      const upshifted = v.gear > prevGear && prevGear > 0;
      const rate =
        targetRpm > v.rpm
          ? engProfile.rpmRiseRate * (0.75 + v.throttle * 0.5)
          : upshifted
          ? engProfile.isMotorcycle
            ? 14
            : 9.5
          : engProfile.rpmFallRate;
      v.rpm = THREE.MathUtils.damp(v.rpm, targetRpm, rate, dt);
    }

    // Subtle murram gravel chatter & pothole suspension bounce in Mutungo
    if (isMutungo && Math.abs(fwdSpeed) > 4.5 && !ds.isUpsideDown) {
      const roadInfo = distToMutungoRoads(v.x, v.z);
      if (roadInfo.road.surface === 'murram' || roadInfo.clearance > 0.3) {
        const rough = Math.min(1, Math.abs(fwdSpeed) / 22);
        ds.pitchVel += Math.sin(v.wheelSpin * 1.9 + v.id) * 0.24 * rough * dt * 8;
        ds.rollVel += Math.cos(v.wheelSpin * 1.5 + v.id) * 0.18 * rough * dt * 8;
      }
      for (let p = 0; p < MUTUNGO_POTHOLES.length; p++) {
        const ph = MUTUNGO_POTHOLES[p];
        const pdx = v.x - ph.x;
        const pdz = v.z - ph.z;
        if (pdx * pdx + pdz * pdz < ph.rx * ph.rx) {
          const bump = Math.min(1.5, Math.abs(fwdSpeed) / 14);
          ds.pitchVel += (Math.sin(v.wheelSpin * 3) > 0 ? 1 : -1) * 1.65 * bump * dt * 10;
          ds.rollVel += (ph.x % 2 === 0 ? 1 : -1) * 1.2 * bump * dt * 10;
          break;
        }
      }
    }

    this.integrateAndCollide(v, dt, colliders, onImpact);
  }

  public integrateAndCollide(
    v: VehicleEntity,
    dt: number,
    colliders: BuildingCollider[],
    onImpact?: (x: number, z: number, intensity: number, hitX?: number, hitZ?: number) => void
  ): void {
    const spec = VEHICLE_SPECS[v.type];
    const colRadius = Math.max(0.62, spec.width * 0.62);

    v.x += v.vx * dt;
    v.z += v.vz * dt;

    resolveCircleBuildings(v, colRadius, colliders, _push);
    if (_push.hit) {
      const impact = Math.abs(v.vx * _push.nx + v.vz * _push.nz);
      const dot = v.vx * _push.nx + v.vz * _push.nz;
      if (dot < 0) {
        v.vx -= 1.35 * dot * _push.nx;
        v.vz -= 1.35 * dot * _push.nz;
        v.vx *= 0.65;
        v.vz *= 0.65;
      }
      if (impact > 4.5 && onImpact) {
        const hitX = v.x - _push.nx * colRadius;
        const hitZ = v.z - _push.nz * colRadius;
        onImpact(v.x, v.z, Math.min(1.6, impact / 17), hitX, hitZ);
      }
    }

    if (clampToWorldBounds(v, colRadius)) {
      v.vx *= -0.35;
      v.vz *= -0.35;
    }

    const targetY = groundHeightAt(v.x, v.z);
    v.y = THREE.MathUtils.damp(v.y, targetY, 18, dt);

    v.wheelSpin += v.speed * dt * 2.8;
    this.syncVehicleRig(v, dt);
  }

  public resolveVehicleCollisions(
    dt: number,
    onCrash: (a: VehicleEntity, b: VehicleEntity, intensity: number, hitX: number, hitZ: number) => void
  ): void {
    for (let i = 0; i < this.vehicles.length; i++) {
      const a = this.vehicles[i];
      const radA = Math.max(0.62, VEHICLE_SPECS[a.type].width * 0.62);
      for (let j = i + 1; j < this.vehicles.length; j++) {
        const b = this.vehicles[j];
        const radB = Math.max(0.62, VEHICLE_SPECS[b.type].width * 0.62);
        const minDist = radA + radB + 0.3;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const distSq = dx * dx + dz * dz;
        if (distSq >= minDist * minDist || distSq < 1e-6) continue;

        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;

        const massA = VEHICLE_SPECS[a.type].mass;
        const massB = VEHICLE_SPECS[b.type].mass;
        const totalMass = massA + massB;

        a.x -= nx * overlap * (massB / totalMass);
        a.z -= nz * overlap * (massB / totalMass);
        b.x += nx * overlap * (massA / totalMass);
        b.z += nz * overlap * (massA / totalMass);

        const rvx = b.vx - a.vx;
        const rvz = b.vz - a.vz;
        const velAlongNormal = rvx * nx + rvz * nz;

        if (velAlongNormal < 0) {
          const restitution = 0.45;
          const impulse = (-(1 + restitution) * velAlongNormal) / (1 / massA + 1 / massB);
          const ix = impulse * nx;
          const iz = impulse * nz;

          a.vx -= ix / massA;
          a.vz -= iz / massA;
          b.vx += ix / massB;
          b.vz += iz / massB;

          const relSpeed = -velAlongNormal;
          if (relSpeed > 4.0) {
            const hitX = a.x + nx * radA;
            const hitZ = a.z + nz * radA;
            onCrash(a, b, Math.min(1.7, relSpeed / 15), hitX, hitZ);
          }
        }
        a.speed = a.vx * Math.sin(a.yaw) + a.vz * Math.cos(a.yaw);
        b.speed = b.vx * Math.sin(b.yaw) + b.vz * Math.cos(b.yaw);
        void dt;
      }
    }
  }

  public updateEffectsAndKinematics(
    dt: number,
    camX: number,
    camZ: number,
    fx?: VehicleEffectsPool,
    onRoofImpact?: (v: VehicleEntity) => void
  ): void {
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const ds = v.damage;
      const isTwoWheeler = !!VEHICLE_SPECS[v.type].isTwoWheeler;

      // Stall cooldown recovery
      if (ds.stalled && !v.disabled) {
        ds.stallTimer -= dt;
        if (ds.stallTimer <= 0) {
          ds.stalled = false;
          ds.engineTemp = Math.min(ds.engineTemp, 0.55);
        }
      }

      // Spring-damper suspension & pitch/roll + rollover physics
      if (!isTwoWheeler) {
        // Pitch spring
        ds.pitchVel += (-ds.pitchAngle * 42 - ds.pitchVel * 7) * dt;
        ds.pitchAngle = THREE.MathUtils.clamp(ds.pitchAngle + ds.pitchVel * dt, -0.35, 0.35);

        // Suspension vertical bounce
        ds.suspVel += (-ds.suspBounce * 60 - ds.suspVel * 8) * dt;
        ds.suspBounce = THREE.MathUtils.clamp(ds.suspBounce + ds.suspVel * dt, -0.2, 0.25);

        // Rollover detection vs upright spring
        if (!ds.isUpsideDown) {
          if (Math.abs(ds.rollAngle) > 0.78) {
            // Tip over onto roof!
            ds.isUpsideDown = true;
            ds.rollVel += Math.sign(ds.rollAngle) * 2.8;
            onRoofImpact?.(v);
          } else {
            ds.rollVel += (-ds.rollAngle * 38 - ds.rollVel * 6.5) * dt;
            ds.rollAngle += ds.rollVel * dt;
          }
        } else {
          // Rest upside down at PI (or -PI)
          const targetInv = ds.rollAngle >= 0 ? Math.PI : -Math.PI;
          ds.rollVel += ((targetInv - ds.rollAngle) * 24 - ds.rollVel * 7.5) * dt;
          ds.rollAngle += ds.rollVel * dt;
        }
      }

      const dx = v.x - camX;
      const dz = v.z - camZ;
      const distSq = dx * dx + dz * dz;

      // Close-range LOD for interior micro-details, pedals, louvers & wipers
      if (v.rig.detailGroup) {
        v.rig.detailGroup.visible = distSq < 68 * 68;
      }

      // Sync visual deformation if dirty
      if (ds.visualDirty) {
        this.syncVehicleDamageVisuals(v, distSq);
      }

      // Smoke & Fire Particles (only within 95m)
      if (fx && distSq < 95 * 95) {
        const pct = v.health / Math.max(1, v.maxHealth);
        const hoodY = v.y + (ds.isUpsideDown ? 0.35 : 0.95);
        const hoodOff = VEHICLE_SPECS[v.type].length * 0.32;
        const hx = v.x + Math.sin(v.yaw) * hoodOff;
        const hz = v.z + Math.cos(v.yaw) * hoodOff;

        if (ds.exploded || pct <= 0.16) {
          // Heavy dark smoke + active flames
          ds.smokeAccum += dt * (ds.exploded ? 6 : 9);
          ds.fireAccum += dt * (ds.exploded ? 5 : 11);
          if (ds.smokeAccum >= 1) {
            ds.smokeAccum = 0;
            fx.spawnSmoke(hx, hoodY, hz, true);
          }
          if (ds.fireAccum >= 1) {
            ds.fireAccum = 0;
            fx.spawnFlame(hx, hoodY - 0.1, hz);
          }
        } else if (pct <= 0.5) {
          // Light -> Dark grey smoke from damaged engine
          ds.smokeAccum += dt * (pct <= 0.32 ? 6.5 : 3.2);
          if (ds.smokeAccum >= 1) {
            ds.smokeAccum = 0;
            fx.spawnSmoke(hx, hoodY, hz, pct <= 0.32);
          }
        }
      }
    }
  }

  public updateLightsAndVisuals(
    isNight: boolean,
    timeSec: number,
    wantedLevel: number
  ): void {
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const ds = v.damage;

      if (ds.exploded || v.disabled) {
        v.rig.headlightMat.emissiveIntensity = 0;
        v.rig.taillightMat.emissiveIntensity = 0;
        if (v.rig.reverseLightMat) v.rig.reverseLightMat.emissiveIntensity = 0;
        if (v.rig.interiorGlowMat) v.rig.interiorGlowMat.emissiveIntensity = 0;
        if (v.rig.sirenRedMat) v.rig.sirenRedMat.emissiveIntensity = 0;
        if (v.rig.sirenBlueMat) v.rig.sirenBlueMat.emissiveIntensity = 0;
        continue;
      }

      const bothHlBroken = ds.hlLeftBroken && ds.hlRightBroken;
      const anyHlBroken = ds.hlLeftBroken || ds.hlRightBroken;
      const flicker =
        anyHlBroken && Math.sin(timeSec * 31 + v.id * 7) > 0.72 ? 0.25 : 1.0;

      v.rig.headlightMat.emissiveIntensity = bothHlBroken
        ? 0
        : (v.occupiedByPlayer || isNight ? (isNight ? 2.4 : 0.8) : 0.25) *
          (anyHlBroken ? 0.6 : 1) *
          flicker;

      v.rig.taillightMat.emissiveIntensity =
        ds.tlLeftBroken && ds.tlRightBroken
          ? 0
          : v.braking
          ? 2.8
          : isNight
          ? 1.1
          : 0.35;

      if (v.rig.reverseLightMat) {
        v.rig.reverseLightMat.emissiveIntensity = v.speed < -0.5 ? 2.4 : 0.08;
      }

      if (v.rig.interiorGlowMat) {
        v.rig.interiorGlowMat.emissiveIntensity = isNight ? 0.9 : 0.35;
      }

      if (v.type === 'police' && v.rig.sirenRedMat && v.rig.sirenBlueMat) {
        if (wantedLevel > 0) {
          const flash = Math.sin(timeSec * 18 + v.id) > 0;
          v.rig.sirenRedMat.emissiveIntensity = flash ? 3.2 : 0.2;
          v.rig.sirenBlueMat.emissiveIntensity = flash ? 0.2 : 3.2;
        } else {
          v.rig.sirenRedMat.emissiveIntensity = 0.35;
          v.rig.sirenBlueMat.emissiveIntensity = 0.35;
        }
      }
    }
  }

  public syncVehicleRig(v: VehicleEntity, dt: number): void {
    const ds = v.damage;
    const isBike = !!VEHICLE_SPECS[v.type].isTwoWheeler;

    const flipLift = ds.isUpsideDown ? VEHICLE_SPECS[v.type].height * 0.78 : 0;
    v.rig.group.position.set(v.x, v.y + ds.suspBounce + flipLift, v.z);
    v.rig.group.rotation.y = v.yaw;

    // Front wheel steer & all wheel spin
    v.rig.frontLeftPivot.rotation.y = v.steerAngle;
    v.rig.frontRightPivot.rotation.y = v.steerAngle;
    for (let w = 0; w < v.rig.wheelMeshes.length; w++) {
      v.rig.wheelMeshes[w].rotation.x = v.wheelSpin;
    }

    // Interior steering wheel rotation synced to player/AI steering
    if (v.rig.steeringWheelPivot) {
      v.rig.steeringWheelPivot.rotation.z = v.steerAngle * 2.2;
    }

    // Chassis lean / rollover + pitch dive
    const speedFactor = Math.min(1, Math.abs(v.speed) / (isBike ? 10 : 14));
    const maxRoll = isBike ? 0.52 : 0.11;
    const turnRoll = -v.steerAngle * speedFactor * maxRoll;
    const targetRoll = isBike ? turnRoll : turnRoll + ds.rollAngle;

    if (ds.isUpsideDown) {
      v.rig.chassisGroup.rotation.z = ds.rollAngle;
    } else {
      v.rig.chassisGroup.rotation.z = THREE.MathUtils.damp(
        v.rig.chassisGroup.rotation.z,
        targetRoll,
        10,
        dt
      );
    }
    v.rig.chassisGroup.rotation.x = ds.pitchAngle;

    // Animate NPC rider on traffic motorcycles
    if (v.npcRiderRig && v.npcRiderMem && !v.occupiedByPlayer) {
      updateCharacterAnimation(v.npcRiderRig, v.npcRiderMem, {
        state: 'ride_moto',
        dt,
        elapsed: 0,
        speed: v.speed,
        steerAngle: v.steerAngle,
      });
    }
  }
}
