import * as THREE from 'three';
import {
  BLOCK_COORDS,
  BLOCK_SIZE,
  PIER_MAX_X,
  PIER_MAX_Z,
  PIER_MIN_X,
  SIDEWALK_HEIGHT,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
} from './constants';
import { BuildingCollider } from './world';

// ============================================================================
// PHYSICS & COLLISION HELPERS + POOLED PARTICLES (Zero-GC Hot Path)
// ============================================================================

export interface WorldPhysicsConfig {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  allowPier: boolean;
  groundHeightFn?: (x: number, z: number) => number;
}

let activePhysicsConfig: WorldPhysicsConfig = {
  minX: WORLD_MIN_X,
  maxX: WORLD_MAX_X,
  minZ: WORLD_MIN_Z,
  maxZ: WORLD_MAX_Z,
  allowPier: true,
};

export function setWorldPhysicsConfig(cfg: Partial<WorldPhysicsConfig>): void {
  activePhysicsConfig = {
    minX: cfg.minX ?? WORLD_MIN_X,
    maxX: cfg.maxX ?? WORLD_MAX_X,
    minZ: cfg.minZ ?? WORLD_MIN_Z,
    maxZ: cfg.maxZ ?? WORLD_MAX_Z,
    allowPier: cfg.allowPier ?? true,
    groundHeightFn: cfg.groundHeightFn,
  };
}

export function groundHeightAt(x: number, z: number): number {
  if (activePhysicsConfig.groundHeightFn) {
    return activePhysicsConfig.groundHeightFn(x, z);
  }
  // Marina Pier deck
  if (z > WORLD_MAX_Z && z <= PIER_MAX_Z + 2 && x >= PIER_MIN_X - 0.5 && x <= PIER_MAX_X + 0.5) {
    return 0.3;
  }
  // Boardwalk strip along south waterfront
  if (z >= 166 && z <= WORLD_MAX_Z + 6) {
    return 0.22;
  }
  // Check if inside any city block sidewalk
  const halfB = BLOCK_SIZE * 0.5;
  for (let i = 0; i < BLOCK_COORDS.length; i++) {
    if (Math.abs(x - BLOCK_COORDS[i]) <= halfB) {
      for (let j = 0; j < BLOCK_COORDS.length; j++) {
        if (Math.abs(z - BLOCK_COORDS[j]) <= halfB) {
          return SIDEWALK_HEIGHT;
        }
      }
      break;
    }
  }
  return 0;
}

export function clampToWorldBounds(
  pos: { x: number; z: number },
  radius: number
): boolean {
  let hit = false;
  const minX = activePhysicsConfig.minX;
  const maxX = activePhysicsConfig.maxX;
  const minZ = activePhysicsConfig.minZ;
  const maxZ = activePhysicsConfig.maxZ;

  if (pos.x < minX + radius) {
    pos.x = minX + radius;
    hit = true;
  } else if (pos.x > maxX - radius) {
    pos.x = maxX - radius;
    hit = true;
  }

  if (pos.z < minZ + radius) {
    pos.z = minZ + radius;
    hit = true;
  }

  if (!activePhysicsConfig.allowPier) {
    if (pos.z > maxZ - radius) {
      pos.z = maxZ - radius;
      hit = true;
    }
    return hit;
  }

  // Allow entry onto Marina Pier at X in [PIER_MIN_X, PIER_MAX_X]
  if (pos.z > WORLD_MAX_Z - radius) {
    const onPierX = pos.x >= PIER_MIN_X + radius && pos.x <= PIER_MAX_X - radius;
    if (onPierX) {
      if (pos.z > PIER_MAX_Z - radius) {
        pos.z = PIER_MAX_Z - radius;
        hit = true;
      }
    } else if (pos.z > WORLD_MAX_Z + 2 - radius && pos.z < WORLD_MAX_Z + 8) {
      // Side walls of pier entrance
      if (pos.x < PIER_MIN_X + radius && pos.x > PIER_MIN_X - 4) {
        pos.x = PIER_MIN_X + radius;
        hit = true;
      } else if (pos.x > PIER_MAX_X - radius && pos.x < PIER_MAX_X + 4) {
        pos.x = PIER_MAX_X - radius;
        hit = true;
      } else {
        pos.z = WORLD_MAX_Z - radius;
        hit = true;
      }
    } else {
      pos.z = WORLD_MAX_Z - radius;
      hit = true;
    }
  }

  return hit;
}

