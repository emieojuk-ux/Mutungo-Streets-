import * as THREE from 'three';
import { CharacterRig } from './models';
import { groundHeightAt } from './physics';

// ============================================================================
// PROCEDURAL CHARACTER ANIMATION CONTROLLER (Zero-GC, Smooth Damped Blending)
// ============================================================================

export type CharacterAnimState =
  | 'idle'
  | 'walk'
  | 'sprint'
  | 'jump'
  | 'fall'
  | 'land'
  | 'punch'
  | 'flee'
  | 'knockdown'
  | 'getup'
  | 'ride_moto'
  | 'ride_bike';

export interface CharacterAnimMemory {
  phase: number;
  idleSeed: number;
  glanceTimer: number;
  glanceTargetYaw: number;
  glanceTargetPitch: number;
  fleeLookTimer: number;
  fleeLookDir: number;
  pedalPhase: number;
}

export interface CharacterAnimParams {
  state: CharacterAnimState;
  dt: number;
  elapsed: number;
  speed: number;
  punchProgress?: number; // 0..1 across punch duration
  comboStep?: 0 | 1; // 0 = left hook, 1 = right cross
  downDir?: 1 | -1; // +1 fall forward, -1 fall backward
  downRoll?: number; // slight lateral tumble roll
  downSubPhase?: 'impact' | 'fall' | 'rest' | 'getup';
  downPhaseProgress?: number; // 0..1 within getup or impact
  steerAngle?: number; // for two-wheeler rider head/torso lean
  worldX?: number;
  worldY?: number;
  worldZ?: number;
  yaw?: number;
  lowLod?: boolean;
}

export function createAnimMemory(seed = 0): CharacterAnimMemory {
  return {
    phase: seed * 1.7,
    idleSeed: seed,
    glanceTimer: 1.5 + (seed % 5) * 0.6,
    glanceTargetYaw: 0,
    glanceTargetPitch: 0,
    fleeLookTimer: 0.8 + (seed % 3) * 0.4,
    fleeLookDir: seed % 2 === 0 ? 1 : -1,
    pedalPhase: seed * 1.1,
  };
}

export function resetCharacterPose(rig: CharacterRig): void {
  rig.bodyGroup.position.set(0, 0, 0);
  rig.bodyGroup.rotation.set(0, 0, 0);
  rig.lowerTorso.position.set(0, 0.86, 0);
  rig.lowerTorso.rotation.set(0, 0, 0);
  rig.upperTorso.rotation.set(0, 0, 0);
  rig.neck.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.leftShoulder.rotation.set(0, 0, 0);
  rig.rightShoulder.rotation.set(0, 0, 0);
  rig.leftElbow.rotation.set(0, 0, 0);
  rig.rightElbow.rotation.set(0, 0, 0);
  rig.leftWrist.rotation.set(0, 0, 0);
  rig.rightWrist.rotation.set(0, 0, 0);
  rig.leftHip.rotation.set(0, 0, 0);
  rig.rightHip.rotation.set(0, 0, 0);
  rig.leftKnee.rotation.set(0, 0, 0);
  rig.rightKnee.rotation.set(0, 0, 0);
  rig.leftAnkle.rotation.set(0, 0, 0);
  rig.rightAnkle.rotation.set(0, 0, 0);
}

// Reusable zero-GC target pose buffer
const _t = {
  bodyX: 0,
  bodyY: 0,
  bodyZ: 0,
  bodyRotX: 0,
  bodyRotY: 0,
  bodyRotZ: 0,
  lowerRotX: 0,
  lowerRotY: 0,
  lowerRotZ: 0,
  upperRotX: 0,
  upperRotY: 0,
  upperRotZ: 0,
  neckRotX: 0,
  neckRotY: 0,
  headRotX: 0,
  headRotY: 0,
  lShX: 0,
  lShY: 0,
  lShZ: -0.07,
  rShX: 0,
  rShY: 0,
  rShZ: 0.07,
  lElbX: -0.18,
  rElbX: -0.18,
  lWriX: 0,
  rWriX: 0,
  lHipX: 0,
  lHipY: 0,
  lHipZ: 0,
  rHipX: 0,
  rHipY: 0,
  rHipZ: 0,
  lKneeX: 0.04,
  rKneeX: 0.04,
  lAnkX: 0,
  rAnkX: 0,
};

