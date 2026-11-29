import * as THREE from 'three';
import { VEHICLE_SPECS } from './constants';
import { buildPerformanceSedanRig } from './performanceSedanBuilder';
import { buildSportsCarRig } from './sportsCarBuilder';
import { CityTextures } from './textures';
import { VehicleType } from './types';
import { vehicleAssetRegistry } from './vehicleAssets';
import { PaintFinish } from './vehicleDamage';
import {
  createPaintMaterial as createUpgradedPaintMaterial,
  makeDetailedWheel as makeUpgradedWheel,
} from './vehicleParts';

// ============================================================================
// PROCEDURAL 3D MODELS — Articulated Humanoids & Composite Vehicle Rigs
// ============================================================================

export interface CharacterRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  lowerTorso: THREE.Group;
  upperTorso: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  helmetGroup: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftWrist: THREE.Group;
  rightWrist: THREE.Group;
  leftHip: THREE.Group;
  rightHip: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightAnkle: THREE.Group;
  // Backward-compatible joint aliases
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  shadow: THREE.Mesh;
}

export interface CharacterRigOptions {
  shirtColor: number;
  pantsColor: number;
  skinColor: number;
  hairColor: number;
  shoeColor?: number;
  helmetColor?: number;
  hasShades?: boolean;
  hasBackpack?: boolean;
  hairStyle?: 0 | 1 | 2;
  shadowTex: THREE.Texture;
  castShadow?: boolean;
}

export interface VehicleRig {
  group: THREE.Group;
  chassisGroup: THREE.Group;
  frontLeftPivot: THREE.Group;
  frontRightPivot: THREE.Group;
  wheelMeshes: THREE.Group[];
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  sirenRedMat?: THREE.MeshStandardMaterial;
  sirenBlueMat?: THREE.MeshStandardMaterial;
  shadow: THREE.Mesh;
  // Extended showroom & damage rigging
  paintMat: THREE.MeshPhysicalMaterial;
  glassMat?: THREE.MeshPhysicalMaterial;
  reverseLightMat?: THREE.MeshStandardMaterial;
  indicatorLeftMat?: THREE.MeshStandardMaterial;
  indicatorRightMat?: THREE.MeshStandardMaterial;
  bonnetGroup?: THREE.Group;
  bootGroup?: THREE.Group;
  frontBumperGroup?: THREE.Group;
  rearBumperGroup?: THREE.Group;
  leftDoorGroup?: THREE.Group;
  rightDoorGroup?: THREE.Group;
  leftMirror?: THREE.Group;
  rightMirror?: THREE.Group;
  roofGroup?: THREE.Group;
  spoilerGroup?: THREE.Group;
  exhaustGroup?: THREE.Group;
  steeringWheelPivot?: THREE.Group;
  hlLeftMesh?: THREE.Object3D;
  hlRightMesh?: THREE.Object3D;
  tlLeftMesh?: THREE.Object3D;
  tlRightMesh?: THREE.Object3D;
  windshieldMesh?: THREE.Mesh;
  rearGlassMesh?: THREE.Mesh;
  leftGlassMesh?: THREE.Mesh;
  rightGlassMesh?: THREE.Mesh;
  windshieldCrackMesh?: THREE.Mesh;
  rearCrackMesh?: THREE.Mesh;
  leftCrackMesh?: THREE.Mesh;
  rightCrackMesh?: THREE.Mesh;
  windshieldCrackMat?: THREE.MeshBasicMaterial;
  rearCrackMat?: THREE.MeshBasicMaterial;
  leftCrackMat?: THREE.MeshBasicMaterial;
  rightCrackMat?: THREE.MeshBasicMaterial;
  grimeMesh?: THREE.Mesh;
  grimeMat?: THREE.MeshStandardMaterial;
  wheelPivots?: THREE.Group[];
  wheelTires?: THREE.Mesh[];
  wheelBaseY?: number;
  detailGroup?: THREE.Group;
  firstPersonAnchor?: THREE.Object3D;
  interiorGlowMat?: THREE.MeshStandardMaterial;
}

export interface VehicleRigOptions {
  paintFinish?: PaintFinish;
  wheelStyle?: 0 | 1;
  textures?: CityTextures;
}

// ============================================================================
// Shared Low-Poly Humanoid & Vehicle Geometries + Material Pool
// ============================================================================

const sharedGeos = {
  // Humanoid torso & clothing
  pelvis: new THREE.CylinderGeometry(0.145, 0.162, 0.18, 10),
  belt: new THREE.CylinderGeometry(0.156, 0.156, 0.045, 10),
  buckle: new THREE.BoxGeometry(0.055, 0.04, 0.025),
  chest: new THREE.CylinderGeometry(0.182, 0.142, 0.35, 10),
  collar: new THREE.CylinderGeometry(0.105, 0.132, 0.068, 10),
  placket: new THREE.BoxGeometry(0.036, 0.31, 0.02),
  packBody: new THREE.CapsuleGeometry(0.105, 0.14, 3, 8),
  packFlap: new THREE.BoxGeometry(0.19, 0.06, 0.12),

  // Neck, head & facial features
  neck: new THREE.CylinderGeometry(0.052, 0.062, 0.11, 8),
  cranium: new THREE.SphereGeometry(0.145, 10, 8),
  jaw: new THREE.SphereGeometry(0.095, 8, 6),
  ear: new THREE.SphereGeometry(0.026, 6, 5),
  nose: new THREE.BoxGeometry(0.026, 0.042, 0.032),
  eye: new THREE.SphereGeometry(0.017, 6, 5),
  brow: new THREE.BoxGeometry(0.036, 0.011, 0.014),
  hairShort: new THREE.SphereGeometry(0.149, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56),
  hairSwept: new THREE.CapsuleGeometry(0.115, 0.08, 3, 8),
  capCrown: new THREE.SphereGeometry(0.152, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.52),
  capBrim: new THREE.CylinderGeometry(0.155, 0.16, 0.018, 10, 1, false, -0.95, 1.9),
  visor: new THREE.BoxGeometry(0.23, 0.055, 0.045),

  // Motorcycle full-face helmet
  helmetDome: new THREE.SphereGeometry(0.176, 12, 10),
  helmetChin: new THREE.CylinderGeometry(0.156, 0.144, 0.105, 10),
  helmetVisor: new THREE.CylinderGeometry(0.172, 0.172, 0.088, 12, 1, true, -0.88, 1.76),
  helmetStripe: new THREE.BoxGeometry(0.042, 0.022, 0.34),

  // Articulated arm joints & segments
  shoulderJoint: new THREE.SphereGeometry(0.066, 8, 6),
  sleeve: new THREE.CylinderGeometry(0.064, 0.054, 0.13, 8),
  upperArm: new THREE.CapsuleGeometry(0.044, 0.15, 3, 7),
  elbowJoint: new THREE.SphereGeometry(0.043, 7, 6),
  forearm: new THREE.CylinderGeometry(0.044, 0.035, 0.22, 8),
  hand: new THREE.CapsuleGeometry(0.033, 0.042, 3, 6),

  // Articulated leg joints & segments
  hipJoint: new THREE.SphereGeometry(0.072, 8, 6),
  thigh: new THREE.CylinderGeometry(0.075, 0.059, 0.38, 8),
  kneeJoint: new THREE.SphereGeometry(0.057, 7, 6),
  shin: new THREE.CylinderGeometry(0.058, 0.045, 0.36, 8),
  ankleCuff: new THREE.CylinderGeometry(0.046, 0.044, 0.04, 8),
  shoeUpper: new THREE.CapsuleGeometry(0.046, 0.105, 3, 7),
  shoeSole: new THREE.BoxGeometry(0.104, 0.028, 0.215),

  // Shadow & vehicle wheels
  shadowPlane: new THREE.PlaneGeometry(1, 1),
  tire: new THREE.CylinderGeometry(0.33, 0.33, 0.22, 12),
  rim: new THREE.CylinderGeometry(0.19, 0.19, 0.24, 8),
};

