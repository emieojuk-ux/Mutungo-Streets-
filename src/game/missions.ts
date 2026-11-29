import * as THREE from 'three';
import { MUTUNGO_TRAFFIC_ROUTES, mutungoTerrainHeight } from './mutungoLayout';
import { MissionSummary, WorldMapId } from './types';
import { VehicleEntity, VehicleManager } from './vehicles';
import { BuildingCollider } from './world';

// ============================================================================
// MISSIONS & PICKUPS — 3 Short Missions + Cash Briefcases & Medkits
// ============================================================================

interface PickupItem {
  mesh: THREE.Group;
  type: 'cash' | 'medkit';
  x: number;
  z: number;
  baseY: number;
  active: boolean;
  respawnTimer: number;
}

export class MissionManager {
  public currentMissionId = 0; // 0 = Hot Delivery, 1 = Crosstown Courier, 2 = Rogue Interceptor
  public missionsCompleted = 0;
  public active = false;
  public timeLeft = 0;
  public maxTime = 0;
  public markerX: number | null = null;
  public markerZ: number | null = null;
  public markerColor = '#f59e0b';

  private scene: THREE.Scene;
  private worldId: WorldMapId = 'city';
  private beaconGroup: THREE.Group;
  private beaconRing: THREE.Mesh;
  private beaconBeam: THREE.Mesh;
  private beaconMat: THREE.MeshBasicMaterial;

  // Mission-specific state
  private deliveryVehicle: VehicleEntity | null = null;
  private targetVehicle: VehicleEntity | null = null;
  private deliveryPhase: 'pickupCar' | 'driveToDropoff' = 'pickupCar';
  private courierStep = 0;
  private courierCheckpoints = [
    { x: -20, z: -20, label: 'Palm Park Fountain' },
    { x: 80, z: -80, label: 'Midtown Plaza' },
    { x: 0, z: 160, label: 'Waterfront Boulevard' },
  ];

  // Mission 3 getaway waypoints (loops around outer avenue)
  private getawayWaypoints = [
    { x: 120, z: 120 },
    { x: 120, z: -120 },
    { x: -120, z: -120 },
    { x: -120, z: 120 },
  ];
  private getawayWpIdx = 0;

  // World Pickups
  private pickups: PickupItem[] = [];

  constructor(scene: THREE.Scene, worldId: WorldMapId = 'city') {
    this.scene = scene;
    this.worldId = worldId;

    // Glowing 3D waypoint beacon
    this.beaconGroup = new THREE.Group();
    this.beaconMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(2.4, 3.2, 24),
      this.beaconMat
    );
    this.beaconRing.rotation.x = -Math.PI / 2;
    this.beaconRing.position.y = 0.25;

    this.beaconBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 2.2, 16, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.beaconBeam.position.y = 8;

    this.beaconGroup.add(this.beaconRing, this.beaconBeam);
    this.beaconGroup.visible = false;
    scene.add(this.beaconGroup);

