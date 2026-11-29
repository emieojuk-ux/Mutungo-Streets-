import * as THREE from 'three';
import { VehicleConditionStage } from './types';

// ============================================================================
// VEHICLE CONDITION, LOCALIZED DAMAGE, DEBRIS PHYSICS & SMOKE/FIRE POOL
// ============================================================================

export type PaintFinish = 'gloss' | 'metallic' | 'matte';

export type ImpactZone =
  | 'front_left'
  | 'front_center'
  | 'front_right'
  | 'rear_left'
  | 'rear_center'
  | 'rear_right'
  | 'left_side'
  | 'right_side'
  | 'roof'
  | 'undercarriage';

export interface WheelDamageState {
  flat: boolean;
  bent: number; // 0..1 camber/toe misalignment
  detached: boolean;
}

export interface VehicleDamageState {
  // Localized zone damage 0..1
  frontLeft: number;
  frontCenter: number;
  frontRight: number;
  rearLeft: number;
  rearCenter: number;
  rearRight: number;
  leftSide: number;
  rightSide: number;
  roof: number;
  undercarriage: number;

  // Per-wheel state (0: FL, 1: FR, 2: RL, 3: RR)
  wheels: WheelDamageState[];

  // Mechanical state
  engineDamage: number; // 0..1
  engineTemp: number; // 0..1
  stalled: boolean;
  stallTimer: number;
  brakeHealth: number; // 1 = full, 0.25 = worn
  steeringBias: number; // -1..1 pull left/right
  transmissionSlip: number; // 0..1

  // Surface / Paint wear
  paintFinish: PaintFinish;
  baseColor: number;
  transferColor: number | null;
  dirtLevel: number; // 0..1
  rustLevel: number; // 0..1
  scratchLevel: number; // 0..1
  charred: boolean;

  // Glass damage: 0 = intact, 1 = cracked, 2 = shattered/missing
  windshieldCrack: 0 | 1 | 2;
  rearGlassCrack: 0 | 1 | 2;
  leftGlassCrack: 0 | 1 | 2;
  rightGlassCrack: 0 | 1 | 2;

  // Detached part flags
  frontBumperDetached: boolean;
  rearBumperDetached: boolean;
  hoodDetached: boolean;
  trunkDetached: boolean;
  leftDoorDetached: boolean;
  rightDoorDetached: boolean;
  leftMirrorDetached: boolean;
  rightMirrorDetached: boolean;
  spoilerDetached: boolean;
  exhaustDetached: boolean;

  // Light breakage
  hlLeftBroken: boolean;
  hlRightBroken: boolean;
  tlLeftBroken: boolean;
  tlRightBroken: boolean;

  // Crash suspension, pitch & rollover kinematics
  rollAngle: number;
  rollVel: number;
  pitchAngle: number;
  pitchVel: number;
  suspBounce: number;
  suspVel: number;
  isUpsideDown: boolean;
  exploded: boolean;

  // Dirty flag so visual mesh sync runs only on state change
  visualDirty: boolean;
  smokeAccum: number;
  fireAccum: number;
}

