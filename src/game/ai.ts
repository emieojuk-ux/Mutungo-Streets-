import * as THREE from 'three';
import {
  CharacterAnimMemory,
  createAnimMemory,
  resetCharacterPose,
  updateCharacterAnimation,
} from './characterAnimator';
import {
  BLOCK_COORDS,
  ROAD_COORDS,
  SIDEWALK_HEIGHT,
  VEHICLE_SPECS,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
} from './constants';
import { CharacterRig, createCharacterRig } from './models';
import {
  MUTUNGO_ROADS,
  MUTUNGO_TRAFFIC_ROUTES,
  mutungoTerrainHeight,
} from './mutungoLayout';
import { clampToWorldBounds, CollisionPush, groundHeightAt, resolveCircleBuildings } from './physics';
import { WorldMapId } from './types';
import { VehicleEntity, VehicleManager } from './vehicles';
import { BuildingCollider } from './world';

// ============================================================================
// AI MODULE — Traffic Cars, Sidewalk Pedestrians & 1-3 Star Police Pursuit
// ============================================================================

export interface Pedestrian {
  rig: CharacterRig;
  animMem: CharacterAnimMemory;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  walkSpeed: number;
  state: 'walk' | 'idle' | 'flee' | 'down' | 'getup';
  stateTimer: number;
  turnCooldown: number;
  downPhase: 'impact' | 'fall' | 'rest';
  downElapsed: number;
  downDir: 1 | -1;
  downRoll: number;
}

const _push: CollisionPush = { hit: false, nx: 0, nz: 0 };

const PED_SHIRTS = [0x38bdf8, 0xf472b6, 0xa3e635, 0xfacc15, 0xf8fafc, 0xc084fc, 0xfb7185, 0x2dd4bf];
const PED_PANTS = [0x1e293b, 0x334155, 0x3f3f46, 0x475569, 0x1e3a5f];
const PED_SKINS = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
const PED_SHOES = [0x18181b, 0x334155, 0x7c2d12, 0xf8fafc];

export class AIManager {
  public pedestrians: Pedestrian[] = [];
  public policeVehicles: VehicleEntity[] = [];
  public wantedLevel = 0; // 0..3
  public peakWanted = 0;
  public wantedEvadeTimer = 0;
  public readonly evadeDuration = 11.0;

  private scene: THREE.Scene;
  private shadowTex: THREE.Texture;
  private castShadow: boolean;
  private spawnCooldown = 0;

  constructor(scene: THREE.Scene, shadowTex: THREE.Texture, castShadow: boolean) {
    this.scene = scene;
    this.shadowTex = shadowTex;
    this.castShadow = castShadow;
  }

  public spawnPedestrians(count = 24, worldId: WorldMapId = 'city'): void {
    this.clearPedestrians();
    for (let i = 0; i < count; i++) {
      const rig = createCharacterRig({
        shirtColor: PED_SHIRTS[i % PED_SHIRTS.length],
        pantsColor: PED_PANTS[i % PED_PANTS.length],
        skinColor: PED_SKINS[i % PED_SKINS.length],
        hairColor: i % 3 === 0 ? 0x451a03 : i % 3 === 1 ? 0x18181b : 0x713f12,
        shoeColor: PED_SHOES[i % PED_SHOES.length],
        hairStyle: (i % 3) as 0 | 1 | 2,
        hasBackpack: i % 3 === 0,
        hasShades: i % 5 === 0,
        shadowTex: this.shadowTex,
        castShadow: this.castShadow,
      });
      this.scene.add(rig.group);
      const ped: Pedestrian = {
        rig,
        animMem: createAnimMemory(i + 1),
        x: 0,
        y: SIDEWALK_HEIGHT,
        z: 0,
        vx: 0,
        vz: 0,
        yaw: 0,
        walkSpeed: 1.85 + Math.random() * 0.9,
        state: 'walk',
        stateTimer: 0,
        turnCooldown: 1 + Math.random() * 4,
        downPhase: 'impact',
        downElapsed: 0,
        downDir: -1,
        downRoll: 0,
      };
      if (worldId === 'mutungo') {
        this.placePedOnMutungoRoad(ped, i);
      } else {
        this.placePedOnSidewalk(ped, i);
      }
      this.pedestrians.push(ped);
    }
  }