sharedGeos.shoeUpper.rotateX(Math.PI / 2);
sharedGeos.tire.rotateZ(Math.PI / 2);
sharedGeos.rim.rotateZ(Math.PI / 2);

// Material pool so NPCs & player reuse shared GPU materials cleanly
const matPool = new Map<string, THREE.MeshStandardMaterial>();
function getPooledStdMat(
  color: number,
  roughness: number,
  metalness = 0.04
): THREE.MeshStandardMaterial {
  const key = `${color}_${roughness.toFixed(2)}_${metalness.toFixed(2)}`;
  let m = matPool.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    matPool.set(key, m);
  }
  return m;
}

const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });
const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
const beltMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.55, metalness: 0.15 });
const buckleMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.25, metalness: 0.85 });
const soleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.82, metalness: 0.02 });
const packMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78, metalness: 0.08 });

const tireMat = new THREE.MeshStandardMaterial({
  color: 0x18181b,
  roughness: 0.88,
  metalness: 0.05,
});

const rimMat = new THREE.MeshStandardMaterial({
  color: 0xd4d4d8,
  roughness: 0.25,
  metalness: 0.85,
});

const darkTrimMat = new THREE.MeshStandardMaterial({
  color: 0x1e293b,
  roughness: 0.65,
  metalness: 0.25,
});

const glassMat = new THREE.MeshPhysicalMaterial({
  color: 0x0f172a,
  roughness: 0.08,
  metalness: 0.65,
  clearcoat: 1.0,
  clearcoatRoughness: 0.06,
});

const helmetVisorMat = new THREE.MeshPhysicalMaterial({
  color: 0x090d16,
  roughness: 0.06,
  metalness: 0.72,
  clearcoat: 1.0,
  clearcoatRoughness: 0.04,
  side: THREE.DoubleSide,
});