export interface CollisionPush {
  hit: boolean;
  nx: number;
  nz: number;
}

export function resolveCircleBuildings(
  pos: { x: number; z: number },
  radius: number,
  colliders: BuildingCollider[],
  out: CollisionPush
): void {
  out.hit = false;
  out.nx = 0;
  out.nz = 0;

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (b.minY !== undefined && b.minY > 2.2) {
      continue; // Overhead ceiling/upper floor does not block walking underneath
    }
    if (
      pos.x + radius < b.minX ||
      pos.x - radius > b.maxX ||
      pos.z + radius < b.minZ ||
      pos.z - radius > b.maxZ
    ) {
      continue;
    }

    // Oriented Bounding Box (OBB) collision when building is rotated
    if (
      b.yaw !== undefined &&
      Math.abs(b.yaw) > 1e-4 &&
      b.cx !== undefined &&
      b.cz !== undefined &&
      b.halfW !== undefined &&
      b.halfD !== undefined
    ) {
      const cos = Math.cos(b.yaw);
      const sin = Math.sin(b.yaw);
      const rx = pos.x - b.cx;
      const rz = pos.z - b.cz;
      // Rotate world offset into box local space (rotation.y = yaw -> local X=(cos,0,-sin), local Z=(sin,0,cos))
      const lx = rx * cos - rz * sin;
      const lz = rx * sin + rz * cos;

      const closestLx = Math.max(-b.halfW, Math.min(lx, b.halfW));
      const closestLz = Math.max(-b.halfD, Math.min(lz, b.halfD));
      const dlx = lx - closestLx;
      const dlz = lz - closestLz;
      const distSq = dlx * dlx + dlz * dlz;

      if (distSq < radius * radius) {
        out.hit = true;
        let nLocalX = 0;
        let nLocalZ = 0;
        let push = 0;
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          nLocalX = dlx / dist;
          nLocalZ = dlz / dist;
          push = radius - dist;
        } else {
          const dL = lx + b.halfW;
          const dR = b.halfW - lx;
          const dT = lz + b.halfD;
          const dB = b.halfD - lz;
          const m = Math.min(dL, dR, dT, dB);
          if (m === dL) {
            nLocalX = -1;
            push = dL + radius;
          } else if (m === dR) {
            nLocalX = 1;
            push = dR + radius;
          } else if (m === dT) {
            nLocalZ = -1;
            push = dT + radius;
          } else {
            nLocalZ = 1;
            push = dB + radius;
          }
        }
        // Transform normal back to world space
        const nx = nLocalX * cos + nLocalZ * sin;
        const nz = -nLocalX * sin + nLocalZ * cos;
        pos.x += nx * push;
        pos.z += nz * push;
        out.nx = nx;
        out.nz = nz;
      }
      continue;
    }

    const closestX = Math.max(b.minX, Math.min(pos.x, b.maxX));
    const closestZ = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      out.hit = true;
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const push = radius - dist;
        pos.x += nx * push;
        pos.z += nz * push;
        out.nx = nx;
        out.nz = nz;
      } else {
        // Inside AABB: push out along nearest edge
        const dLeft = pos.x - b.minX;
        const dRight = b.maxX - pos.x;
        const dTop = pos.z - b.minZ;
        const dBot = b.maxZ - pos.z;
        const minEdge = Math.min(dLeft, dRight, dTop, dBot);
        if (minEdge === dLeft) {
          pos.x = b.minX - radius;
          out.nx = -1;
        } else if (minEdge === dRight) {
          pos.x = b.maxX + radius;
          out.nx = 1;
        } else if (minEdge === dTop) {
          pos.z = b.minZ - radius;
          out.nz = -1;
        } else {
          pos.z = b.maxZ + radius;
          out.nz = 1;
        }
      }
    }
  }
}