  private placePedOnMutungoRoad(ped: Pedestrian, seed = 0): void {
    const road = MUTUNGO_ROADS[seed % MUTUNGO_ROADS.length];
    const pts = road.points;
    const segIdx = seed % Math.max(1, pts.length - 1);
    const a = pts[segIdx];
    const b = pts[Math.min(pts.length - 1, segIdx + 1)];
    const t = 0.25 + (seed % 5) * 0.14;
    const sideSign = seed % 2 === 0 ? 1 : -1;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    ped.x = a[0] + dx * t + nx * sideSign * (road.width * 0.42);
    ped.z = a[1] + dz * t + nz * sideSign * (road.width * 0.42);
    ped.y = mutungoTerrainHeight(ped.x, ped.z);
    ped.yaw = Math.atan2(dx, dz) + (seed % 2 === 0 ? 0 : Math.PI);
    ped.state = 'walk';
    ped.vx = 0;
    ped.vz = 0;
    resetCharacterPose(ped.rig);
    ped.rig.group.rotation.set(0, ped.yaw, 0);
    ped.rig.group.position.set(ped.x, ped.y, ped.z);
  }

  private placePedOnSidewalk(ped: Pedestrian, seed = 0): void {
    const bx = BLOCK_COORDS[Math.floor((seed + Math.random() * 8) % BLOCK_COORDS.length)];
    const bz = BLOCK_COORDS[Math.floor(Math.random() * BLOCK_COORDS.length)];
    const edge = Math.floor(Math.random() * 4);
    const offset = 12.4;
    if (edge === 0) {
      ped.x = bx - offset;
      ped.z = bz + (Math.random() - 0.5) * 18;
      ped.yaw = 0;
    } else if (edge === 1) {
      ped.x = bx + offset;
      ped.z = bz + (Math.random() - 0.5) * 18;
      ped.yaw = Math.PI;
    } else if (edge === 2) {
      ped.x = bx + (Math.random() - 0.5) * 18;
      ped.z = bz - offset;
      ped.yaw = Math.PI * 0.5;
    } else {
      ped.x = bx + (Math.random() - 0.5) * 18;
      ped.z = bz + offset;
      ped.yaw = -Math.PI * 0.5;
    }
    ped.y = groundHeightAt(ped.x, ped.z);
    ped.state = 'walk';
    ped.vx = 0;
    ped.vz = 0;
    resetCharacterPose(ped.rig);
    ped.rig.group.rotation.set(0, ped.yaw, 0);
    ped.rig.group.position.set(ped.x, ped.y, ped.z);
  }

  public clearPedestrians(): void {
    for (const p of this.pedestrians) {
      this.scene.remove(p.rig.group);
    }
    this.pedestrians = [];
  }

  public addWantedStar(
    levelBump: number,
    onStarUp: (newLevel: number) => void
  ): void {
    const prev = this.wantedLevel;
    this.wantedLevel = Math.min(3, Math.max(this.wantedLevel, levelBump));
    if (this.wantedLevel > this.peakWanted) {
      this.peakWanted = this.wantedLevel;
    }
    this.wantedEvadeTimer = 0;
    if (this.wantedLevel > prev) {
      onStarUp(this.wantedLevel);
    }
  }

  public resetWanted(vehicleMgr: VehicleManager): void {
    this.wantedLevel = 0;
    this.wantedEvadeTimer = 0;
    for (const cop of this.policeVehicles) {
      const idx = vehicleMgr.vehicles.indexOf(cop);
      if (idx !== -1 && !cop.occupiedByPlayer) {
        this.scene.remove(cop.rig.group);
        vehicleMgr.vehicles.splice(idx, 1);
      }
    }
    this.policeVehicles = [];
  }