export function createDamageState(
  baseColor: number,
  paintFinish: PaintFinish = 'gloss',
  preset: 'clean' | 'scuffed' | 'weathered' | 'wrecked' = 'clean'
): VehicleDamageState {
  const ds: VehicleDamageState = {
    frontLeft: 0,
    frontCenter: 0,
    frontRight: 0,
    rearLeft: 0,
    rearCenter: 0,
    rearRight: 0,
    leftSide: 0,
    rightSide: 0,
    roof: 0,
    undercarriage: 0,
    wheels: [
      { flat: false, bent: 0, detached: false },
      { flat: false, bent: 0, detached: false },
      { flat: false, bent: 0, detached: false },
      { flat: false, bent: 0, detached: false },
    ],
    engineDamage: 0,
    engineTemp: 0,
    stalled: false,
    stallTimer: 0,
    brakeHealth: 1,
    steeringBias: 0,
    transmissionSlip: 0,
    paintFinish,
    baseColor,
    transferColor: null,
    dirtLevel: 0,
    rustLevel: 0,
    scratchLevel: 0,
    charred: false,
    windshieldCrack: 0,
    rearGlassCrack: 0,
    leftGlassCrack: 0,
    rightGlassCrack: 0,
    frontBumperDetached: false,
    rearBumperDetached: false,
    hoodDetached: false,
    trunkDetached: false,
    leftDoorDetached: false,
    rightDoorDetached: false,
    leftMirrorDetached: false,
    rightMirrorDetached: false,
    spoilerDetached: false,
    exhaustDetached: false,
    hlLeftBroken: false,
    hlRightBroken: false,
    tlLeftBroken: false,
    tlRightBroken: false,
    rollAngle: 0,
    rollVel: 0,
    pitchAngle: 0,
    pitchVel: 0,
    suspBounce: 0,
    suspVel: 0,
    isUpsideDown: false,
    exploded: false,
    visualDirty: true,
    smokeAccum: 0,
    fireAccum: 0,
  };

  if (preset === 'scuffed') {
    ds.dirtLevel = 0.35;
    ds.scratchLevel = 0.25;
    ds.frontRight = 0.18;
    ds.rearLeft = 0.14;
  } else if (preset === 'weathered') {
    ds.dirtLevel = 0.68;
    ds.rustLevel = 0.38;
    ds.scratchLevel = 0.55;
    ds.leftSide = 0.28;
    ds.frontCenter = 0.22;
    ds.windshieldCrack = 1;
    ds.engineDamage = 0.18;
  } else if (preset === 'wrecked') {
    ds.frontLeft = 0.85;
    ds.frontCenter = 0.95;
    ds.frontRight = 0.78;
    ds.rearCenter = 0.65;
    ds.leftSide = 0.75;
    ds.rightSide = 0.7;
    ds.roof = 0.6;
    ds.engineDamage = 1;
    ds.charred = true;
    ds.rustLevel = 0.72;
    ds.dirtLevel = 0.85;
    ds.scratchLevel = 1;
    ds.windshieldCrack = 2;
    ds.rearGlassCrack = 2;
    ds.leftGlassCrack = 2;
    ds.rightGlassCrack = 1;
    ds.frontBumperDetached = true;
    ds.leftMirrorDetached = true;
    ds.hlLeftBroken = true;
    ds.hlRightBroken = true;
    ds.tlLeftBroken = true;
    ds.wheels[0].flat = true;
    ds.wheels[0].bent = 0.65;
    ds.wheels[3].detached = true;
  }

  return ds;
}

export function resetDamageState(ds: VehicleDamageState): void {
  ds.frontLeft = 0;
  ds.frontCenter = 0;
  ds.frontRight = 0;
  ds.rearLeft = 0;
  ds.rearCenter = 0;
  ds.rearRight = 0;
  ds.leftSide = 0;
  ds.rightSide = 0;
  ds.roof = 0;
  ds.undercarriage = 0;
  for (let i = 0; i < ds.wheels.length; i++) {
    ds.wheels[i].flat = false;
    ds.wheels[i].bent = 0;
    ds.wheels[i].detached = false;
  }
  ds.engineDamage = 0;
  ds.engineTemp = 0;
  ds.stalled = false;
  ds.stallTimer = 0;
  ds.brakeHealth = 1;
  ds.steeringBias = 0;
  ds.transmissionSlip = 0;
  ds.transferColor = null;
  ds.dirtLevel = 0;
  ds.rustLevel = 0;
  ds.scratchLevel = 0;
  ds.charred = false;
  ds.windshieldCrack = 0;
  ds.rearGlassCrack = 0;
  ds.leftGlassCrack = 0;
  ds.rightGlassCrack = 0;
  ds.frontBumperDetached = false;
  ds.rearBumperDetached = false;
  ds.hoodDetached = false;
  ds.trunkDetached = false;
  ds.leftDoorDetached = false;
  ds.rightDoorDetached = false;
  ds.leftMirrorDetached = false;
  ds.rightMirrorDetached = false;
  ds.spoilerDetached = false;
  ds.exhaustDetached = false;
  ds.hlLeftBroken = false;
  ds.hlRightBroken = false;
  ds.tlLeftBroken = false;
  ds.tlRightBroken = false;
  ds.rollAngle = 0;
  ds.rollVel = 0;
  ds.pitchAngle = 0;
  ds.pitchVel = 0;
  ds.suspBounce = 0;
  ds.suspVel = 0;
  ds.isUpsideDown = false;
  ds.exploded = false;
  ds.visualDirty = true;
  ds.smokeAccum = 0;
  ds.fireAccum = 0;
}