    this.spawnWorldPickups();
  }

  public setWorldId(worldId: WorldMapId): void {
    if (this.worldId === worldId) return;
    this.worldId = worldId;
    for (const pk of this.pickups) {
      this.scene.remove(pk.mesh);
    }
    this.pickups = [];
    this.spawnWorldPickups();
  }

  private spawnWorldPickups(): void {
    const spots: { x: number; z: number; type: 'cash' | 'medkit' }[] =
      this.worldId === 'mutungo'
        ? [
            { x: -38, z: 102, type: 'medkit' }, // Zizas Bar & Pork Joint
            { x: 86, z: -8, type: 'medkit' }, // TJ Dream of Fitness
            { x: -82, z: -22, type: 'cash' }, // Kudin Agric Junction
            { x: -18, z: 47, type: 'cash' }, // Lower Curved Mid
            { x: 12, z: -94, type: 'cash' }, // North Ridge Junction
            { x: 92, z: 72, type: 'medkit' }, // South-East Branch
            { x: -72, z: 82, type: 'cash' }, // Ssenyonjo Rd
          ]
        : [
            { x: -20, z: -32, type: 'medkit' }, // Palm Park
            { x: 20, z: -20, type: 'cash' },
            { x: -80, z: 40, type: 'cash' },
            { x: 80, z: 40, type: 'medkit' },
            { x: 0, z: 168, type: 'cash' }, // Boardwalk
            { x: -120, z: -80, type: 'cash' },
            { x: 120, z: -80, type: 'medkit' },
          ];

    const cashGeo = new THREE.BoxGeometry(0.7, 0.45, 0.48);
    const cashMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.5,
      roughness: 0.35,
    });
    const medGeo = new THREE.BoxGeometry(0.65, 0.55, 0.65);
    const medMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xef4444,
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });
    const crossGeo = new THREE.BoxGeometry(0.42, 0.14, 0.68);
    const crossMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    for (const s of spots) {
      const g = new THREE.Group();
      if (s.type === 'cash') {
        const box = new THREE.Mesh(cashGeo, cashMat);
        g.add(box);
      } else {
        const box = new THREE.Mesh(medGeo, medMat);
        const c1 = new THREE.Mesh(crossGeo, crossMat);
        c1.position.y = 0.02;
        g.add(box, c1);
      }
      const baseY = (this.worldId === 'mutungo' ? mutungoTerrainHeight(s.x, s.z) : 0) + 0.9;
      g.position.set(s.x, baseY, s.z);
      this.scene.add(g);
      this.pickups.push({
        mesh: g,
        type: s.type,
        x: s.x,
        z: s.z,
        baseY,
        active: true,
        respawnTimer: 0,
      });
    }
  }

  public startMission(id: number, vehicleMgr: VehicleManager): void {
    this.cleanupMissionEntities(vehicleMgr);
    this.currentMissionId = id % 3;
    this.active = true;

    if (this.worldId === 'mutungo') {
      this.courierCheckpoints = [
        { x: -38, z: 102, label: 'Zizas Bar & Pork Joint' },
        { x: -82, z: -20, label: 'Kudin Agric Junction' },
        { x: 94, z: -14, label: 'TJ Dream of Fitness' },
      ];
      this.getawayWaypoints = MUTUNGO_TRAFFIC_ROUTES[0].points.map(([x, z]) => ({ x, z }));
    } else {
      this.courierCheckpoints = [
        { x: -20, z: -20, label: 'Palm Park Fountain' },
        { x: 80, z: -80, label: 'Midtown Plaza' },
        { x: 0, z: 160, label: 'Waterfront Boulevard' },
      ];
      this.getawayWaypoints = [
        { x: 120, z: 120 },
        { x: 120, z: -120 },
        { x: -120, z: -120 },
        { x: -120, z: 120 },
      ];
    }

    if (this.currentMissionId === 0) {
      this.deliveryPhase = 'pickupCar';
      this.maxTime = 85;
      this.timeLeft = 85;
      if (this.worldId === 'mutungo') {
        this.deliveryVehicle = vehicleMgr.spawnVehicle(
          'performance_sedan',
          'missionDelivery',
          96,
          -16,
          -Math.PI * 0.6,
          0xf8fafc
        );
        this.setBeacon(96, -16, 0xf59e0b, '#f59e0b');
      } else {
        this.deliveryVehicle = vehicleMgr.spawnVehicle(
          'sports',
          'missionDelivery',
          0,
          194,
          Math.PI,
          0xf97316
        );
        this.setBeacon(0, 194, 0xf59e0b, '#f59e0b');
      }
    } else if (this.currentMissionId === 1) {
      this.courierStep = 0;
      this.maxTime = 80;
      this.timeLeft = 80;
      const cp = this.courierCheckpoints[0];
      this.setBeacon(cp.x, cp.z, 0x06b6d4, '#06b6d4');
    } else {
      this.maxTime = 95;
      this.timeLeft = 95;
      this.getawayWpIdx = 0;
      const sx = this.worldId === 'mutungo' ? -27 : 80;
      const sz = this.worldId === 'mutungo' ? -96 : 120;
      this.targetVehicle = vehicleMgr.spawnVehicle(
        'sedan',
        'missionTarget',
        sx,
        sz,
        this.worldId === 'mutungo' ? Math.PI * 0.5 : -Math.PI * 0.5,
        0xe11d48
      );
      this.targetVehicle.health = 100;
      this.targetVehicle.maxHealth = 100;
      this.setBeacon(sx, sz, 0xef4444, '#ef4444');
    }
  }

  private setBeacon(x: number, z: number, hex: number, cssHex: string): void {
    this.markerX = x;
    this.markerZ = z;
    this.markerColor = cssHex;
    this.beaconGroup.visible = true;
    const by = this.worldId === 'mutungo' ? mutungoTerrainHeight(x, z) : 0;
    this.beaconGroup.position.set(x, by, z);
    this.beaconMat.color.setHex(hex);
    (this.beaconBeam.material as THREE.MeshBasicMaterial).color.setHex(hex);
  }

  private cleanupMissionEntities(vehicleMgr: VehicleManager): void {
    if (this.deliveryVehicle && !this.deliveryVehicle.occupiedByPlayer) {
      const idx = vehicleMgr.vehicles.indexOf(this.deliveryVehicle);
      if (idx !== -1) {
        this.scene.remove(this.deliveryVehicle.rig.group);
        vehicleMgr.vehicles.splice(idx, 1);
      }
    }
    this.deliveryVehicle = null;

    if (this.targetVehicle && !this.targetVehicle.occupiedByPlayer) {
      const idx = vehicleMgr.vehicles.indexOf(this.targetVehicle);
      if (idx !== -1) {
        this.scene.remove(this.targetVehicle.rig.group);
        vehicleMgr.vehicles.splice(idx, 1);
      }
    }
    this.targetVehicle = null;
    this.beaconGroup.visible = false;
    this.markerX = null;
    this.markerZ = null;
  }

  public resetAll(vehicleMgr: VehicleManager): void {
    this.missionsCompleted = 0;
    this.currentMissionId = 0;
    this.active = false;
    this.cleanupMissionEntities(vehicleMgr);
    for (const p of this.pickups) {
      p.active = true;
      p.mesh.visible = true;
    }
    this.startMission(0, vehicleMgr);
  }

  public update(
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    currentVehicle: VehicleEntity | null,
    vehicleMgr: VehicleManager,
    colliders: BuildingCollider[],
    callbacks: {
      onCash: (amount: number) => void;
      onHeal: (amount: number) => void;
      onMissionComplete: (title: string, reward: number) => void;
      onMissionFail: (reason: string) => void;
      onCheckpoint: (msg: string) => void;
    }
  ): MissionSummary | null {
    // Rotate & bob pickups
    for (let i = 0; i < this.pickups.length; i++) {
      const pk = this.pickups[i];
      if (!pk.active) {
        pk.respawnTimer -= dt;
        if (pk.respawnTimer <= 0) {
          pk.active = true;
          pk.mesh.visible = true;
        }
        continue;
      }
      pk.mesh.rotation.y = elapsed * 2.2 + i;
      pk.mesh.position.y = pk.baseY + Math.sin(elapsed * 3.4 + i) * 0.14;
      const dx = pk.x - playerX;
      const dz = pk.z - playerZ;
      if (dx * dx + dz * dz < 2.3 * 2.3) {
        pk.active = false;
        pk.mesh.visible = false;
        pk.respawnTimer = 25;
        if (pk.type === 'cash') {
          callbacks.onCash(100);
        } else {
          callbacks.onHeal(40);
        }
      }
    }

    if (!this.active) return null;

    // Pulse beacon ring
    const pulse = 1 + Math.sin(elapsed * 5) * 0.12;
    this.beaconRing.scale.set(pulse, pulse, 1);

    // Countdown timer
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      callbacks.onMissionFail('Time expired! Restarting contract...');
      this.startMission(this.currentMissionId, vehicleMgr);
      return this.getSummary();
    }

    // Mission 0: Hot Delivery
    if (this.currentMissionId === 0) {
      const dropX = this.worldId === 'mutungo' ? -82 : -80;
      const dropZ = this.worldId === 'mutungo' ? -20 : -80;
      if (this.deliveryPhase === 'pickupCar') {
        if (this.deliveryVehicle && currentVehicle === this.deliveryVehicle) {
          this.deliveryPhase = 'driveToDropoff';
          this.setBeacon(dropX, dropZ, 0x22c55e, '#22c55e');
          callbacks.onCheckpoint(
            this.worldId === 'mutungo'
              ? 'Solara Crown GT acquired! Deliver to Kudin Agric Junction.'
              : 'Veloce GT acquired! Deliver it to Downtown Drop-off.'
          );
        }
      } else {
        if (this.deliveryVehicle && currentVehicle !== this.deliveryVehicle) {
          // Point back to car if player exited
          this.setBeacon(this.deliveryVehicle.x, this.deliveryVehicle.z, 0xf59e0b, '#f59e0b');
        } else {
          this.setBeacon(dropX, dropZ, 0x22c55e, '#22c55e');
          const dx = playerX - dropX;
          const dz = playerZ - dropZ;
          if (dx * dx + dz * dz < 5.8 * 5.8) {
            this.missionsCompleted++;
            callbacks.onMissionComplete('Hot Delivery', 500);
            this.startMission(1, vehicleMgr);
          }
        }
      }
    }

    // Mission 1: Crosstown Courier
    else if (this.currentMissionId === 1) {
      const cp = this.courierCheckpoints[this.courierStep];
      const dx = playerX - cp.x;
      const dz = playerZ - cp.z;
      if (dx * dx + dz * dz < 5.5 * 5.5) {
        this.courierStep++;
        if (this.courierStep >= this.courierCheckpoints.length) {
          this.missionsCompleted++;
          callbacks.onMissionComplete('Crosstown Courier', 650);
          this.startMission(2, vehicleMgr);
        } else {
          const next = this.courierCheckpoints[this.courierStep];
          this.setBeacon(next.x, next.z, 0x06b6d4, '#06b6d4');
          callbacks.onCheckpoint(`Checkpoint reached! Head to ${next.label}.`);
        }
      }
    }

    // Mission 2: Rogue Interceptor
    else if (this.currentMissionId === 2 && this.targetVehicle) {
      const tv = this.targetVehicle;
      const wp = this.getawayWaypoints[this.getawayWpIdx];
      const wdx = wp.x - tv.x;
      const wdz = wp.z - tv.z;
      if (wdx * wdx + wdz * wdz < 14 * 14) {
        this.getawayWpIdx = (this.getawayWpIdx + 1) % this.getawayWaypoints.length;
      }

      const desiredYaw = Math.atan2(wdx, wdz);
      let diff = desiredYaw - tv.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      const steer = THREE.MathUtils.clamp(diff * 2.1, -1, 1);
      tv.steerAngle = steer * 0.45;
      tv.yaw += steer * 2.5 * dt;
      tv.speed = THREE.MathUtils.damp(tv.speed, 21.5, 3.0, dt);
      tv.vx = Math.sin(tv.yaw) * tv.speed;
      tv.vz = Math.cos(tv.yaw) * tv.speed;
      vehicleMgr.integrateAndCollide(tv, dt, colliders, () => {
        tv.yaw += 0.7;
      });

      this.setBeacon(tv.x, tv.z, 0xef4444, '#ef4444');

      if (tv.health <= 0) {
        tv.disabled = true;
        this.missionsCompleted++;
        callbacks.onMissionComplete('Rogue Interceptor', 900);
        this.startMission(0, vehicleMgr);
      }
    }

    return this.getSummary();
  }

  public damageTargetIfMatch(a: VehicleEntity, b: VehicleEntity, intensity: number): boolean {
    if (this.currentMissionId !== 2 || !this.targetVehicle) return false;
    if (a === this.targetVehicle || b === this.targetVehicle) {
      this.targetVehicle.health = Math.max(0, this.targetVehicle.health - (26 + intensity * 24));
      return true;
    }
    return false;
  }

  public getSummary(): MissionSummary | null {
    if (!this.active) return null;
    if (this.currentMissionId === 0) {
      return {
        id: 1,
        title: this.worldId === 'mutungo' ? 'Mutungo GT Delivery' : 'Hot Delivery',
        objective:
          this.deliveryPhase === 'pickupCar'
            ? this.worldId === 'mutungo'
              ? 'Head to TJ Dream of Fitness and board the white Solara Crown GT'
              : 'Reach the Marina Pier and board the orange Veloce GT'
            : this.worldId === 'mutungo'
            ? 'Deliver the Solara Crown GT to Kudin Agric Junction'
            : 'Deliver the Veloce GT to the green Downtown Drop-off',
        reward: 500,
        timeLeft: Math.ceil(this.timeLeft),
        maxTime: this.maxTime,
      };
    }
    if (this.currentMissionId === 1) {
      const cp = this.courierCheckpoints[this.courierStep];
      return {
        id: 2,
        title: 'Crosstown Courier',
        objective: `Reach ${cp.label}`,
        reward: 650,
        timeLeft: Math.ceil(this.timeLeft),
        maxTime: this.maxTime,
        progressText: `${this.courierStep + 1} / ${this.courierCheckpoints.length}`,
      };
    }
    const hpPct = this.targetVehicle
      ? Math.round((this.targetVehicle.health / this.targetVehicle.maxHealth) * 100)
      : 0;
    return {
      id: 3,
      title: 'Rogue Interceptor',
      objective: 'Chase and ram the fleeing Crimson Sedan until disabled',
      reward: 900,
      timeLeft: Math.ceil(this.timeLeft),
      maxTime: this.maxTime,
      targetHealthPct: hpPct,
    };
  }
}