  public updateTraffic(
    dt: number,
    elapsed: number,
    vehicleMgr: VehicleManager,
    colliders: BuildingCollider[],
    playerX: number,
    playerZ: number,
    worldId: WorldMapId = 'city'
  ): void {
    if (worldId === 'mutungo') {
      this.updateMutungoTraffic(dt, vehicleMgr, colliders, playerX, playerZ);
      return;
    }

    // Simple global 10s traffic light phase per axis
    const lightPhase = Math.floor(elapsed / 9) % 2; // 0: X green, 1: Z green

    for (let i = 0; i < vehicleMgr.vehicles.length; i++) {
      const v = vehicleMgr.vehicles[i];
      if (v.occupiedByPlayer || v.role !== 'traffic' || v.disabled) continue;

      if (v.stunTimer > 0) {
        v.stunTimer -= dt;
        v.vx *= Math.exp(-3.5 * dt);
        v.vz *= Math.exp(-3.5 * dt);
        v.speed = v.vx * Math.sin(v.yaw) + v.vz * Math.cos(v.yaw);
        vehicleMgr.integrateAndCollide(v, dt, colliders);
        continue;
      }

      const roadPos = ROAD_COORDS[v.aiRoadIdx];
      const laneSign = v.aiDir;
      const targetLaneX = v.aiAxis === 'z' ? roadPos - laneSign * 2.8 : v.x;
      const targetLaneZ = v.aiAxis === 'x' ? roadPos + laneSign * 2.8 : v.z;

      const along = v.aiAxis === 'x' ? v.x : v.z;

      // Wrap smoothly at city edges by turning around
      if (along > 158 && v.aiDir === 1) v.aiDir = -1;
      if (along < -158 && v.aiDir === -1) v.aiDir = 1;

      const targetYaw =
        v.aiAxis === 'x'
          ? v.aiDir === 1
            ? Math.PI / 2
            : -Math.PI / 2
          : v.aiDir === 1
          ? 0
          : Math.PI;

      // Check intersection stop line (roads are every 40m: -160..+160)
      let mustStop = false;
      const nextInter = Math.round(along / 40) * 40;
      const distToInter = (nextInter - along) * v.aiDir;
      const axisRed = (v.aiAxis === 'x' && lightPhase === 1) || (v.aiAxis === 'z' && lightPhase === 0);
      if (axisRed && distToInter > 6.5 && distToInter < 11.5) {
        mustStop = true;
      }

      // Check obstacle/car/player ahead
      const fwdX = Math.sin(targetYaw);
      const fwdZ = Math.cos(targetYaw);
      for (let j = 0; j < vehicleMgr.vehicles.length; j++) {
        if (i === j) continue;
        const other = vehicleMgr.vehicles[j];
        const dx = other.x - v.x;
        const dz = other.z - v.z;
        const proj = dx * fwdX + dz * fwdZ;
        if (proj > 0 && proj < 10.5) {
          const perp = Math.abs(dx * fwdZ - dz * fwdX);
          if (perp < 2.6) {
            mustStop = true;
            break;
          }
        }
      }
      // Also brake if player on foot is right in front
      const pdx = playerX - v.x;
      const pdz = playerZ - v.z;
      const pProj = pdx * fwdX + pdz * fwdZ;
      if (pProj > 0 && pProj < 7.5 && Math.abs(pdx * fwdZ - pdz * fwdX) < 2.0) {
        mustStop = true;
      }

      // Occasional 90-degree turn at intersection center
      if (!mustStop && Math.abs(along - nextInter) < 0.7 && v.aiWaitTimer <= 0) {
        if (Math.random() < 0.25) {
          const roadIdxAtInter = ROAD_COORDS.indexOf(nextInter);
          if (roadIdxAtInter > 0 && roadIdxAtInter < ROAD_COORDS.length - 1) {
            v.aiAxis = v.aiAxis === 'x' ? 'z' : 'x';
            v.aiRoadIdx = roadIdxAtInter;
            v.aiDir = Math.random() > 0.5 ? 1 : -1;
            v.aiWaitTimer = 2.0; // cooldown before next turn
          }
        } else {
          v.aiWaitTimer = 1.5;
        }
      }
      if (v.aiWaitTimer > 0) v.aiWaitTimer -= dt;

      v.braking = mustStop;
      const desiredSpeed = mustStop ? 0 : 10.5;
      v.speed = THREE.MathUtils.damp(v.speed, desiredSpeed, mustStop ? 8 : 3.5, dt);

      // Gentle lane centering steering
      let yawDiff = targetYaw - v.yaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      const laneErr =
        v.aiAxis === 'x'
          ? (targetLaneZ - v.z) * v.aiDir * 0.08
          : -(targetLaneX - v.x) * v.aiDir * 0.08;
      v.yaw += (yawDiff * 4 + laneErr) * dt;

      v.vx = Math.sin(v.yaw) * v.speed;
      v.vz = Math.cos(v.yaw) * v.speed;
      vehicleMgr.integrateAndCollide(v, dt, colliders);
    }
  }