export function createCharacterRig(options: CharacterRigOptions): CharacterRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const cast = !!options.castShadow;
  const shirtMat = getPooledStdMat(options.shirtColor, 0.74, 0.05);
  const collarMat = getPooledStdMat(options.shirtColor, 0.84, 0.02);
  const pantsMat = getPooledStdMat(options.pantsColor, 0.84, 0.04);
  const skinMat = getPooledStdMat(options.skinColor, 0.64, 0.02);
  const hairMat = getPooledStdMat(options.hairColor, 0.86, 0.04);
  const shoeMat = getPooledStdMat(options.shoeColor ?? 0x1e293b, 0.52, 0.12);

  // --------------------------------------------------------------------------
  // 1. Lower Torso / Pelvis + Belt (world y = 0.86)
  // --------------------------------------------------------------------------
  const lowerTorso = new THREE.Group();
  lowerTorso.position.set(0, 0.86, 0);
  bodyGroup.add(lowerTorso);

  const pelvisMesh = new THREE.Mesh(sharedGeos.pelvis, pantsMat);
  pelvisMesh.position.set(0, 0.055, 0);
  pelvisMesh.scale.set(1.18, 1, 0.78);
  pelvisMesh.castShadow = cast;
  lowerTorso.add(pelvisMesh);

  const beltMesh = new THREE.Mesh(sharedGeos.belt, beltMat);
  beltMesh.position.set(0, 0.13, 0);
  beltMesh.scale.set(1.2, 1, 0.82);
  lowerTorso.add(beltMesh);

  const buckleMesh = new THREE.Mesh(sharedGeos.buckle, buckleMat);
  buckleMesh.position.set(0, 0.13, 0.132);
  lowerTorso.add(buckleMesh);

  // --------------------------------------------------------------------------
  // 2. Upper Torso / Chest + Collar + Optional Backpack (world y = 1.00)
  // --------------------------------------------------------------------------
  const upperTorso = new THREE.Group();
  upperTorso.position.set(0, 0.14, 0);
  lowerTorso.add(upperTorso);

  const chestMesh = new THREE.Mesh(sharedGeos.chest, shirtMat);
  chestMesh.position.set(0, 0.175, 0);
  chestMesh.scale.set(1.22, 1, 0.78);
  chestMesh.castShadow = cast;
  chestMesh.receiveShadow = true;
  upperTorso.add(chestMesh);

  const collarMesh = new THREE.Mesh(sharedGeos.collar, collarMat);
  collarMesh.position.set(0, 0.352, -0.01);
  collarMesh.scale.set(1.1, 1, 0.94);
  upperTorso.add(collarMesh);

  const placketMesh = new THREE.Mesh(sharedGeos.placket, darkTrimMat);
  placketMesh.position.set(0, 0.17, 0.136);
  upperTorso.add(placketMesh);

  if (options.hasBackpack) {
    const pack = new THREE.Mesh(sharedGeos.packBody, packMat);
    pack.position.set(0, 0.175, -0.17);
    pack.scale.set(1.18, 1, 0.65);
    pack.castShadow = cast;
    const flap = new THREE.Mesh(sharedGeos.packFlap, darkTrimMat);
    flap.position.set(0, 0.255, -0.185);
    upperTorso.add(pack, flap);
  }

  // --------------------------------------------------------------------------
  // 3. Neck, Head, Facial Details, Hair & Motorcycle Helmet
  // --------------------------------------------------------------------------
  const neck = new THREE.Group();
  neck.position.set(0, 0.35, 0);
  upperTorso.add(neck);

  const neckMesh = new THREE.Mesh(sharedGeos.neck, skinMat);
  neckMesh.position.set(0, 0.05, 0);
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.set(0, 0.095, 0);
  neck.add(head);

  const cranium = new THREE.Mesh(sharedGeos.cranium, skinMat);
  cranium.position.set(0, 0.132, 0);
  cranium.scale.set(0.92, 1.06, 0.98);
  cranium.castShadow = cast;
  head.add(cranium);

  const jaw = new THREE.Mesh(sharedGeos.jaw, skinMat);
  jaw.position.set(0, 0.072, 0.032);
  jaw.scale.set(0.94, 0.78, 0.96);
  head.add(jaw);

  const nose = new THREE.Mesh(sharedGeos.nose, skinMat);
  nose.position.set(0, 0.125, 0.138);
  nose.rotation.x = -0.18;
  head.add(nose);

  const earL = new THREE.Mesh(sharedGeos.ear, skinMat);
  earL.position.set(-0.13, 0.13, 0);
  earL.scale.set(0.45, 1, 0.75);
  const earR = new THREE.Mesh(sharedGeos.ear, skinMat);
  earR.position.set(0.13, 0.13, 0);
  earR.scale.set(0.45, 1, 0.75);
  head.add(earL, earR);

  // Eyes & eyebrows
  for (const sx of [-1, 1]) {
    const sclera = new THREE.Mesh(sharedGeos.eye, scleraMat);
    sclera.position.set(sx * 0.044, 0.15, 0.124);
    sclera.scale.set(1.05, 0.85, 0.65);
    const pupil = new THREE.Mesh(sharedGeos.eye, eyeMat);
    pupil.position.set(sx * 0.044, 0.15, 0.132);
    pupil.scale.set(0.62, 0.62, 0.55);
    const brow = new THREE.Mesh(sharedGeos.brow, hairMat);
    brow.position.set(sx * 0.044, 0.178, 0.13);
    head.add(sclera, pupil, brow);
  }

  // Hair variations
  const hairStyle = options.hairStyle ?? 0;
  if (hairStyle === 2) {
    // Sporty baseball cap
    const capMat = getPooledStdMat(options.shirtColor, 0.75, 0.05);
    const crown = new THREE.Mesh(sharedGeos.capCrown, capMat);
    crown.position.set(0, 0.145, -0.005);
    crown.scale.set(0.95, 1.04, 1.02);
    const brim = new THREE.Mesh(sharedGeos.capBrim, darkTrimMat);
    brim.position.set(0, 0.168, 0.055);
    brim.rotation.x = 0.08;
    head.add(crown, brim);
  } else {
    const hair = new THREE.Mesh(
      hairStyle === 1 ? sharedGeos.hairSwept : sharedGeos.hairShort,
      hairMat
    );
    if (hairStyle === 1) {
      hair.position.set(0, 0.215, -0.005);
      hair.rotation.x = Math.PI * 0.44;
      hair.scale.set(0.98, 1, 0.92);
    } else {
      hair.position.set(0, 0.142, -0.01);
      hair.scale.set(0.96, 1.06, 1.02);
    }
    head.add(hair);
  }

  if (options.hasShades) {
    const visor = new THREE.Mesh(sharedGeos.visor, darkTrimMat);
    visor.position.set(0, 0.152, 0.132);
    head.add(visor);
  }

  // Full-Face Sport Motorcycle Helmet (toggled visible on Apex 600 & traffic riders)
  const helmetGroup = new THREE.Group();
  helmetGroup.position.set(0, 0.132, 0.004);
  helmetGroup.visible = false;
  head.add(helmetGroup);

  const helmetShellMat = new THREE.MeshPhysicalMaterial({
    color: options.helmetColor ?? options.shirtColor,
    roughness: 0.18,
    metalness: 0.38,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
  });
  const helmetDome = new THREE.Mesh(sharedGeos.helmetDome, helmetShellMat);
  helmetDome.scale.set(0.98, 1.04, 1.12);
  helmetDome.castShadow = cast;

  const helmetChin = new THREE.Mesh(sharedGeos.helmetChin, helmetShellMat);
  helmetChin.position.set(0, -0.056, 0.024);
  helmetChin.scale.set(0.96, 1, 1.12);

  const helmetVisor = new THREE.Mesh(sharedGeos.helmetVisor, helmetVisorMat);
  helmetVisor.position.set(0, 0.008, 0.025);

  const helmetStripe = new THREE.Mesh(sharedGeos.helmetStripe, buckleMat);
  helmetStripe.position.set(0, 0.172, 0);

  helmetGroup.add(helmetDome, helmetChin, helmetVisor, helmetStripe);

  // --------------------------------------------------------------------------
  // 4. Articulated Left & Right Arms (Shoulder -> Elbow -> Wrist/Hand)
  // --------------------------------------------------------------------------
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.235, 0.295, 0);
    upperTorso.add(shoulder);

    const shoulderBall = new THREE.Mesh(sharedGeos.shoulderJoint, shirtMat);
    shoulderBall.castShadow = cast;
    const sleeve = new THREE.Mesh(sharedGeos.sleeve, shirtMat);
    sleeve.position.set(0, -0.062, 0);
    sleeve.castShadow = cast;
    const upperArmMesh = new THREE.Mesh(sharedGeos.upperArm, skinMat);
    upperArmMesh.position.set(0, -0.145, 0);
    upperArmMesh.castShadow = cast;
    shoulder.add(shoulderBall, sleeve, upperArmMesh);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.25, 0);
    shoulder.add(elbow);

    const elbowBall = new THREE.Mesh(sharedGeos.elbowJoint, skinMat);
    const forearmMesh = new THREE.Mesh(sharedGeos.forearm, skinMat);
    forearmMesh.position.set(0, -0.11, 0);
    forearmMesh.castShadow = cast;
    elbow.add(elbowBall, forearmMesh);

    const wrist = new THREE.Group();
    wrist.position.set(0, -0.22, 0);
    elbow.add(wrist);

    const handMesh = new THREE.Mesh(sharedGeos.hand, skinMat);
    handMesh.position.set(0, -0.042, 0.008);
    handMesh.scale.set(0.82, 1.0, 1.08);
    wrist.add(handMesh);

    return { shoulder, elbow, wrist };
  };

  const armL = buildArm(-1);
  const armR = buildArm(1);

  // --------------------------------------------------------------------------
  // 5. Articulated Left & Right Legs (Hip -> Knee -> Ankle/Shoe)
  // --------------------------------------------------------------------------
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, -0.02, 0);
    lowerTorso.add(hip);

    const hipBall = new THREE.Mesh(sharedGeos.hipJoint, pantsMat);
    const thighMesh = new THREE.Mesh(sharedGeos.thigh, pantsMat);
    thighMesh.position.set(0, -0.19, 0);
    thighMesh.castShadow = cast;
    hip.add(hipBall, thighMesh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.38, 0);
    hip.add(knee);

    const kneeBall = new THREE.Mesh(sharedGeos.kneeJoint, pantsMat);
    const shinMesh = new THREE.Mesh(sharedGeos.shin, pantsMat);
    shinMesh.position.set(0, -0.18, 0);
    shinMesh.castShadow = cast;
    knee.add(kneeBall, shinMesh);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.36, 0);
    knee.add(ankle);

    const cuffMesh = new THREE.Mesh(sharedGeos.ankleCuff, pantsMat);
    cuffMesh.position.set(0, -0.012, 0);
    const shoeUpper = new THREE.Mesh(sharedGeos.shoeUpper, shoeMat);
    shoeUpper.position.set(0, -0.056, 0.042);
    shoeUpper.scale.set(1.06, 0.72, 1.0);
    shoeUpper.castShadow = cast;
    const shoeSole = new THREE.Mesh(sharedGeos.shoeSole, soleMat);
    shoeSole.position.set(0, -0.086, 0.044);
    ankle.add(cuffMesh, shoeUpper, shoeSole);

    return { hip, knee, ankle };
  };

  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // --------------------------------------------------------------------------
  // 6. Ground Contact Shadow
  // --------------------------------------------------------------------------
  const shadowMat = new THREE.MeshBasicMaterial({
    map: options.shadowTex,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadow = new THREE.Mesh(sharedGeos.shadowPlane, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  shadow.scale.set(0.92, 0.92, 1);
  group.add(shadow);

  return {
    group,
    bodyGroup,
    lowerTorso,
    upperTorso,
    neck,
    head,
    helmetGroup,
    leftShoulder: armL.shoulder,
    rightShoulder: armR.shoulder,
    leftElbow: armL.elbow,
    rightElbow: armR.elbow,
    leftWrist: armL.wrist,
    rightWrist: armR.wrist,
    leftHip: legL.hip,
    rightHip: legR.hip,
    leftKnee: legL.knee,
    rightKnee: legR.knee,
    leftAnkle: legL.ankle,
    rightAnkle: legR.ankle,
    leftArm: armL.shoulder,
    rightArm: armR.shoulder,
    leftLeg: legL.hip,
    rightLeg: legR.hip,
    shadow,
  };
}

const interiorDarkMat = new THREE.MeshStandardMaterial({
  color: 0x111827,
  roughness: 0.85,
  metalness: 0.05,
});
const seatMat = new THREE.MeshStandardMaterial({
  color: 0x27272a,
  roughness: 0.78,
  metalness: 0.06,
});
const chromeMat = new THREE.MeshStandardMaterial({
  color: 0xe2e8f0,
  roughness: 0.16,
  metalness: 0.92,
});
const brakeDiscMat = new THREE.MeshStandardMaterial({
  color: 0x94a3b8,
  roughness: 0.35,
  metalness: 0.82,
});
const grilleMat = new THREE.MeshStandardMaterial({
  color: 0x0f172a,
  roughness: 0.55,
  metalness: 0.45,
});

function createPaintMaterial(colorHex: number, finish: PaintFinish): THREE.MeshPhysicalMaterial {
  return createUpgradedPaintMaterial(colorHex, finish);
}

function attachOptionalExternalVehicleAsset(rig: VehicleRig, type: VehicleType): VehicleRig {
  const externalScene = vehicleAssetRegistry.cloneTemplateScene(type);
  if (externalScene) {
    for (const child of rig.chassisGroup.children) {
      child.visible = false;
    }
    rig.chassisGroup.add(externalScene);
  }
  return rig;
}

export function createVehicleRig(
  type: VehicleType,
  colorHex: number,
  shadowTex: THREE.Texture,
  castShadow: boolean,
  options: VehicleRigOptions = {}
): VehicleRig {
  if (type === 'bicycle' || type === 'motorcycle') {
    return attachOptionalExternalVehicleAsset(
      createTwoWheelerRig(type, colorHex, shadowTex, castShadow, options),
      type
    );
  }
  if (type === 'sports') {
    return attachOptionalExternalVehicleAsset(
      buildSportsCarRig(colorHex, shadowTex, castShadow, options),
      type
    );
  }
  if (type === 'performance_sedan') {
    return attachOptionalExternalVehicleAsset(
      buildPerformanceSedanRig(colorHex, shadowTex, castShadow, options),
      type
    );
  }

  const finish: PaintFinish = options.paintFinish ?? 'gloss';
  const wheelStyle: 0 | 1 = options.wheelStyle ?? 0;
  const textures = options.textures;
  const spec = VEHICLE_SPECS[type];

  const group = new THREE.Group();
  const chassisGroup = new THREE.Group();
  group.add(chassisGroup);

  const paintMat = createPaintMaterial(colorHex, finish);
  const secondaryPaintMat =
    type === 'police'
      ? createPaintMaterial(0xf8fafc, 'gloss')
      : paintMat;

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: type === 'police' ? 0x334155 : 0x64748b,
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.42,
    clearcoat: 1.0,
    depthWrite: false,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 0.35,
    roughness: 0.15,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.4,
    roughness: 0.25,
  });

  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xffffff,
    emissiveIntensity: 0.1,
    roughness: 0.2,
  });

  const indicatorLeftMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.15,
    roughness: 0.25,
  });

  const indicatorRightMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.15,
    roughness: 0.25,
  });

  const w = spec.width;
  const len = spec.length;
  const isSuv = type === 'suv';
  const isPickup = type === 'pickup';
  const isVan = type === 'van';
  const isCompact = type === 'compact';
  const isSports = (type as VehicleType) === 'sports';
  const isPolice = type === 'police';

  const bodyH = isSports ? 0.46 : isVan ? 0.72 : isSuv || isPickup ? 0.62 : 0.54;
  const groundClear = isSuv || isPickup ? 0.36 : isSports ? 0.22 : 0.28;
  const bodyY = groundClear + bodyH * 0.5;
  const wheelR = isSuv || isPickup ? 0.39 : isSports ? 0.32 : 0.33;
  const tireW = isSports ? 0.26 : 0.22;

  // --------------------------------------------------------------------------
  // 1. Structural Core & Wheel Arches
  // --------------------------------------------------------------------------
  const floorPan = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.88, 0.1, len * 0.88),
    interiorDarkMat
  );
  floorPan.position.set(0, groundClear + 0.05, 0);
  chassisGroup.add(floorPan);

  // Central chassis / sill rails (never detaches)
  const sillGeo = new THREE.BoxGeometry(w * 0.92, bodyH * 0.55, len * 0.86);
  const centralCore = new THREE.Mesh(sillGeo, paintMat);
  centralCore.position.set(0, groundClear + bodyH * 0.3, 0);
  centralCore.castShadow = castShadow;
  centralCore.receiveShadow = true;
  chassisGroup.add(centralCore);

  // Front & rear quarter fenders + wheel arch flares
  const wheelX = w * 0.47;
  const wheelZFront = len * 0.32;
  const wheelZRear = -len * 0.31;

  const archGeo = new THREE.BoxGeometry(0.14, 0.16, wheelR * 2.15);
  for (const [ax, az] of [
    [-w * 0.49, wheelZFront],
    [w * 0.49, wheelZFront],
    [-w * 0.49, wheelZRear],
    [w * 0.49, wheelZRear],
  ]) {
    const arch = new THREE.Mesh(archGeo, isSuv || isPickup ? darkTrimMat : paintMat);
    arch.position.set(ax, wheelR + wheelR * 0.62, az);
    chassisGroup.add(arch);
  }

  // Sculpted front and rear nose/tail blocks
  const noseLen = isVan ? len * 0.16 : isSports ? len * 0.27 : len * 0.24;
  const noseBlock = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.94, bodyH * 0.78, noseLen),
    paintMat
  );
  noseBlock.position.set(0, bodyY - 0.04, len * 0.5 - noseLen * 0.5 - 0.04);
  noseBlock.castShadow = castShadow;
  chassisGroup.add(noseBlock);

  if (isPickup) {
    // Open cargo bed walls & bed floor
    const bedLen = len * 0.4;
    const bedFloor = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.84, 0.08, bedLen),
      darkTrimMat
    );
    bedFloor.position.set(0, groundClear + 0.28, -len * 0.28);
    const bedSideGeo = new THREE.BoxGeometry(0.12, bodyH * 0.85, bedLen);
    const bedL = new THREE.Mesh(bedSideGeo, paintMat);
    bedL.position.set(-w * 0.44, bodyY + 0.04, -len * 0.28);
    const bedR = new THREE.Mesh(bedSideGeo, paintMat);
    bedR.position.set(w * 0.44, bodyY + 0.04, -len * 0.28);
    chassisGroup.add(bedFloor, bedL, bedR);
  } else {
    const rearLen = isVan ? len * 0.34 : isCompact ? len * 0.2 : len * 0.24;
    const rearBlock = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.94, bodyH * 0.82, rearLen),
      paintMat
    );
    rearBlock.position.set(0, bodyY - 0.02, -len * 0.5 + rearLen * 0.5 + 0.04);
    rearBlock.castShadow = castShadow;
    chassisGroup.add(rearBlock);
  }

  // Front grille + engine radiator core visible if hood flies off
  const engineBlock = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.42, bodyH * 0.45, noseLen * 0.72),
    grilleMat
  );
  engineBlock.position.set(0, bodyY - 0.02, len * 0.32);
  chassisGroup.add(engineBlock);

  const grille = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.52, bodyH * 0.36, 0.06),
    grilleMat
  );
  grille.position.set(0, bodyY - 0.04, len * 0.5 - 0.01);
  chassisGroup.add(grille);

  // --------------------------------------------------------------------------
  // 2. Cabin Greenhouse Frame, Interior & Glass Panes
  // --------------------------------------------------------------------------
  const cabinW = w * 0.86;
  const cabinH = isVan ? 0.72 : isSuv ? 0.56 : isSports ? 0.38 : 0.48;
  const cabinLen = isVan
    ? len * 0.78
    : isCompact
    ? len * 0.58
    : isPickup
    ? len * 0.34
    : isSports
    ? len * 0.44
    : len * 0.5;
  const cabinZ = isVan ? -0.18 : isPickup ? 0.22 : isCompact ? -0.22 : -0.12;
  const beltlineY = groundClear + bodyH;
  const roofY = beltlineY + cabinH;

  // Interior seats, headrests, dashboard, steering wheel & rear-view mirror
  const seatBackGeo = new THREE.BoxGeometry(cabinW * 0.32, 0.38, 0.1);
  const seatBaseGeo = new THREE.BoxGeometry(cabinW * 0.34, 0.1, 0.34);
  const headrestGeo = new THREE.BoxGeometry(cabinW * 0.18, 0.13, 0.07);
  for (const sx of [-cabinW * 0.24, cabinW * 0.24]) {
    const sb = new THREE.Mesh(seatBaseGeo, seatMat);
    sb.position.set(sx, groundClear + 0.22, cabinZ + 0.06);
    const sBack = new THREE.Mesh(seatBackGeo, seatMat);
    sBack.position.set(sx, groundClear + 0.44, cabinZ - 0.08);
    sBack.rotation.x = -0.14;
    const hr = new THREE.Mesh(headrestGeo, seatMat);
    hr.position.set(sx, groundClear + 0.68, cabinZ - 0.11);
    chassisGroup.add(sb, sBack, hr);
  }
  if (!isSports && !isPickup) {
    const rearBench = new THREE.Mesh(
      new THREE.BoxGeometry(cabinW * 0.78, 0.32, 0.28),
      seatMat
    );
    rearBench.position.set(0, groundClear + 0.32, cabinZ - cabinLen * 0.3);
    chassisGroup.add(rearBench);
  }

  // Dashboard + Instrument Cluster + Turning Steering Wheel + Rear-view Mirror
  const dashZ = cabinZ + cabinLen * 0.34;
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(cabinW * 0.88, 0.2, 0.24),
    interiorDarkMat
  );
  dash.position.set(0, beltlineY - 0.06, dashZ);
  chassisGroup.add(dash);

  const clusterMat = textures?.gaugeCluster
    ? new THREE.MeshBasicMaterial({ map: textures.gaugeCluster })
    : new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const cluster = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.09), clusterMat);
  cluster.position.set(-cabinW * 0.24, beltlineY + 0.01, dashZ - 0.125);
  cluster.rotation.y = Math.PI;
  chassisGroup.add(cluster);

  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(-cabinW * 0.24, beltlineY + 0.03, dashZ - 0.18);
  steeringWheelPivot.rotation.x = -0.35;
  const swRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.115, 0.018, 6, 12),
    interiorDarkMat
  );
  const swSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.022, 0.016), chromeMat);
  steeringWheelPivot.add(swRing, swSpoke);
  chassisGroup.add(steeringWheelPivot);

  const rearViewMirror = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.045, 0.03),
    interiorDarkMat
  );
  rearViewMirror.position.set(0, roofY - 0.08, dashZ - 0.04);
  chassisGroup.add(rearViewMirror);

  // Pillars (A, B, C)
  const pillarGeo = new THREE.BoxGeometry(0.08, cabinH + 0.04, 0.09);
  for (const sx of [-cabinW * 0.46, cabinW * 0.46]) {
    const pA = new THREE.Mesh(pillarGeo, darkTrimMat);
    pA.position.set(sx, beltlineY + cabinH * 0.5, cabinZ + cabinLen * 0.42);
    pA.rotation.x = -0.32;
    const pC = new THREE.Mesh(pillarGeo, darkTrimMat);
    pC.position.set(sx, beltlineY + cabinH * 0.5, cabinZ - cabinLen * 0.44);
    pC.rotation.x = isCompact || isVan ? 0.15 : 0.32;
    chassisGroup.add(pA, pC);
  }

  // Glass Panes & Crack Overlays
  const wsH = cabinH * 0.96;
  const windshieldMesh = new THREE.Mesh(
    new THREE.BoxGeometry(cabinW * 0.88, wsH, 0.04),
    glassMat
  );
  windshieldMesh.position.set(0, beltlineY + cabinH * 0.48, cabinZ + cabinLen * 0.46);
  windshieldMesh.rotation.x = -0.44;
  chassisGroup.add(windshieldMesh);

  const rearGlassMesh = new THREE.Mesh(
    new THREE.BoxGeometry(cabinW * 0.86, wsH * 0.92, 0.04),
    glassMat
  );
  rearGlassMesh.position.set(0, beltlineY + cabinH * 0.48, cabinZ - cabinLen * 0.47);
  rearGlassMesh.rotation.x = isCompact || isVan ? 0.18 : 0.44;
  chassisGroup.add(rearGlassMesh);

  const sideWinGeo = new THREE.BoxGeometry(0.03, cabinH * 0.82, cabinLen * 0.78);
  const leftGlassMesh = new THREE.Mesh(sideWinGeo, glassMat);
  leftGlassMesh.position.set(-cabinW * 0.47, beltlineY + cabinH * 0.46, cabinZ);
  const rightGlassMesh = new THREE.Mesh(sideWinGeo, glassMat);
  rightGlassMesh.position.set(cabinW * 0.47, beltlineY + cabinH * 0.46, cabinZ);
  chassisGroup.add(leftGlassMesh, rightGlassMesh);

  const makeCrackOverlay = (pw: number, ph: number) => {
    const mat = new THREE.MeshBasicMaterial({
      map: textures?.crackMinor ?? null,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), mat);
    m.visible = false;
    return { m, mat };
  };

  const wsCrack = makeCrackOverlay(cabinW * 0.84, wsH * 0.9);
  wsCrack.m.position.set(0, beltlineY + cabinH * 0.48, cabinZ + cabinLen * 0.465);
  wsCrack.m.rotation.x = -0.44;

  const rgCrack = makeCrackOverlay(cabinW * 0.82, wsH * 0.82);
  rgCrack.m.position.set(0, beltlineY + cabinH * 0.48, cabinZ - cabinLen * 0.475);
  rgCrack.m.rotation.x = isCompact || isVan ? 0.18 : 0.44;

  const lgCrack = makeCrackOverlay(cabinLen * 0.72, cabinH * 0.76);
  lgCrack.m.position.set(-cabinW * 0.48, beltlineY + cabinH * 0.46, cabinZ);
  lgCrack.m.rotation.y = Math.PI / 2;

  const rgSideCrack = makeCrackOverlay(cabinLen * 0.72, cabinH * 0.76);
  rgSideCrack.m.position.set(cabinW * 0.48, beltlineY + cabinH * 0.46, cabinZ);
  rgSideCrack.m.rotation.y = Math.PI / 2;

  chassisGroup.add(wsCrack.m, rgCrack.m, lgCrack.m, rgSideCrack.m);

  // --------------------------------------------------------------------------
  // 3. Deformable / Detachable Panels (Roof, Bonnet, Boot, Bumpers, Doors, Mirrors)
  // --------------------------------------------------------------------------
  // Roof Group
  const roofGroup = new THREE.Group();
  roofGroup.position.set(0, roofY, cabinZ);
  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(cabinW * 0.94, 0.08, cabinLen * 0.88),
    isPolice ? secondaryPaintMat : paintMat
  );
  roofCap.castShadow = castShadow;
  roofGroup.add(roofCap);

  let sirenRedMat: THREE.MeshStandardMaterial | undefined;
  let sirenBlueMat: THREE.MeshStandardMaterial | undefined;
  if (isPolice) {
    const barBase = new THREE.Mesh(
      new THREE.BoxGeometry(cabinW * 0.82, 0.07, 0.24),
      darkTrimMat
    );
    barBase.position.set(0, 0.06, 0.04);
    sirenRedMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0.4,
      roughness: 0.2,
    });
    sirenBlueMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.4,
      roughness: 0.2,
    });
    const redPod = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.11, 0.2), sirenRedMat);
    redPod.position.set(-0.27, 0.06, 0);
    const bluePod = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.11, 0.2), sirenBlueMat);
    bluePod.position.set(0.27, 0.06, 0);
    barBase.add(redPod, bluePod);
    roofGroup.add(barBase);
  } else if (isCompact || isSuv) {
    // Roof rails
    const railGeo = new THREE.BoxGeometry(0.05, 0.05, cabinLen * 0.72);
    const railL = new THREE.Mesh(railGeo, darkTrimMat);
    railL.position.set(-cabinW * 0.38, 0.06, 0);
    const railR = new THREE.Mesh(railGeo, darkTrimMat);
    railR.position.set(cabinW * 0.38, 0.06, 0);
    roofGroup.add(railL, railR);
  }
  chassisGroup.add(roofGroup);

  // Bonnet / Hood Group (hinged at rear cowl so denting pops it upward)
  const bonnetGroup = new THREE.Group();
  const bonnetLen = isVan ? len * 0.15 : isSports ? len * 0.32 : len * 0.27;
  const bonnetHingeZ = len * 0.5 - bonnetLen - 0.04;
  bonnetGroup.position.set(0, beltlineY - 0.02, bonnetHingeZ);
  const bonnetMesh = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.86, 0.07, bonnetLen),
    paintMat
  );
  bonnetMesh.position.set(0, 0, bonnetLen * 0.5);
  bonnetMesh.castShadow = castShadow;
  bonnetGroup.add(bonnetMesh);
  if (isSports) {
    const scoop = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.055, bonnetLen * 0.42),
      darkTrimMat
    );
    scoop.position.set(0, 0.045, bonnetLen * 0.42);
    bonnetGroup.add(scoop);
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
    const st = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.015, bonnetLen * 0.94),
      stripeMat
    );
    st.position.set(0, 0.04, bonnetLen * 0.5);
    bonnetGroup.add(st);
  }
  chassisGroup.add(bonnetGroup);

  // Boot / Trunk / Tailgate Group
  const bootGroup = new THREE.Group();
  const bootLen = isPickup ? 0.09 : isCompact || isVan ? 0.12 : len * 0.22;
  const bootHingeZ = -len * 0.5 + bootLen;
  bootGroup.position.set(0, beltlineY - 0.02, bootHingeZ);
  const bootMesh = new THREE.Mesh(
    new THREE.BoxGeometry(
      w * 0.84,
      isPickup || isCompact || isVan ? bodyH * 0.65 : 0.07,
      bootLen
    ),
    paintMat
  );
  bootMesh.position.set(
    0,
    isPickup || isCompact || isVan ? -bodyH * 0.3 : 0,
    -bootLen * 0.45
  );
  bootGroup.add(bootMesh);
  if (isSuv) {
    // Rear-mounted spare tire on SUV tailgate
    const spareTire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.18, 12),
      tireMat
    );
    spareTire.rotation.x = Math.PI / 2;
    spareTire.position.set(0, -0.14, -bootLen - 0.06);
    bootGroup.add(spareTire);
  }
  chassisGroup.add(bootGroup);

  // Doors (Left & Right) + Chrome/Trim Handles + Side Mirrors
  const doorLen = isVan ? len * 0.42 : len * 0.38;
  const doorGeo = new THREE.BoxGeometry(0.08, bodyH * 0.84, doorLen);
  const handleGeo = new THREE.BoxGeometry(0.035, 0.045, 0.16);
  const doorMat = isPolice ? secondaryPaintMat : paintMat;

  const leftDoorGroup = new THREE.Group();
  leftDoorGroup.position.set(-w * 0.48, bodyY, cabinZ + 0.12);
  const leftDoorMesh = new THREE.Mesh(doorGeo, doorMat);
  const leftHandle = new THREE.Mesh(handleGeo, chromeMat);
  leftHandle.position.set(-0.04, 0.12, -doorLen * 0.24);
  leftDoorGroup.add(leftDoorMesh, leftHandle);

  const rightDoorGroup = new THREE.Group();
  rightDoorGroup.position.set(w * 0.48, bodyY, cabinZ + 0.12);
  const rightDoorMesh = new THREE.Mesh(doorGeo, doorMat);
  const rightHandle = new THREE.Mesh(handleGeo, chromeMat);
  rightHandle.position.set(0.04, 0.12, -doorLen * 0.24);
  rightDoorGroup.add(rightDoorMesh, rightHandle);

  chassisGroup.add(leftDoorGroup, rightDoorGroup);

  // Side Mirrors
  const buildMirror = (side: -1 | 1) => {
    const mg = new THREE.Group();
    mg.position.set(side * (w * 0.51), beltlineY + 0.06, cabinZ + cabinLen * 0.34);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.05), darkTrimMat);
    arm.position.set(side * 0.04, 0, 0);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.1), paintMat);
    housing.position.set(side * 0.1, 0.01, -0.02);
    mg.add(arm, housing);
    return mg;
  };
  const leftMirror = buildMirror(-1);
  const rightMirror = buildMirror(1);
  chassisGroup.add(leftMirror, rightMirror);

  // Front & Rear Bumpers + Fog Lights & Indicators
  const frontBumperGroup = new THREE.Group();
  frontBumperGroup.position.set(0, groundClear + 0.07, len * 0.5 + 0.03);
  const fbMesh = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.96, 0.2, 0.18),
    isSports ? paintMat : darkTrimMat
  );
  frontBumperGroup.add(fbMesh);
  if (isPolice) {
    const pushBar = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.48, 0.28, 0.1),
      grilleMat
    );
    pushBar.position.set(0, 0.09, 0.09);
    frontBumperGroup.add(pushBar);
  } else {
    const fogGeo = new THREE.BoxGeometry(0.16, 0.07, 0.04);
    const fogL = new THREE.Mesh(fogGeo, headlightMat);
    fogL.position.set(-w * 0.34, 0, 0.085);
    const fogR = new THREE.Mesh(fogGeo, headlightMat);
    fogR.position.set(w * 0.34, 0, 0.085);
    frontBumperGroup.add(fogL, fogR);
  }
  chassisGroup.add(frontBumperGroup);

  const rearBumperGroup = new THREE.Group();
  rearBumperGroup.position.set(0, groundClear + 0.07, -len * 0.5 - 0.03);
  const rbMesh = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.96, 0.2, 0.18),
    isSports ? paintMat : darkTrimMat
  );
  rearBumperGroup.add(rbMesh);
  chassisGroup.add(rearBumperGroup);

  // Exhaust Outlets
  const exhaustGroup = new THREE.Group();
  exhaustGroup.position.set(0, groundClear + 0.02, -len * 0.5 - 0.06);
  const pipeGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.18, 8);
  pipeGeo.rotateX(Math.PI / 2);
  const exL = new THREE.Mesh(pipeGeo, chromeMat);
  exL.position.set(-w * 0.28, 0, 0);
  exhaustGroup.add(exL);
  if (isSports || isPolice || isSuv) {
    const exR = new THREE.Mesh(pipeGeo, chromeMat);
    exR.position.set(w * 0.28, 0, 0);
    exhaustGroup.add(exR);
  }
  chassisGroup.add(exhaustGroup);

  // Optional Rear Spoiler for Sports
  let spoilerGroup: THREE.Group | undefined;
  if (isSports) {
    spoilerGroup = new THREE.Group();
    spoilerGroup.position.set(0, beltlineY + 0.16, -len * 0.44);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.06, 0.26), darkTrimMat);
    wing.position.set(0, 0.12, 0);
    const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.11), darkTrimMat);
    strutL.position.set(-w * 0.28, 0, 0);
    const strutR = strutL.clone();
    strutR.position.x = w * 0.28;
    spoilerGroup.add(wing, strutL, strutR);
    chassisGroup.add(spoilerGroup);
  }

  // --------------------------------------------------------------------------
  // 4. Split Headlights, Taillights, Reverse Lights & Turn Indicators
  // --------------------------------------------------------------------------
  const hlGeo = new THREE.BoxGeometry(0.32, 0.13, 0.08);
  const hlLeftMesh = new THREE.Mesh(hlGeo, headlightMat);
  hlLeftMesh.position.set(-w * 0.34, bodyY + 0.06, len * 0.5 - 0.01);
  const hlRightMesh = new THREE.Mesh(hlGeo, headlightMat);
  hlRightMesh.position.set(w * 0.34, bodyY + 0.06, len * 0.5 - 0.01);

  const indGeo = new THREE.BoxGeometry(0.11, 0.09, 0.08);
  const indFL = new THREE.Mesh(indGeo, indicatorLeftMat);
  indFL.position.set(-w * 0.44, bodyY + 0.05, len * 0.5 - 0.02);
  const indFR = new THREE.Mesh(indGeo, indicatorRightMat);
  indFR.position.set(w * 0.44, bodyY + 0.05, len * 0.5 - 0.02);

  const tlLeftMesh = new THREE.Mesh(hlGeo, taillightMat);
  tlLeftMesh.position.set(-w * 0.34, bodyY + 0.08, -len * 0.5 + 0.01);
  const tlRightMesh = new THREE.Mesh(hlGeo, taillightMat);
  tlRightMesh.position.set(w * 0.34, bodyY + 0.08, -len * 0.5 + 0.01);

  const revGeo = new THREE.BoxGeometry(0.14, 0.08, 0.08);
  const revL = new THREE.Mesh(revGeo, reverseLightMat);
  revL.position.set(-w * 0.2, bodyY + 0.06, -len * 0.5 + 0.01);
  const revR = new THREE.Mesh(revGeo, reverseLightMat);
  revR.position.set(w * 0.2, bodyY + 0.06, -len * 0.5 + 0.01);

  const indRL = new THREE.Mesh(indGeo, indicatorLeftMat);
  indRL.position.set(-w * 0.44, bodyY + 0.08, -len * 0.5 + 0.01);
  const indRR = new THREE.Mesh(indGeo, indicatorRightMat);
  indRR.position.set(w * 0.44, bodyY + 0.08, -len * 0.5 + 0.01);

  chassisGroup.add(
    hlLeftMesh,
    hlRightMesh,
    indFL,
    indFR,
    tlLeftMesh,
    tlRightMesh,
    revL,
    revR,
    indRL,
    indRR
  );

  // --------------------------------------------------------------------------
  // 5. Progressive Grime / Scratch / Mud / Char Overlay Shell
  // --------------------------------------------------------------------------
  const grimeMat = new THREE.MeshStandardMaterial({
    map: textures?.damageGrime ?? null,
    transparent: true,
    opacity: 0,
    roughness: 0.95,
    metalness: 0.05,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const grimeMesh = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.97, bodyH * 0.92, len * 0.96),
    grimeMat
  );
  grimeMesh.position.set(0, bodyY + 0.01, 0);
  grimeMesh.visible = false;
  chassisGroup.add(grimeMesh);

  // --------------------------------------------------------------------------
  // 6. Four Detailed Wheel Assemblies (Curved Treaded Tires + Stationary Calipers)
  // --------------------------------------------------------------------------
  const wheelY = wheelR;
  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(-wheelX, wheelY, wheelZFront);
  const fl = makeUpgradedWheel(wheelR, tireW, wheelStyle, castShadow, textures, -1);
  frontLeftPivot.add(fl.wheel, fl.caliperGroup);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(wheelX, wheelY, wheelZFront);
  const fr = makeUpgradedWheel(wheelR, tireW, wheelStyle, castShadow, textures, 1);
  frontRightPivot.add(fr.wheel, fr.caliperGroup);

  const rearLeftPivot = new THREE.Group();
  rearLeftPivot.position.set(-wheelX, wheelY, wheelZRear);
  const rl = makeUpgradedWheel(wheelR, tireW, wheelStyle, castShadow, textures, -1);
  rearLeftPivot.add(rl.wheel, rl.caliperGroup);

  const rearRightPivot = new THREE.Group();
  rearRightPivot.position.set(wheelX, wheelY, wheelZRear);
  const rr = makeUpgradedWheel(wheelR, tireW, wheelStyle, castShadow, textures, 1);
  rearRightPivot.add(rr.wheel, rr.caliperGroup);

  group.add(frontLeftPivot, frontRightPivot, rearLeftPivot, rearRightPivot);

  // --------------------------------------------------------------------------
  // 7. Ground Contact Shadow
  // --------------------------------------------------------------------------
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadow = new THREE.Mesh(sharedGeos.shadowPlane, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  shadow.scale.set(w * 1.35, len * 1.25, 1);
  group.add(shadow);

  return attachOptionalExternalVehicleAsset(
    {
      group,
      chassisGroup,
      frontLeftPivot,
      frontRightPivot,
      wheelMeshes: [fl.wheel, fr.wheel, rl.wheel, rr.wheel],
      headlightMat,
      taillightMat,
      sirenRedMat,
      sirenBlueMat,
      shadow,
      paintMat,
      glassMat,
      reverseLightMat,
      indicatorLeftMat,
      indicatorRightMat,
      bonnetGroup,
      bootGroup,
      frontBumperGroup,
      rearBumperGroup,
      leftDoorGroup,
      rightDoorGroup,
      leftMirror,
      rightMirror,
      roofGroup,
      spoilerGroup,
      exhaustGroup,
      steeringWheelPivot,
      hlLeftMesh,
      hlRightMesh,
      tlLeftMesh,
      tlRightMesh,
      windshieldMesh,
      rearGlassMesh,
      leftGlassMesh,
      rightGlassMesh,
      windshieldCrackMesh: wsCrack.m,
      rearCrackMesh: rgCrack.m,
      leftCrackMesh: lgCrack.m,
      rightCrackMesh: rgSideCrack.m,
      windshieldCrackMat: wsCrack.mat,
      rearCrackMat: rgCrack.mat,
      leftCrackMat: lgCrack.mat,
      rightCrackMat: rgSideCrack.mat,
      grimeMesh,
      grimeMat,
      wheelPivots: [frontLeftPivot, frontRightPivot, rearLeftPivot, rearRightPivot],
      wheelTires: [fl.tireMesh, fr.tireMesh, rl.tireMesh, rr.tireMesh],
      wheelBaseY: wheelY,
    },
    type
  );
}