export function getConditionStage(
  health: number,
  maxHealth: number,
  ds: VehicleDamageState
): VehicleConditionStage {
  const pct = (health / Math.max(1, maxHealth)) * 100;
  const maxZone = Math.max(
    ds.frontLeft,
    ds.frontCenter,
    ds.frontRight,
    ds.rearLeft,
    ds.rearCenter,
    ds.rearRight,
    ds.leftSide,
    ds.rightSide,
    ds.roof
  );
  if (pct <= 0 || ds.exploded) return 'Wrecked';
  if (pct <= 15) return 'Critical';
  if (pct <= 31) return 'Severe';
  if (pct <= 51) return 'Heavy';
  if (pct <= 71) return 'Moderate';
  if (pct <= 86) return 'Minor';
  if (pct < 99 || maxZone > 0.06) return 'Very Light';
  return 'Showroom';
}

export function classifyImpactZone(
  vx: number,
  vz: number,
  yaw: number,
  hitX: number,
  hitZ: number,
  halfWidth: number,
  halfLen: number,
  isRoof = false,
  isUndercarriage = false
): ImpactZone {
  if (isRoof) return 'roof';
  if (isUndercarriage) return 'undercarriage';

  const dx = hitX - vx;
  const dz = hitZ - vz;
  const fwdX = Math.sin(yaw);
  const fwdZ = Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);

  const localZ = (dx * fwdX + dz * fwdZ) / Math.max(0.5, halfLen);
  const localX = (dx * rightX + dz * rightZ) / Math.max(0.4, halfWidth);

  if (localZ > 0.42) {
    if (localX < -0.35) return 'front_left';
    if (localX > 0.35) return 'front_right';
    return 'front_center';
  }
  if (localZ < -0.42) {
    if (localX < -0.35) return 'rear_left';
    if (localX > 0.35) return 'rear_right';
    return 'rear_center';
  }
  return localX < 0 ? 'left_side' : 'right_side';
}

// ============================================================================
// DETACHED VEHICLE DEBRIS POOL (Capped, Zero-Leak Ground Bouncing)
// ============================================================================

interface DebrisPiece {
  mesh: THREE.Mesh;
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  life: number;
}

const _debrisBoxGeo = new THREE.BoxGeometry(1, 1, 1);

export class DebrisPool {
  private items: DebrisPiece[] = [];
  private cursor = 0;
  private scene: THREE.Scene;
  private readonly maxItems = 26;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    for (let i = 0; i < this.maxItems; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.6,
        metalness: 0.25,
      });
      const mesh = new THREE.Mesh(_debrisBoxGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.items.push({
        mesh,
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        life: 0,
      });
    }
  }

  public spawnPart(
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    colorHex: number,
    vx: number,
    vy: number,
    vz: number
  ): void {
    const d = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.maxItems;

    d.active = true;
    d.x = x;
    d.y = y;
    d.z = z;
    d.vx = vx + (Math.random() - 0.5) * 4.5;
    d.vy = vy + 2.4 + Math.random() * 3.5;
    d.vz = vz + (Math.random() - 0.5) * 4.5;
    d.rx = (Math.random() - 0.5) * 8;
    d.ry = (Math.random() - 0.5) * 8;
    d.rz = (Math.random() - 0.5) * 8;
    d.life = 14.0;

    d.mesh.scale.set(sx, sy, sz);
    d.mesh.position.set(x, y, z);
    (d.mesh.material as THREE.MeshStandardMaterial).color.setHex(colorHex);
    d.mesh.visible = true;
  }

  public update(dt: number): void {
    for (let i = 0; i < this.items.length; i++) {
      const d = this.items[i];
      if (!d.active) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.active = false;
        d.mesh.visible = false;
        continue;
      }

      if (d.y > 0.16 || Math.abs(d.vy) > 0.4 || Math.abs(d.vx) > 0.15 || Math.abs(d.vz) > 0.15) {
        d.vy -= 18 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        d.mesh.rotation.x += d.rx * dt;
        d.mesh.rotation.y += d.ry * dt;
        d.mesh.rotation.z += d.rz * dt;

        if (d.y < 0.14) {
          d.y = 0.14;
          d.vy = Math.abs(d.vy) > 1.6 ? -d.vy * 0.36 : 0;
          d.vx *= 0.68;
          d.vz *= 0.68;
          d.rx *= 0.6;
          d.ry *= 0.6;
          d.rz *= 0.6;
        }
        d.mesh.position.set(d.x, d.y, d.z);
      }
    }
  }

  public clear(): void {
    for (const d of this.items) {
      d.active = false;
      d.mesh.visible = false;
    }
  }

  public dispose(): void {
    for (const d of this.items) {
      this.scene.remove(d.mesh);
      (d.mesh.material as THREE.Material).dispose();
    }
    this.items = [];
  }
}