function clearTargets(): void {
  _t.bodyX = 0;
  _t.bodyY = 0;
  _t.bodyZ = 0;
  _t.bodyRotX = 0;
  _t.bodyRotY = 0;
  _t.bodyRotZ = 0;
  _t.lowerRotX = 0;
  _t.lowerRotY = 0;
  _t.lowerRotZ = 0;
  _t.upperRotX = 0;
  _t.upperRotY = 0;
  _t.upperRotZ = 0;
  _t.neckRotX = 0;
  _t.neckRotY = 0;
  _t.headRotX = 0;
  _t.headRotY = 0;
  _t.lShX = 0.03;
  _t.lShY = 0;
  _t.lShZ = -0.08;
  _t.rShX = 0.03;
  _t.rShY = 0;
  _t.rShZ = 0.08;
  _t.lElbX = -0.2;
  _t.rElbX = -0.2;
  _t.lWriX = 0;
  _t.rWriX = 0;
  _t.lHipX = 0;
  _t.lHipY = 0;
  _t.lHipZ = -0.02;
  _t.rHipX = 0;
  _t.rHipY = 0;
  _t.rHipZ = 0.02;
  _t.lKneeX = 0.05;
  _t.rKneeX = 0.05;
  _t.lAnkX = -0.02;
  _t.rAnkX = -0.02;
}