function createTwoWheelerRig(
  type: 'bicycle' | 'motorcycle',
  colorHex: number,
  shadowTex: THREE.Texture,
  castShadow: boolean,
  options: VehicleRigOptions = {}
): VehicleRig {
  const spec = VEHICLE_SPECS[type];
  const group = new THREE.Group();
  const chassisGroup = new THREE.Group();
  group.add(chassisGroup);

  const finish: PaintFinish = options.paintFinish ?? 'gloss';
  const paintMat = createPaintMaterial(colorHex, finish);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x64748b,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.45,
    clearcoat: 1.0,
    depthWrite: false,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: type === 'bicycle' ? 0.25 : 0.45,
    roughness: 0.2,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.4,
    roughness: 0.3,
  });

  const isMoto = type === 'motorcycle';
  const wheelR = isMoto ? 0.31 : 0.34;
  const tireThick = isMoto ? 0.16 : 0.065;
  const wheelbaseHalf = isMoto ? 0.72 : 0.58;

  const bikeTireGeo = new THREE.CylinderGeometry(wheelR, wheelR, tireThick, 16);
  bikeTireGeo.rotateZ(Math.PI / 2);
  const bikeRimGeo = new THREE.CylinderGeometry(wheelR * 0.68, wheelR * 0.68, tireThick + 0.015, 10);
  bikeRimGeo.rotateZ(Math.PI / 2);
  const bikeDiscGeo = new THREE.CylinderGeometry(wheelR * 0.44, wheelR * 0.44, 0.025, 10);
  bikeDiscGeo.rotateZ(Math.PI / 2);

  const makeBikeWheel = (): { wg: THREE.Group; tire: THREE.Mesh } => {
    const wg = new THREE.Group();
    const t = new THREE.Mesh(bikeTireGeo, tireMat);
    const r = new THREE.Mesh(bikeRimGeo, rimMat);
    const d = new THREE.Mesh(bikeDiscGeo, brakeDiscMat);
    t.castShadow = castShadow;
    wg.add(t, r, d);
    return { wg, tire: t };
  };

  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(0, wheelR, wheelbaseHalf);
  const fw = makeBikeWheel();
  frontLeftPivot.add(fw.wg);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(0, wheelR, wheelbaseHalf);

  const rearPivot = new THREE.Group();
  rearPivot.position.set(0, wheelR, -wheelbaseHalf);
  const rw = makeBikeWheel();
  rearPivot.add(rw.wg);

  chassisGroup.add(frontLeftPivot, rearPivot);

  let hlMesh: THREE.Mesh;
  let tlMesh: THREE.Mesh;
  let exhaustGroup: THREE.Group | undefined;

  if (isMoto) {
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.52), darkTrimMat);
    engine.position.set(0, 0.44, 0.02);
    engine.castShadow = castShadow;
    chassisGroup.add(engine);

    const pegGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.52, 6);
    pegGeo.rotateZ(Math.PI / 2);
    const pegs = new THREE.Mesh(pegGeo, rimMat);
    pegs.position.set(0, 0.34, -0.08);
    chassisGroup.add(pegs);

    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.66), paintMat);
    tank.position.set(0, 0.74, 0.18);
    tank.rotation.x = 0.12;
    tank.castShadow = castShadow;
    chassisGroup.add(tank);

    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.44), paintMat);
    cowl.position.set(0, 0.78, 0.54);
    cowl.rotation.x = -0.35;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.06), glassMat);
    screen.position.set(0, 0.98, 0.54);
    screen.rotation.x = -0.55;
    chassisGroup.add(cowl, screen);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.58), darkTrimMat);
    seat.position.set(0, 0.74, -0.32);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.38), paintMat);
    tail.position.set(0, 0.76, -0.66);
    tail.rotation.x = -0.18;
    chassisGroup.add(seat, tail);

    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.58, 0.08), rimMat);
    fork.position.set(0, 0.56, 0.58);
    fork.rotation.x = -0.32;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.68, 8), darkTrimMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.9, 0.46);
    chassisGroup.add(fork, bar);

    exhaustGroup = new THREE.Group();
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.78, 8), chromeMat);
    exhaust.rotation.x = Math.PI / 2 - 0.14;
    exhaust.position.set(0.22, 0.36, -0.45);
    exhaustGroup.add(exhaust);
    chassisGroup.add(exhaustGroup);

    hlMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.08), headlightMat);
    hlMesh.position.set(0, 0.78, 0.75);
    tlMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.08), taillightMat);
    tlMesh.position.set(0, 0.78, -0.84);
    chassisGroup.add(hlMesh, tlMesh);
  } else {
    const tubeGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 8);
    const topTube = new THREE.Mesh(tubeGeo, paintMat);
    topTube.scale.set(1, 0.62, 1);
    topTube.rotation.x = Math.PI / 2;
    topTube.position.set(0, 0.78, 0.05);

    const downTube = new THREE.Mesh(tubeGeo, paintMat);
    downTube.scale.set(1, 0.74, 1);
    downTube.rotation.x = 0.85;
    downTube.position.set(0, 0.56, 0.14);

    const seatTube = new THREE.Mesh(tubeGeo, paintMat);
    seatTube.scale.set(1, 0.56, 1);
    seatTube.rotation.x = -0.22;
    seatTube.position.set(0, 0.62, -0.18);

    const rearStay = new THREE.Mesh(tubeGeo, paintMat);
    rearStay.scale.set(1, 0.52, 1);
    rearStay.rotation.x = 0.9;
    rearStay.position.set(0, 0.54, -0.38);

    const fork = new THREE.Mesh(tubeGeo, paintMat);
    fork.scale.set(1, 0.58, 1);
    fork.rotation.x = -0.28;
    fork.position.set(0, 0.58, 0.48);

    const stem = new THREE.Mesh(tubeGeo, rimMat);
    stem.scale.set(0.8, 0.24, 0.8);
    stem.position.set(0, 0.92, 0.4);

    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 8), darkTrimMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 1.0, 0.39);

    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.26), darkTrimMat);
    saddle.position.set(0, 0.91, -0.24);

    const crank = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 8), rimMat);
    crank.rotation.z = Math.PI / 2;
    crank.position.set(0, 0.34, -0.08);

    hlMesh = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.06), headlightMat);
    hlMesh.position.set(0, 0.94, 0.45);
    tlMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.05), taillightMat);
    tlMesh.position.set(0, 0.72, -0.52);

    chassisGroup.add(
      topTube,
      downTube,
      seatTube,
      rearStay,
      fork,
      stem,
      bar,
      saddle,
      crank,
      hlMesh,
      tlMesh
    );
  }

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadow = new THREE.Mesh(sharedGeos.shadowPlane, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  shadow.scale.set(spec.width * 1.45, spec.length * 1.15, 1);
  group.add(shadow);

  return {
    group,
    chassisGroup,
    frontLeftPivot,
    frontRightPivot,
    wheelMeshes: [fw.wg, rw.wg],
    headlightMat,
    taillightMat,
    shadow,
    paintMat,
    glassMat,
    exhaustGroup,
    hlLeftMesh: hlMesh,
    tlLeftMesh: tlMesh,
    wheelPivots: [frontLeftPivot, rearPivot],
    wheelTires: [fw.tire, rw.tire],
    wheelBaseY: wheelR,
  };
}