// ============================================================================
// VEHICLE SMOKE, FIRE, SPARKS & GLASS SHARDS POOL (InstancedMesh, Zero-GC)
// ============================================================================

interface EffectParticle {
  active: boolean;
  kind: 'smoke' | 'fire' | 'spark' | 'glass';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  color: THREE.Color;
}

export class VehicleEffectsPool {
  private mesh: THREE.InstancedMesh;
  private items: EffectParticle[] = [];
  private cursor = 0;
  private dummy = new THREE.Object3D();
  private capacity: number;
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene, capacity = 160) {
    this.scene = scene;
    this.capacity = capacity;
    const geo = new THREE.DodecahedronGeometry(0.28, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(capacity * 3),
      3
    );

    for (let i = 0; i < capacity; i++) {
      this.items.push({
        active: false,
        kind: 'smoke',
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        startScale: 0.1,
        endScale: 0.1,
        color: new THREE.Color(0xffffff),
      });
      this.dummy.position.set(0, -100, 0);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, this.items[i].color);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);
  }

  private emitOne(
    kind: EffectParticle['kind'],
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    startScale: number,
    endScale: number,
    colorHex: number
  ): void {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % this.capacity;
    const p = this.items[idx];
    p.active = true;
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = life;
    p.maxLife = life;
    p.startScale = startScale;
    p.endScale = endScale;
    p.color.setHex(colorHex);
    this.mesh.setColorAt(idx, p.color);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public spawnSmoke(x: number, y: number, z: number, dark = false): void {
    this.emitOne(
      'smoke',
      x + (Math.random() - 0.5) * 0.35,
      y,
      z + (Math.random() - 0.5) * 0.35,
      (Math.random() - 0.5) * 0.8,
      1.6 + Math.random() * 1.4,
      (Math.random() - 0.5) * 0.8,
      0.9 + Math.random() * 0.7,
      0.65,
      2.3,
      dark ? 0x1e293b : 0x94a3b8
    );
  }

  public spawnFlame(x: number, y: number, z: number): void {
    const col = Math.random() > 0.45 ? 0xf97316 : 0xfacc15;
    this.emitOne(
      'fire',
      x + (Math.random() - 0.5) * 0.45,
      y,
      z + (Math.random() - 0.5) * 0.45,
      (Math.random() - 0.5) * 0.7,
      2.2 + Math.random() * 1.8,
      (Math.random() - 0.5) * 0.7,
      0.34 + Math.random() * 0.24,
      0.85,
      0.2,
      col
    );
  }

  public spawnSparks(x: number, y: number, z: number, count = 6): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 6;
      this.emitOne(
        'spark',
        x,
        y,
        z,
        Math.cos(ang) * spd,
        2.0 + Math.random() * 4.0,
        Math.sin(ang) * spd,
        0.24 + Math.random() * 0.2,
        0.28,
        0.04,
        0xfef08a
      );
    }
  }

  public spawnGlassShards(x: number, y: number, z: number, count = 8): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 5.0;
      this.emitOne(
        'glass',
        x,
        y,
        z,
        Math.cos(ang) * spd,
        1.8 + Math.random() * 3.5,
        Math.sin(ang) * spd,
        0.45 + Math.random() * 0.3,
        0.34,
        0.08,
        0xe0f2fe
      );
    }
  }

  public update(dt: number): void {
    let changed = false;
    for (let i = 0; i < this.capacity; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      changed = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      if (p.kind === 'spark' || p.kind === 'glass') {
        p.vy -= 16 * dt;
      } else {
        p.vx *= Math.exp(-1.5 * dt);
        p.vz *= Math.exp(-1.5 * dt);
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      if ((p.kind === 'spark' || p.kind === 'glass') && p.y < 0.08) {
        p.y = 0.08;
        p.vy *= -0.35;
      }

      const u = 1 - p.life / p.maxLife;
      const s = THREE.MathUtils.lerp(p.startScale, p.endScale, u);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(u * 4, u * 3, 0);
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (changed) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public clear(): void {
    for (let i = 0; i < this.capacity; i++) {
      this.items[i].active = false;
      this.dummy.position.set(0, -100, 0);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