  private updateMutungoTraffic(
    dt: number,
    vehicleMgr: VehicleManager,
    colliders: BuildingCollider[],
    playerX: number,
    playerZ: number
  ): void {
    for (let i = 0; i < vehicleMgr.vehicles.length; i++) {
      const v = vehicleMgr.vehicles[i];
      if (v.occupiedByPlayer || v.role !== 'traffic' || v.disabled) continue;

      if (v.stunTimer > 0) {
        v.stunTimer -= dt;
        v.vx *= Math.exp(-3.5 * dt);
        v.vz *= Math.exp(-3.5 * dt);
        v.speed = v.vx * Math.sin(v.yaw) + v.vz * Math.cos(v.yaw);
        vehicleMgr.integrateAndCollide(v, dt, colliders);
        continue;
      }

      const route = MUTUNGO_TRAFFIC_ROUTES[v.aiRoadIdx % MUTUNGO_TRAFFIC_ROUTES.length];
      const pts = route.points;
      let wpIdx = v.aiWaypointIdx ?? 0;
      if (wpIdx < 0 || wpIdx >= pts.length) wpIdx = 0;

      const target = pts[wpIdx];
      const dxWp = target[0] - v.x;
      const dzWp = target[1] - v.z;
      if (dxWp * dxWp + dzWp * dzWp < 5.5 * 5.5) {
        if (route.closed) {
          wpIdx = (wpIdx + 1) % pts.length;
        } else {
          if (wpIdx + v.aiDir >= pts.length) v.aiDir = -1;
          else if (wpIdx + v.aiDir < 0) v.aiDir = 1;
          wpIdx += v.aiDir;
        }
        v.aiWaypointIdx = wpIdx;
      }

      const wp = pts[wpIdx];
      const targetYaw = Math.atan2(wp[0] - v.x, wp[1] - v.z);
      let yawDiff = targetYaw - v.yaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

      const steer = THREE.MathUtils.clamp(yawDiff * 2.2, -1, 1);
      v.steerAngle = THREE.MathUtils.damp(v.steerAngle, steer * 0.48, 10, dt);
      v.yaw += steer * 2.6 * dt;

      // Obstacle check ahead (other vehicles & player)
      let mustStop = false;
      const fwdX = Math.sin(v.yaw);
      const fwdZ = Math.cos(v.yaw);
      for (let j = 0; j < vehicleMgr.vehicles.length; j++) {
        if (i === j) continue;
        const other = vehicleMgr.vehicles[j];
        const dx = other.x - v.x;
        const dz = other.z - v.z;
        const proj = dx * fwdX + dz * fwdZ;
        if (proj > 0 && proj < 8.5 && Math.abs(dx * fwdZ - dz * fwdX) < 2.2) {
          mustStop = true;
          break;
        }
      }
      const pdx = playerX - v.x;
      const pdz = playerZ - v.z;
      const pProj = pdx * fwdX + pdz * fwdZ;
      if (pProj > 0 && pProj < 6.5 && Math.abs(pdx * fwdZ - pdz * fwdX) < 1.9) {
        mustStop = true;
      }

      v.braking = mustStop;
      const turnSlow = Math.abs(yawDiff) > 0.45 ? 6.5 : 9.2;
      const desiredSpeed = mustStop ? 0 : turnSlow;
      v.speed = THREE.MathUtils.damp(v.speed, desiredSpeed, mustStop ? 8 : 3.5, dt);
      v.vx = Math.sin(v.yaw) * v.speed;
      v.vz = Math.cos(v.yaw) * v.speed;
      vehicleMgr.integrateAndCollide(v, dt, colliders, () => {
        v.yaw += 0.55;
      });
    }
  }