export function updateCharacterAnimation(
  rig: CharacterRig,
  mem: CharacterAnimMemory,
  p: CharacterAnimParams
): void {
  const dt = p.dt;
  clearTargets();

  let blendRate = 14;

  switch (p.state) {
    case 'idle': {
      const t = p.elapsed + mem.idleSeed * 1.37;
      // Layered breathing & weight shift (non-robotic)
      const breath = Math.sin(t * 2.05) * 0.026 + Math.sin(t * 0.85) * 0.01;
      const sway = Math.sin(t * 0.62) * 0.032 + Math.sin(t * 1.17) * 0.012;

      mem.glanceTimer -= dt;
      if (mem.glanceTimer <= 0) {
        mem.glanceTimer = 2.0 + Math.random() * 3.4;
        if (Math.random() < 0.45) {
          mem.glanceTargetYaw = 0;
          mem.glanceTargetPitch = 0;
        } else {
          mem.glanceTargetYaw = (Math.random() - 0.5) * 0.58;
          mem.glanceTargetPitch = (Math.random() - 0.5) * 0.16;
        }
      }

      _t.bodyX = sway * 0.45;
      _t.bodyY = breath * 0.25;
      _t.lowerRotZ = sway * 0.7;
      _t.upperRotX = 0.03 + breath;
      _t.upperRotZ = -sway * 0.55;
      _t.neckRotY = mem.glanceTargetYaw * 0.4;
      _t.headRotY = mem.glanceTargetYaw * 0.6;
      _t.headRotX = mem.glanceTargetPitch - breath * 0.4;

      // Subtle relaxed arm asymmetry
      _t.lShX = 0.04 + Math.sin(t * 1.4) * 0.025;
      _t.rShX = 0.02 - Math.sin(t * 1.4) * 0.025;
      _t.lShZ = -0.09 - breath * 0.4;
      _t.rShZ = 0.09 + breath * 0.4;
      _t.lElbX = -0.24 + Math.sin(t * 1.1) * 0.04;
      _t.rElbX = -0.22 - Math.sin(t * 1.1) * 0.04;

      // Compensate knee slight flex during hip weight shift
      _t.lHipX = -0.03;
      _t.rHipX = -0.03;
      _t.lKneeX = 0.06 + Math.max(0, sway) * 0.45;
      _t.rKneeX = 0.06 + Math.max(0, -sway) * 0.45;
      blendRate = 8;
      break;
    }

    case 'walk': {
      const spd = Math.max(0.4, p.speed);
      const amp = THREE.MathUtils.clamp(spd / 6.2, 0.28, 1.0);
      const freq = 5.4 + spd * 0.85;
      mem.phase += dt * freq;

      const s = Math.sin(mem.phase);
      const c = Math.cos(mem.phase);

      // Legs: hip swings forward (-X) and back (+X); knee bends cleanly backward (+X)
      _t.lHipX = -0.52 * amp * s - 0.04 * amp;
      _t.rHipX = 0.52 * amp * s - 0.04 * amp;
      _t.lKneeX = 0.08 + Math.max(0, c) * 0.68 * amp;
      _t.rKneeX = 0.08 + Math.max(0, -c) * 0.68 * amp;
      _t.lAnkX = THREE.MathUtils.clamp(-_t.lHipX * 0.42 - _t.lKneeX * 0.35, -0.35, 0.35);
      _t.rAnkX = THREE.MathUtils.clamp(-_t.rHipX * 0.42 - _t.rKneeX * 0.35, -0.35, 0.35);

      // Counter-swinging arms with natural elbow bend
      _t.lShX = 0.42 * amp * s;
      _t.rShX = -0.42 * amp * s;
      _t.lElbX = -0.26 - Math.max(0, -s) * 0.34 * amp;
      _t.rElbX = -0.26 - Math.max(0, s) * 0.34 * amp;

      // Pelvis & chest counter-twist + subtle gait bounce
      _t.lowerRotY = s * 0.09 * amp;
      _t.lowerRotZ = c * 0.03 * amp;
      _t.upperRotY = -s * 0.14 * amp;
      _t.upperRotX = 0.07 * amp;
      _t.headRotX = -0.05 * amp;
      _t.bodyY = Math.abs(c) * 0.035 * amp - 0.015 * amp;
      blendRate = 16;
      break;
    }

    case 'sprint': {
      const spd = Math.max(6.0, p.speed);
      const amp = THREE.MathUtils.clamp(spd / 10.4, 0.78, 1.15);
      const freq = 9.2 + spd * 0.58;
      mem.phase += dt * freq;

      const s = Math.sin(mem.phase);
      const c = Math.cos(mem.phase);

      // Strong knee drive & full stride
      _t.lHipX = -0.88 * amp * s - 0.14;
      _t.rHipX = 0.88 * amp * s - 0.14;
      _t.lKneeX = 0.14 + Math.max(0, Math.cos(mem.phase - 0.35)) * 1.28 * amp;
      _t.rKneeX = 0.14 + Math.max(0, -Math.cos(mem.phase - 0.35)) * 1.28 * amp;
      _t.lAnkX = THREE.MathUtils.clamp(-_t.lHipX * 0.35 - _t.lKneeX * 0.3, -0.45, 0.45);
      _t.rAnkX = THREE.MathUtils.clamp(-_t.rHipX * 0.35 - _t.rKneeX * 0.3, -0.45, 0.45);

      // Pumping bent arms
      _t.lShX = 0.92 * amp * s - 0.1;
      _t.rShX = -0.92 * amp * s - 0.1;
      _t.lShZ = -0.14;
      _t.rShZ = 0.14;
      _t.lElbX = -1.18 - Math.max(0, -s) * 0.32;
      _t.rElbX = -1.18 - Math.max(0, s) * 0.32;

      // Forward sprint lean + head stabilization
      _t.lowerRotY = s * 0.13 * amp;
      _t.upperRotY = -s * 0.22 * amp;
      _t.upperRotX = 0.28;
      _t.neckRotX = -0.14;
      _t.headRotX = -0.12 + c * 0.03;
      _t.bodyY = Math.abs(c) * 0.065 - 0.03;
      blendRate = 18;
      break;
    }

    case 'jump': {
      _t.upperRotX = 0.12;
      _t.headRotX = -0.08;
      _t.lShX = -0.85;
      _t.rShX = -0.65;
      _t.lShZ = -0.28;
      _t.rShZ = 0.28;
      _t.lElbX = -0.65;
      _t.rElbX = -0.75;
      _t.lHipX = -0.48;
      _t.rHipX = -0.22;
      _t.lKneeX = 0.92;
      _t.rKneeX = 0.45;
      _t.lAnkX = 0.25;
      _t.rAnkX = 0.18;
      blendRate = 16;
      break;
    }

    case 'fall': {
      const flutter = Math.sin(p.elapsed * 14) * 0.08;
      _t.upperRotX = 0.18;
      _t.headRotX = 0.08;
      _t.lShX = -0.58 + flutter;
      _t.rShX = -0.58 - flutter;
      _t.lShZ = -0.52;
      _t.rShZ = 0.52;
      _t.lElbX = -0.55;
      _t.rElbX = -0.55;
      _t.lHipX = -0.32;
      _t.rHipX = -0.18;
      _t.lKneeX = 0.62;
      _t.rKneeX = 0.48;
      blendRate = 14;
      break;
    }

    case 'land': {
      _t.bodyY = -0.15;
      _t.upperRotX = 0.26;
      _t.headRotX = -0.18;
      _t.lShX = 0.22;
      _t.rShX = 0.22;
      _t.lShZ = -0.26;
      _t.rShZ = 0.26;
      _t.lElbX = -0.65;
      _t.rElbX = -0.65;
      _t.lHipX = -0.52;
      _t.rHipX = -0.52;
      _t.lKneeX = 0.96;
      _t.rKneeX = 0.96;
      _t.lAnkX = -0.42;
      _t.rAnkX = -0.42;
      blendRate = 22;
      break;
    }

    case 'punch': {
      const u = THREE.MathUtils.clamp(p.punchProgress ?? 0, 0, 1);
      // Fast snap out, brief impact hold, smooth recovery
      const strike =
        u < 0.35
          ? u / 0.35
          : u < 0.55
          ? 1.0
          : Math.max(0, 1 - (u - 0.55) / 0.45);
      const combo = p.comboStep ?? 0;

      // Subtle step/stride beneath punch if player is moving
      const moveAmp = THREE.MathUtils.clamp(p.speed / 6.2, 0, 0.7);
      if (moveAmp > 0.08) {
        mem.phase += dt * (5.5 + p.speed * 0.8);
      }
      const s = moveAmp > 0.08 ? Math.sin(mem.phase) * moveAmp : 0;

      if (combo === 0) {
        // Hit 1: Left Jab/Hook + Right Balance Pull-back
        _t.upperRotX = 0.16 * strike;
        _t.upperRotY = -0.48 * strike;
        _t.lowerRotY = -0.18 * strike;
        _t.headRotY = 0.42 * strike; // Keep eyes locked on target

        _t.lShX = -1.62 * strike;
        _t.lShZ = 0.22 * strike - 0.08;
        _t.lElbX = THREE.MathUtils.lerp(-1.25, -0.14, strike);

        _t.rShX = 0.46 * strike - 0.2;
        _t.rShZ = 0.18;
        _t.rElbX = -1.35;
      } else {
        // Hit 2: Right Cross + Left Tight Cheek Guard
        _t.upperRotX = 0.22 * strike;
        _t.upperRotY = 0.54 * strike;
        _t.lowerRotY = 0.22 * strike;
        _t.headRotY = -0.46 * strike;

        _t.rShX = -1.72 * strike;
        _t.rShZ = -0.18 * strike + 0.08;
        _t.rElbX = THREE.MathUtils.lerp(-1.35, -0.1, strike);

        _t.lShX = -1.08 * strike;
        _t.lShZ = 0.2 * strike - 0.08;
        _t.lElbX = -1.65;
      }

      // Boxer stance legs (plus walking blend if moving)
      _t.lHipX = -0.22 * strike - 0.4 * s;
      _t.rHipX = 0.22 * strike + 0.4 * s;
      _t.lKneeX = 0.32 * strike + 0.12;
      _t.rKneeX = 0.28 * strike + 0.12;
      _t.lAnkX = -0.14 * strike;
      _t.rAnkX = -0.14 * strike;
      _t.bodyY = -0.04 * strike;
      blendRate = 28;
      break;
    }

    case 'flee': {
      const spd = Math.max(4.5, p.speed);
      const freq = 11.5 + spd * 0.5;
      mem.phase += dt * freq;

      const s = Math.sin(mem.phase);
      const c = Math.cos(mem.phase);

      // Periodic panicked glance back at threat
      mem.fleeLookTimer -= dt;
      if (mem.fleeLookTimer <= 0) {
        mem.fleeLookTimer = 1.2 + Math.random() * 1.4;
        mem.fleeLookDir = mem.fleeLookDir > 0 ? -1 : 1;
      }
      const lookPulse = Math.max(0, Math.sin((p.elapsed + mem.idleSeed) * 2.1));

      _t.lHipX = -0.82 * s - 0.12;
      _t.rHipX = 0.82 * s - 0.12;
      _t.lKneeX = 0.14 + Math.max(0, c) * 1.18;
      _t.rKneeX = 0.14 + Math.max(0, -c) * 1.18;
      _t.lAnkX = -_t.lHipX * 0.3 - _t.lKneeX * 0.25;
      _t.rAnkX = -_t.rHipX * 0.3 - _t.rKneeX * 0.25;

      // Raised frightened arms pumping frantically
      _t.lShX = -2.05 + s * 0.45;
      _t.rShX = -2.05 - s * 0.45;
      _t.lShZ = -0.34;
      _t.rShZ = 0.34;
      _t.lElbX = -1.28 + c * 0.24;
      _t.rElbX = -1.28 - c * 0.24;

      _t.upperRotX = 0.22;
      _t.upperRotY = -s * 0.24;
      _t.upperRotZ = s * 0.09;
      _t.neckRotY = mem.fleeLookDir * lookPulse * 0.42;
      _t.headRotY = mem.fleeLookDir * lookPulse * 0.55;
      _t.headRotX = -0.14;
      _t.bodyY = Math.abs(c) * 0.055 - 0.02;
      blendRate = 18;
      break;
    }

    case 'knockdown': {
      const dir = p.downDir ?? -1; // -1 falls onto back, +1 falls forward
      const roll = p.downRoll ?? 0.25;
      const sub = p.downSubPhase ?? 'fall';

      if (sub === 'impact') {
        _t.bodyY = 0.03;
        _t.bodyRotX = -dir * 0.24;
        _t.upperRotX = -dir * 0.3;
        _t.lShX = -1.45;
        _t.rShX = -1.35;
        _t.lShZ = -0.68;
        _t.rShZ = 0.68;
        _t.lElbX = -0.4;
        _t.rElbX = -0.4;
        _t.lHipX = -0.25;
        _t.rHipX = 0.2;
        _t.lKneeX = 0.5;
        _t.rKneeX = 0.35;
        blendRate = 24;
      } else if (sub === 'fall') {
        _t.bodyY = 0.16;
        _t.bodyRotX = dir * 1.48;
        _t.bodyRotZ = roll * 0.45;
        _t.upperRotX = dir * 0.12;
        _t.lShX = -0.95;
        _t.rShX = -0.75;
        _t.lShZ = -0.58;
        _t.rShZ = 0.65;
        _t.lElbX = -0.62;
        _t.rElbX = -0.45;
        _t.lHipX = -0.24;
        _t.rHipX = 0.08;
        _t.lKneeX = 0.48;
        _t.rKneeX = 0.22;
        blendRate = 10;
      } else {
        // Resting on pavement
        const breath = Math.sin((p.elapsed + mem.idleSeed) * 2.5) * 0.025;
        _t.bodyY = 0.15;
        _t.bodyRotX = dir * 1.52;
        _t.bodyRotZ = roll * 0.35;
        _t.upperRotX = breath;
        _t.lShX = -0.65;
        _t.rShX = -0.52;
        _t.lShZ = -0.52;
        _t.rShZ = 0.56;
        _t.lElbX = -0.48;
        _t.rElbX = -0.35;
        _t.lHipX = -0.12;
        _t.rHipX = 0.06;
        _t.lKneeX = 0.28;
        _t.rKneeX = 0.18;
        blendRate = 8;
      }
      break;
    }

    case 'getup': {
      const u = THREE.MathUtils.clamp(p.downPhaseProgress ?? 0, 0, 1);
      const dir = p.downDir ?? -1;
      if (u < 0.5) {
        // Phase 1: push torso upward & tuck knees
        const t1 = u / 0.5;
        _t.bodyY = THREE.MathUtils.lerp(0.15, 0.04, t1);
        _t.bodyRotX = THREE.MathUtils.lerp(dir * 1.48, 0.42, t1);
        _t.bodyRotZ = THREE.MathUtils.lerp((p.downRoll ?? 0.2) * 0.35, 0, t1);
        _t.upperRotX = 0.45 * t1;
        _t.lShX = -0.85;
        _t.rShX = -0.85;
        _t.lShZ = -0.3;
        _t.rShZ = 0.3;
        _t.lElbX = -0.55;
        _t.rElbX = -0.55;
        _t.lHipX = -0.85 * t1;
        _t.rHipX = -0.55 * t1;
        _t.lKneeX = 1.25 * t1;
        _t.rKneeX = 0.95 * t1;
      } else {
        // Phase 2: stand up straight
        const t2 = (u - 0.5) / 0.5;
        _t.bodyY = THREE.MathUtils.lerp(0.04, 0, t2);
        _t.bodyRotX = THREE.MathUtils.lerp(0.42, 0, t2);
        _t.upperRotX = THREE.MathUtils.lerp(0.45, 0.04, t2);
        _t.lShX = THREE.MathUtils.lerp(-0.85, 0.04, t2);
        _t.rShX = THREE.MathUtils.lerp(-0.85, 0.04, t2);
        _t.lElbX = THREE.MathUtils.lerp(-0.55, -0.22, t2);
        _t.rElbX = THREE.MathUtils.lerp(-0.55, -0.22, t2);
        _t.lHipX = THREE.MathUtils.lerp(-0.85, 0, t2);
        _t.rHipX = THREE.MathUtils.lerp(-0.55, 0, t2);
        _t.lKneeX = THREE.MathUtils.lerp(1.25, 0.06, t2);
        _t.rKneeX = THREE.MathUtils.lerp(0.95, 0.06, t2);
      }
      blendRate = 12;
      break;
    }

    case 'ride_moto': {
      const steer = p.steerAngle ?? 0;
      // Seat is at (0, 0.74, -0.32); handlebars at (±0.28, 0.90, 0.46); pegs at (±0.21, 0.34, -0.08)
      _t.bodyY = -0.08;
      _t.bodyZ = -0.32;
      _t.upperRotX = 0.44;
      _t.upperRotY = -steer * 0.14;
      _t.neckRotX = -0.2;
      _t.headRotX = -0.18;
      _t.headRotY = steer * 0.45;

      // Reach arms directly onto handlebar grips
      _t.lShX = -1.16 + steer * 0.18;
      _t.rShX = -1.16 - steer * 0.18;
      _t.lShZ = 0.08;
      _t.rShZ = -0.08;
      _t.lElbX = -0.36;
      _t.rElbX = -0.36;

      // Knees tucked & boots on pegs
      _t.lHipX = -0.82;
      _t.rHipX = -0.82;
      _t.lHipY = 0.18;
      _t.rHipY = -0.18;
      _t.lHipZ = -0.18;
      _t.rHipZ = 0.18;
      _t.lKneeX = 1.38;
      _t.rKneeX = 1.38;
      _t.lAnkX = -0.45;
      _t.rAnkX = -0.45;
      blendRate = 18;
      break;
    }

    case 'ride_bike': {
      const steer = p.steerAngle ?? 0;
      const spd = Math.abs(p.speed);
      const pedaling = spd > 0.35;
      if (pedaling) {
        mem.pedalPhase += dt * Math.max(3.2, spd * 1.45);
      }

      // Saddle at (0, 0.91, -0.24); handlebars at (±0.24, 1.00, 0.39)
      _t.bodyY = 0.08;
      _t.bodyZ = -0.24;
      _t.upperRotX = 0.28 + (pedaling ? Math.sin(mem.pedalPhase * 2) * 0.03 : 0);
      _t.neckRotX = -0.14;
      _t.headRotX = -0.12;
      _t.headRotY = steer * 0.42;

      _t.lShX = -0.92 + steer * 0.16;
      _t.rShX = -0.92 - steer * 0.16;
      _t.lShZ = 0.04;
      _t.rShZ = -0.04;
      _t.lElbX = -0.35;
      _t.rElbX = -0.35;

      if (pedaling) {
        const sL = Math.sin(mem.pedalPhase);
        const sR = -sL;
        _t.lHipX = -0.62 + sL * 0.34;
        _t.rHipX = -0.62 + sR * 0.34;
        _t.lKneeX = 0.85 - Math.sin(mem.pedalPhase + 0.5) * 0.44;
        _t.rKneeX = 0.85 + Math.sin(mem.pedalPhase + 0.5) * 0.44;
        _t.lAnkX = -0.18;
        _t.rAnkX = -0.18;
      } else {
        // Foot planted down when stationary on bicycle
        _t.lHipX = -0.24;
        _t.lHipZ = -0.12;
        _t.lKneeX = 0.28;
        _t.lAnkX = -0.04;
        _t.rHipX = -0.68;
        _t.rKneeX = 0.92;
        _t.rAnkX = -0.2;
      }
      blendRate = 18;
      break;
    }
  }

  // Lightweight foot ground-contact IK on uneven curbs/piers when upright on foot
  if (
    !p.lowLod &&
    p.worldX !== undefined &&
    p.worldY !== undefined &&
    p.worldZ !== undefined &&
    p.yaw !== undefined &&
    (p.state === 'idle' || p.state === 'walk' || p.state === 'punch')
  ) {
    const rightX = Math.cos(p.yaw);
    const rightZ = -Math.sin(p.yaw);
    const lGround = groundHeightAt(p.worldX - rightX * 0.12, p.worldZ - rightZ * 0.12);
    const rGround = groundHeightAt(p.worldX + rightX * 0.12, p.worldZ + rightZ * 0.12);
    const dL = THREE.MathUtils.clamp(lGround - p.worldY, -0.16, 0.18);
    const dR = THREE.MathUtils.clamp(rGround - p.worldY, -0.16, 0.18);
    const minD = Math.min(dL, dR);
    if (Math.abs(dL - dR) > 0.025) {
      _t.bodyY += minD * 0.65;
      const liftL = Math.max(0, dL - minD);
      const liftR = Math.max(0, dR - minD);
      _t.lHipX -= liftL * 1.4;
      _t.lKneeX += liftL * 2.2;
      _t.rHipX -= liftR * 1.4;
      _t.rKneeX += liftR * 2.2;
    }
  }

  // Fast LOD path for distant NPCs (skips wrist/ankle/neck micro-damping)
  if (p.lowLod) {
    rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, _t.bodyY, blendRate, dt);
    rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, _t.bodyRotX, blendRate, dt);
    rig.upperTorso.rotation.x = THREE.MathUtils.damp(rig.upperTorso.rotation.x, _t.upperRotX, blendRate, dt);
    rig.leftShoulder.rotation.x = THREE.MathUtils.damp(rig.leftShoulder.rotation.x, _t.lShX, blendRate, dt);
    rig.rightShoulder.rotation.x = THREE.MathUtils.damp(rig.rightShoulder.rotation.x, _t.rShX, blendRate, dt);
    rig.leftHip.rotation.x = THREE.MathUtils.damp(rig.leftHip.rotation.x, _t.lHipX, blendRate, dt);
    rig.rightHip.rotation.x = THREE.MathUtils.damp(rig.rightHip.rotation.x, _t.rHipX, blendRate, dt);
    rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, _t.lKneeX, blendRate, dt);
    rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, _t.rKneeX, blendRate, dt);
    return;
  }

  // Smooth exponential damping across all humanoid joints
  rig.bodyGroup.position.x = THREE.MathUtils.damp(rig.bodyGroup.position.x, _t.bodyX, blendRate, dt);
  rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, _t.bodyY, blendRate, dt);
  rig.bodyGroup.position.z = THREE.MathUtils.damp(rig.bodyGroup.position.z, _t.bodyZ, blendRate, dt);
  rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, _t.bodyRotX, blendRate, dt);
  rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, _t.bodyRotY, blendRate, dt);
  rig.bodyGroup.rotation.z = THREE.MathUtils.damp(rig.bodyGroup.rotation.z, _t.bodyRotZ, blendRate, dt);

  rig.lowerTorso.rotation.x = THREE.MathUtils.damp(rig.lowerTorso.rotation.x, _t.lowerRotX, blendRate, dt);
  rig.lowerTorso.rotation.y = THREE.MathUtils.damp(rig.lowerTorso.rotation.y, _t.lowerRotY, blendRate, dt);
  rig.lowerTorso.rotation.z = THREE.MathUtils.damp(rig.lowerTorso.rotation.z, _t.lowerRotZ, blendRate, dt);

  rig.upperTorso.rotation.x = THREE.MathUtils.damp(rig.upperTorso.rotation.x, _t.upperRotX, blendRate, dt);
  rig.upperTorso.rotation.y = THREE.MathUtils.damp(rig.upperTorso.rotation.y, _t.upperRotY, blendRate, dt);
  rig.upperTorso.rotation.z = THREE.MathUtils.damp(rig.upperTorso.rotation.z, _t.upperRotZ, blendRate, dt);

  rig.neck.rotation.x = THREE.MathUtils.damp(rig.neck.rotation.x, _t.neckRotX, blendRate, dt);
  rig.neck.rotation.y = THREE.MathUtils.damp(rig.neck.rotation.y, _t.neckRotY, blendRate, dt);
  rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, _t.headRotX, blendRate, dt);
  rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, _t.headRotY, blendRate, dt);

  rig.leftShoulder.rotation.x = THREE.MathUtils.damp(rig.leftShoulder.rotation.x, _t.lShX, blendRate, dt);
  rig.leftShoulder.rotation.y = THREE.MathUtils.damp(rig.leftShoulder.rotation.y, _t.lShY, blendRate, dt);
  rig.leftShoulder.rotation.z = THREE.MathUtils.damp(rig.leftShoulder.rotation.z, _t.lShZ, blendRate, dt);

  rig.rightShoulder.rotation.x = THREE.MathUtils.damp(rig.rightShoulder.rotation.x, _t.rShX, blendRate, dt);
  rig.rightShoulder.rotation.y = THREE.MathUtils.damp(rig.rightShoulder.rotation.y, _t.rShY, blendRate, dt);
  rig.rightShoulder.rotation.z = THREE.MathUtils.damp(rig.rightShoulder.rotation.z, _t.rShZ, blendRate, dt);

  rig.leftElbow.rotation.x = THREE.MathUtils.damp(rig.leftElbow.rotation.x, _t.lElbX, blendRate, dt);
  rig.rightElbow.rotation.x = THREE.MathUtils.damp(rig.rightElbow.rotation.x, _t.rElbX, blendRate, dt);
  rig.leftWrist.rotation.x = THREE.MathUtils.damp(rig.leftWrist.rotation.x, _t.lWriX, blendRate, dt);
  rig.rightWrist.rotation.x = THREE.MathUtils.damp(rig.rightWrist.rotation.x, _t.rWriX, blendRate, dt);

  rig.leftHip.rotation.x = THREE.MathUtils.damp(rig.leftHip.rotation.x, _t.lHipX, blendRate, dt);
  rig.leftHip.rotation.y = THREE.MathUtils.damp(rig.leftHip.rotation.y, _t.lHipY, blendRate, dt);
  rig.leftHip.rotation.z = THREE.MathUtils.damp(rig.leftHip.rotation.z, _t.lHipZ, blendRate, dt);

  rig.rightHip.rotation.x = THREE.MathUtils.damp(rig.rightHip.rotation.x, _t.rHipX, blendRate, dt);
  rig.rightHip.rotation.y = THREE.MathUtils.damp(rig.rightHip.rotation.y, _t.rHipY, blendRate, dt);
  rig.rightHip.rotation.z = THREE.MathUtils.damp(rig.rightHip.rotation.z, _t.rHipZ, blendRate, dt);

  rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, _t.lKneeX, blendRate, dt);
  rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, _t.rKneeX, blendRate, dt);

  rig.leftAnkle.rotation.x = THREE.MathUtils.damp(rig.leftAnkle.rotation.x, _t.lAnkX, blendRate, dt);
  rig.rightAnkle.rotation.x = THREE.MathUtils.damp(rig.rightAnkle.rotation.x, _t.rAnkX, blendRate, dt);
}
