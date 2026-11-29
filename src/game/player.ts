import * as THREE from 'three';
import {
  CharacterAnimMemory,
  CharacterAnimState,
  createAnimMemory,
  resetCharacterPose,
  updateCharacterAnimation,
} from './characterAnimator';
import { CharacterRig, createCharacterRig } from './models';
import {
  clampToWorldBounds,
  CollisionPush,
  groundHeightAt,
  resolveCircleBuildings,
} from './physics';
import { InputState } from './types';
import { BuildingCollider } from './world';

// ============================================================================
// PLAYER CONTROLLER — Third-Person Movement, Sprint, 2-Hit Combo, Health & Cash
// ============================================================================

const _push: CollisionPush = { hit: false, nx: 0, nz: 0 };

export class PlayerController {
  public rig: CharacterRig;
  public animMem: CharacterAnimMemory = createAnimMemory(0);
  public x = 0;
  public y = 0;
  public z = 148; // Start near Waterfront Promenade facing Downtown
  public yaw = Math.PI; // Facing North (-Z)
  public speed = 0;
  public vy = 0;
  public health = 100;
  public maxHealth = 100;
  public cash = 250;
  public inVehicleIndex = -1; // -1 means on foot
  public punchTimer = 0;
  public readonly punchDuration = 0.28;
  public punchCooldown = 0;
  public comboStep: 0 | 1 = 0;
  public comboWindowTimer = 0;
  public hitFlashTimer = 0;
  public landTimer = 0;
  private isGrounded = true;

  private walkSpeed = 6.2;
  private sprintSpeed = 10.4;
  private radius = 0.48;

  constructor(scene: THREE.Scene, shadowTex: THREE.Texture, castShadow: boolean) {
    this.rig = createCharacterRig({
      shirtColor: 0xf97316, // Signature coral-orange Solara jacket
      pantsColor: 0x1e293b,
      skinColor: 0xe6b89c,
      hairColor: 0x1c1917,
      shoeColor: 0x0f172a,
      helmetColor: 0xf97316,
      hasShades: true,
      hasBackpack: true,
      hairStyle: 1,
      shadowTex,
      castShadow,
    });
    this.reset();
    scene.add(this.rig.group);
  }

  public reset(spawnX = -2, spawnZ = 142, spawnYaw = Math.PI): void {
    this.x = spawnX;
    this.z = spawnZ;
    this.y = groundHeightAt(this.x, this.z);
    this.yaw = spawnYaw;
    this.speed = 0;
    this.vy = 0;
    this.health = 100;
    this.cash = 250;
    this.inVehicleIndex = -1;
    this.punchTimer = 0;
    this.punchCooldown = 0;
    this.comboStep = 0;
    this.comboWindowTimer = 0;
    this.hitFlashTimer = 0;
    this.landTimer = 0;
    this.isGrounded = true;
    this.rig.helmetGroup.visible = false;
    this.rig.group.visible = true;
    resetCharacterPose(this.rig);
    this.syncMesh();
  }

  public setHelmetEquipped(equipped: boolean): void {
    this.rig.helmetGroup.visible = equipped;
  }

  public applyDamage(amount: number): void {
    if (this.health <= 0) return;
    this.health = Math.max(0, this.health - amount);
    this.hitFlashTimer = 0.16;
  }