// Segment vs AABB/OBB intersection for camera collision (returns t in [0..1])
export function intersectSegmentBuildings(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  colliders: BuildingCollider[]
): number {
  let minT = 1.0;
  const dy = by - ay;

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    // Quick 2D bounding check
    if (
      Math.max(ax, bx) < b.minX ||
      Math.min(ax, bx) > b.maxX ||
      Math.max(az, bz) < b.minZ ||
      Math.min(az, bz) > b.maxZ
    ) {
      continue;
    }

    let sax = ax;
    let saz = az;
    let sdx = bx - ax;
    let sdz = bz - az;
    let boxMinX = b.minX;
    let boxMaxX = b.maxX;
    let boxMinZ = b.minZ;
    let boxMaxZ = b.maxZ;

    if (
      b.yaw !== undefined &&
      Math.abs(b.yaw) > 1e-4 &&
      b.cx !== undefined &&
      b.cz !== undefined &&
      b.halfW !== undefined &&
      b.halfD !== undefined
    ) {
      const cos = Math.cos(b.yaw);
      const sin = Math.sin(b.yaw);
      const rax = ax - b.cx;
      const raz = az - b.cz;
      const rbx = bx - b.cx;
      const rbz = bz - b.cz;
      sax = rax * cos - raz * sin;
      saz = rax * sin + raz * cos;
      const sbx = rbx * cos - rbz * sin;
      const sbz = rbx * sin + rbz * cos;
      sdx = sbx - sax;
      sdz = sbz - saz;
      boxMinX = -b.halfW;
      boxMaxX = b.halfW;
      boxMinZ = -b.halfD;
      boxMaxZ = b.halfD;
    }

    let tmin = 0;
    let tmax = minT;

    // X slab
    if (Math.abs(sdx) < 1e-6) {
      if (sax < boxMinX || sax > boxMaxX) continue;
    } else {
      const inv = 1 / sdx;
      let t1 = (boxMinX - sax) * inv;
      let t2 = (boxMaxX - sax) * inv;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    // Y slab (minY..b.height)
    const minY = b.minY ?? 0;
    if (Math.abs(dy) < 1e-6) {
      if (ay < minY || ay > b.height) continue;
    } else {
      const inv = 1 / dy;
      let t1 = (minY - ay) * inv;
      let t2 = (b.height - ay) * inv;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    // Z slab
    if (Math.abs(sdz) < 1e-6) {
      if (saz < boxMinZ || saz > boxMaxZ) continue;
    } else {
      const inv = 1 / sdz;
      let t1 = (boxMinZ - saz) * inv;
      let t2 = (boxMaxZ - saz) * inv;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (tmin > 0.02 && tmin < minT) {
      minT = tmin;
    }
  }

  return minT;
}

// ============================================================================
// POOLED PARTICLE BURSTS (InstancedMesh)
// ============================================================================

interface ParticleItem {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

export class ParticlePool {
  private mesh: THREE.InstancedMesh;
  private items: ParticleItem[] = [];
  private cursor = 0;
  private dummy = new THREE.Object3D();
  private capacity: number;

  constructor(scene: THREE.Scene, capacity = 90) {
    this.capacity = capacity;
    const geo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(capacity * 3),
      3
    );

    for (let i = 0; i < capacity; i++) {
      this.items.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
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

  public spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count = 8,
    speed = 5.5,
    scale = 1.0
  ): void {
    for (let k = 0; k < count; k++) {
      const p = this.items[this.cursor];
      this.cursor = (this.cursor + 1) % this.capacity;

      const angle = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(angle) * spd;
      p.vy = 1.8 + Math.random() * speed * 0.7;
      p.vz = Math.sin(angle) * spd;
      p.maxLife = 0.28 + Math.random() * 0.35;
      p.life = p.maxLife;
      p.scale = scale * (0.7 + Math.random() * 0.6);
      p.color.setHex(colorHex);
      this.mesh.setColorAt(
        (this.cursor + this.capacity - 1) % this.capacity,
        p.color
      );
    }
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  public update(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < this.capacity; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08) {
        p.y = 0.08;
        p.vy *= -0.3;
      }
      const s = p.scale * (p.life / p.maxLife);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.life * 6, p.life * 4, 0);
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (anyChanged) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