  private triggerKnockdown(p: Pedestrian, impVx: number, impVz: number): void {
    const fwdX = Math.sin(p.yaw);
    const fwdZ = Math.cos(p.yaw);
    const dot = impVx * fwdX + impVz * fwdZ;
    p.state = 'down';
    p.downPhase = 'impact';
    p.downElapsed = 0;
    p.stateTimer = 3.0;
    p.downDir = dot >= 0 ? 1 : -1;
    p.downRoll = (Math.random() - 0.5) * 1.3;
    p.vx = impVx;
    p.vz = impVz;
  }

  public updatePedestrians(
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    playerInVehicle: boolean,
    playerVehicle: VehicleEntity | null,
    colliders: BuildingCollider[],
    onPedHit: (pedX: number, pedZ: number, killedByPlayer: boolean) => void
  ): void {
    const threatSpeed = playerVehicle ? Math.abs(playerVehicle.speed) : 0;

    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      const dx = p.x - playerX;
      const dz = p.z - playerZ;
      const distSq = dx * dx + dz * dz;
      const lowLod = distSq > 55 * 55;
      const farSkip = distSq > 115 * 115;

      // 1. Multi-stage Knockdown: Impact -> Fall & Tumble -> Ground Rest -> Get Up
      if (p.state === 'down') {
        p.downElapsed += dt;
        p.stateTimer -= dt;
        if (p.downElapsed < 0.18) {
          p.downPhase = 'impact';
        } else if (p.downElapsed < 0.72) {
          p.downPhase = 'fall';
        } else {
          p.downPhase = 'rest';
        }

        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.vx *= Math.exp(-5.5 * dt);
        p.vz *= Math.exp(-5.5 * dt);
        resolveCircleBuildings(p, 0.45, colliders, _push);
        clampToWorldBounds(p, 0.5);
        p.y = THREE.MathUtils.damp(p.y, groundHeightAt(p.x, p.z), 16, dt);

        if (!farSkip) {
          updateCharacterAnimation(p.rig, p.animMem, {
            state: 'knockdown',
            dt,
            elapsed,
            speed: 0,
            downDir: p.downDir,
            downRoll: p.downRoll,
            downSubPhase: p.downPhase,
            lowLod,
          });
        }

        p.rig.group.position.set(p.x, p.y, p.z);
        p.rig.group.rotation.set(0, p.yaw, 0);

        if (p.stateTimer <= 0) {
          p.state = 'getup';
          p.downElapsed = 0;
          p.stateTimer = 1.05;
        }
        continue;
      }

      if (p.state === 'getup') {
        p.downElapsed += dt;
        p.stateTimer -= dt;
        p.y = THREE.MathUtils.damp(p.y, groundHeightAt(p.x, p.z), 16, dt);

        if (!farSkip) {
          updateCharacterAnimation(p.rig, p.animMem, {
            state: 'getup',
            dt,
            elapsed,
            speed: 0,
            downDir: p.downDir,
            downRoll: p.downRoll,
            downPhaseProgress: THREE.MathUtils.clamp(p.downElapsed / 1.05, 0, 1),
            lowLod,
          });
        }

        p.rig.group.position.set(p.x, p.y, p.z);
        p.rig.group.rotation.set(0, p.yaw, 0);

        if (p.stateTimer <= 0) {
          if (distSq < 28 * 28) {
            p.state = 'flee';
            p.stateTimer = 3.0;
            p.yaw = Math.atan2(dx, dz);
          } else {
            p.state = 'walk';
            p.turnCooldown = 2 + Math.random() * 3;
          }
        }
        continue;
      }

      // 2. Vehicle hit & panic flee detection
      if (playerInVehicle && playerVehicle) {
        const carRad = Math.max(0.62, VEHICLE_SPECS[playerVehicle.type].width * 0.72);
        if (distSq < (carRad + 0.55) * (carRad + 0.55) && threatSpeed > 3.2) {
          const dist = Math.sqrt(distSq) || 1;
          const impVx = (dx / dist) * (threatSpeed * 0.55) + playerVehicle.vx * 0.3;
          const impVz = (dz / dist) * (threatSpeed * 0.55) + playerVehicle.vz * 0.3;
          this.triggerKnockdown(p, impVx, impVz);
          onPedHit(p.x, p.z, true);
          continue;
        }
        if (distSq < 110 && threatSpeed > 6.5) {
          p.state = 'flee';
          p.stateTimer = 3.2;
          p.yaw = Math.atan2(dx, dz);
        }
      }

      // 3. State navigation (Flee / Idle / Walk)
      let spd = 0;
      if (p.state === 'flee') {
        p.stateTimer -= dt;
        spd = 5.8;
        if (p.stateTimer <= 0) {
          p.state = 'walk';
          p.turnCooldown = 2.5 + Math.random() * 3;
        }
      } else if (p.state === 'idle') {
        p.stateTimer -= dt;
        spd = 0;
        if (p.stateTimer <= 0) {
          p.state = 'walk';
          p.turnCooldown = 3 + Math.random() * 5;
          p.yaw += (Math.random() > 0.5 ? 1 : -1) * (Math.PI * 0.5);
        }
      } else {
        p.turnCooldown -= dt;
        spd = p.walkSpeed;
        if (p.turnCooldown <= 0) {
          if (Math.random() < 0.25) {
            p.state = 'idle';
            p.stateTimer = 1.6 + Math.random() * 2.4;
          } else {
            p.turnCooldown = 3 + Math.random() * 5;
            p.yaw += (Math.random() > 0.5 ? 1 : -1) * (Math.PI * 0.5);
          }
        }
      }

      if (spd > 0.01) {
        p.x += Math.sin(p.yaw) * spd * dt;
        p.z += Math.cos(p.yaw) * spd * dt;
        resolveCircleBuildings(p, 0.45, colliders, _push);
        if (_push.hit) {
          p.yaw += Math.PI * 0.5;
        }
        if (clampToWorldBounds(p, 0.5)) {
          p.yaw += Math.PI;
        }
      }

      p.y = THREE.MathUtils.damp(p.y, groundHeightAt(p.x, p.z), 16, dt);

      if (!farSkip) {
        updateCharacterAnimation(p.rig, p.animMem, {
          state: p.state === 'flee' ? 'flee' : p.state === 'idle' ? 'idle' : 'walk',
          dt,
          elapsed,
          speed: spd,
          worldX: p.x,
          worldY: p.y,
          worldZ: p.z,
          yaw: p.yaw,
          lowLod,
        });
      }

      p.rig.group.position.set(p.x, p.y, p.z);
      p.rig.group.rotation.set(0, p.yaw, 0);
    }
  }

  public knockPedestriansInRadius(
    hx: number,
    hz: number,
    radius: number,
    onHit: (pedX: number, pedZ: number) => void
  ): number {
    let hits = 0;
    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      if (p.state === 'down' || p.state === 'getup') continue;
      const dx = p.x - hx;
      const dz = p.z - hz;
      if (dx * dx + dz * dz <= radius * radius) {
        const d = Math.hypot(dx, dz) || 1;
        this.triggerKnockdown(p, (dx / d) * 6.2, (dz / d) * 6.2);
        hits++;
        onHit(p.x, p.z);
      }
    }
    return hits;
  }

  public updatePolice(
    dt: number,
    playerX: number,
    playerZ: number,
    playerInVehicle: boolean,
    vehicleMgr: VehicleManager,
    colliders: BuildingCollider[],
    onCopHitPlayer: (dmg: number) => void,
    onEscaped: () => void,
    worldId: WorldMapId = 'city'
  ): { evading: boolean; evadeProgress: number } {
    if (this.wantedLevel <= 0) {
      return { evading: false, evadeProgress: 0 };
    }

    // Prune stolen/disabled police cars
    this.policeVehicles = this.policeVehicles.filter(
      (c) => !c.disabled && !c.occupiedByPlayer && vehicleMgr.vehicles.includes(c)
    );

    const desiredCops = this.wantedLevel; // 1, 2, or 3 cruisers
    if (this.spawnCooldown > 0) this.spawnCooldown -= dt;

    if (this.policeVehicles.length < desiredCops && this.spawnCooldown <= 0) {
      let sx = 0;
      let sz = 0;
      if (worldId === 'mutungo') {
        const candidates = MUTUNGO_TRAFFIC_ROUTES[0].points;
        let chosen = candidates[0];
        let bestScore = -1;
        for (const pt of candidates) {
          const d = Math.hypot(pt[0] - playerX, pt[1] - playerZ);
          if (d >= 45 && d <= 90 && d > bestScore) {
            bestScore = d;
            chosen = pt;
          }
        }
        sx = chosen[0];
        sz = chosen[1];
      } else {
        sx = ROAD_COORDS.find((r) => Math.abs(r - playerX) > 42) ?? ROAD_COORDS[0];
        sz = THREE.MathUtils.clamp(
          playerZ + (playerZ > 0 ? -55 : 55),
          WORLD_MIN_Z + 12,
          WORLD_MAX_Z - 12
        );
      }
      const cop = vehicleMgr.spawnVehicle(
        'police',
        'police',
        sx,
        sz,
        Math.atan2(playerX - sx, playerZ - sz)
      );
      this.policeVehicles.push(cop);
      this.spawnCooldown = 2.0;
    }

    let closestCopDist = Infinity;
    for (let i = 0; i < this.policeVehicles.length; i++) {
      const cop = this.policeVehicles[i];
      const dx = playerX - cop.x;
      const dz = playerZ - cop.z;
      const dist = Math.hypot(dx, dz);
      if (dist < closestCopDist) closestCopDist = dist;

      // Steer toward player (with slight flank offset per cop index)
      const flank = (i - 1) * 2.2;
      const targetAngle = Math.atan2(dx + flank, dz - flank);
      let diff = targetAngle - cop.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      const steer = THREE.MathUtils.clamp(diff * 2.2, -1, 1);
      cop.steerAngle = steer * 0.45;
      cop.yaw += steer * 2.55 * dt;

      const targetSpd = dist < 10 ? 18 : 24 + this.wantedLevel * 2.5;
      cop.speed = THREE.MathUtils.damp(cop.speed, targetSpd, 3.2, dt);
      cop.vx = Math.sin(cop.yaw) * cop.speed;
      cop.vz = Math.cos(cop.yaw) * cop.speed;

      vehicleMgr.integrateAndCollide(cop, dt, colliders, () => {
        // Nudge yaw on building scrape so cops route around blocks
        cop.yaw += 0.65;
      });

      // On-foot player hit/bust check
      if (!playerInVehicle && dist < 2.35 && cop.speed > 3) {
        onCopHitPlayer(14);
        cop.speed *= 0.25;
      }
    }

    // Evade logic: stay > 52m away from all pursuing cruisers
    const evading = closestCopDist > 52;
    if (evading) {
      this.wantedEvadeTimer += dt;
      if (this.wantedEvadeTimer >= this.evadeDuration) {
        this.resetWanted(vehicleMgr);
        onEscaped();
        return { evading: false, evadeProgress: 0 };
      }
    } else {
      this.wantedEvadeTimer = Math.max(0, this.wantedEvadeTimer - dt * 1.8);
    }

    return {
      evading,
      evadeProgress: THREE.MathUtils.clamp(
        this.wantedEvadeTimer / this.evadeDuration,
        0,
        1
      ),
    };
  }
}