  public heal(amount: number): void {
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  public updateOnFoot(
    dt: number,
    elapsed: number,
    input: InputState,
    cameraYaw: number,
    colliders: BuildingCollider[],
    onPunch: (hitX: number, hitZ: number) => void
  ): void {
    this.rig.group.visible = true;
    this.rig.helmetGroup.visible = false;

    if (this.punchCooldown > 0) this.punchCooldown -= dt;
    if (this.punchTimer > 0) this.punchTimer = Math.max(0, this.punchTimer - dt);
    if (this.comboWindowTimer > 0) {
      this.comboWindowTimer = Math.max(0, this.comboWindowTimer - dt);
    } else {
      this.comboStep = 0;
    }
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    if (this.landTimer > 0) this.landTimer = Math.max(0, this.landTimer - dt);

    // 2-Hit Punch Combo Attack (preserves existing hitboxes & cooldowns)
    if (input.attackPressed && this.punchCooldown <= 0) {
      if (this.comboWindowTimer > 0) {
        this.comboStep = this.comboStep === 0 ? 1 : 0;
      } else {
        this.comboStep = 0;
      }
      this.punchTimer = this.punchDuration;
      this.punchCooldown = 0.34;
      this.comboWindowTimer = 0.95;
      const hx = this.x + Math.sin(this.yaw) * 1.15;
      const hz = this.z + Math.cos(this.yaw) * 1.15;
      onPunch(hx, hz);
    }

    // Camera-relative movement direction
    const inputMag = Math.hypot(input.moveX, input.moveY);
    if (inputMag > 0.08) {
      const fwdX = -Math.sin(cameraYaw);
      const fwdZ = -Math.cos(cameraYaw);
      const rightX = Math.cos(cameraYaw);
      const rightZ = -Math.sin(cameraYaw);

      const moveDirX = fwdX * input.moveY + rightX * input.moveX;
      const moveDirZ = fwdZ * input.moveY + rightZ * input.moveX;
      const norm = Math.hypot(moveDirX, moveDirZ) || 1;
      const nx = moveDirX / norm;
      const nz = moveDirZ / norm;

      const targetSpeed =
        (input.sprint ? this.sprintSpeed : this.walkSpeed) * Math.min(1, inputMag);
      this.speed = THREE.MathUtils.damp(this.speed, targetSpeed, 14, dt);

      const targetYaw = Math.atan2(nx, nz);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * (1 - Math.exp(-15 * dt));

      this.x += Math.sin(this.yaw) * this.speed * dt;
      this.z += Math.cos(this.yaw) * this.speed * dt;
    } else {
      this.speed = THREE.MathUtils.damp(this.speed, 0, 16, dt);
      if (this.speed < 0.05) this.speed = 0;
    }

    resolveCircleBuildings(this, this.radius, colliders, _push);
    clampToWorldBounds(this, this.radius);

    // Smooth step/fall vertical grounding
    const targetY = groundHeightAt(this.x, this.z);
    const drop = this.y - targetY;
    if (drop > 0.14) {
      this.isGrounded = false;
      this.vy -= 20 * dt;
      this.y += this.vy * dt;
      if (this.y <= targetY) {
        this.y = targetY;
        this.vy = 0;
        this.isGrounded = true;
        this.landTimer = 0.16;
      }
    } else {
      if (!this.isGrounded) {
        this.isGrounded = true;
        this.vy = 0;
        this.landTimer = 0.14;
      }
      this.y = THREE.MathUtils.damp(this.y, targetY, 18, dt);
    }

    // Brief hit flash feedback without distorting limbs
    const s = this.hitFlashTimer > 0 ? 1.07 : 1.0;
    this.rig.bodyGroup.scale.set(s, 1.0, s);

    // Determine procedural animation state
    let animState: CharacterAnimState = 'idle';
    if (!this.isGrounded) {
      animState = this.vy > 0.5 ? 'jump' : 'fall';
    } else if (this.punchTimer > 0) {
      animState = 'punch';
    } else if (this.landTimer > 0 && this.speed < 1.5) {
      animState = 'land';
    } else if (this.speed > 6.8 || (input.sprint && this.speed > 2.2)) {
      animState = 'sprint';
    } else if (this.speed >= 0.25) {
      animState = 'walk';
    }

    const punchProgress =
      this.punchTimer > 0 ? 1 - this.punchTimer / this.punchDuration : 0;

    updateCharacterAnimation(this.rig, this.animMem, {
      state: animState,
      dt,
      elapsed,
      speed: this.speed,
      punchProgress,
      comboStep: this.comboStep,
      worldX: this.x,
      worldY: this.y,
      worldZ: this.z,
      yaw: this.yaw,
      lowLod: false,
    });

    this.syncMesh();
  }

  public syncMesh(): void {
    this.rig.group.position.set(this.x, this.y, this.z);
    this.rig.group.rotation.y = this.yaw;
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.rig.group);
  }
}
