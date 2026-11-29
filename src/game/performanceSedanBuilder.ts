import * as THREE from 'three';
import { VEHICLE_SPECS } from './constants';
import { CityTextures } from './textures';
import { PaintFinish } from './vehicleDamage';
import type { VehicleRig, VehicleRigOptions } from './models';
import {
  createAutoGlassMaterial,
  createPaintMaterial,
  getCachedGeo,
  getCarbonMaterial,
  makeDetailedWheel,
  vehicleSharedMats,
} from './vehicleParts';

// ============================================================================
// AAA WHITE WIDEBODY PERFORMANCE SEDAN BUILDER ("Solara Crown GT")
// ============================================================================

function buildCrownEmblem(scale = 1): THREE.Group {
  const crown = new THREE.Group();
  const baseGeo = getCachedGeo('crown_base', () => new THREE.BoxGeometry(0.08, 0.016, 0.014));
  const prongGeo = getCachedGeo('crown_prong', () => new THREE.BoxGeometry(0.016, 0.038, 0.014));
  const base = new THREE.Mesh(baseGeo, vehicleSharedMats.chrome);
  const pL = new THREE.Mesh(prongGeo, vehicleSharedMats.chrome);
  pL.position.set(-0.028, 0.022, 0);
  pL.rotation.z = 0.2;
  const pC = new THREE.Mesh(prongGeo, vehicleSharedMats.chrome);
  pC.position.set(0, 0.026, 0);
  pC.scale.y = 1.15;
  const pR = new THREE.Mesh(prongGeo, vehicleSharedMats.chrome);
  pR.position.set(0.028, 0.022, 0);
  pR.rotation.z = -0.2;
  crown.add(base, pL, pC, pR);
  crown.scale.setScalar(scale);
  return crown;
}

export function buildPerformanceSedanRig(
  colorHex: number,
  shadowTex: THREE.Texture,
  castShadow: boolean,
  options: VehicleRigOptions = {}
): VehicleRig {
  const spec = VEHICLE_SPECS.performance_sedan;
  const finish: PaintFinish = options.paintFinish ?? 'gloss';
  const textures = options.textures;

  const w = spec.width; // 2.14
  const len = spec.length; // 4.54
  const wheelR = 0.335;
  const tireW = 0.275;
  const wheelX = 0.945;
  const wheelZFront = 1.44;
  const wheelZRear = -1.4;

  const group = new THREE.Group();
  const chassisGroup = new THREE.Group();
  const detailGroup = new THREE.Group();
  chassisGroup.add(detailGroup);
  group.add(chassisGroup);

  const paintMat = createPaintMaterial(colorHex, finish);
  // Dark smoked window tint matching widebody reference while showing red cockpit details
  const glassMat = createAutoGlassMaterial(0x090d16, 0.44);
  const carbonMat = getCarbonMaterial(textures);

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xf8fafc,
    emissiveIntensity: 0.48,
    roughness: 0.08,
    metalness: 0.15,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.48,
    roughness: 0.16,
  });

  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xffffff,
    emissiveIntensity: 0.14,
    roughness: 0.16,
  });

  const indicatorLeftMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.2,
    roughness: 0.2,
  });

  const indicatorRightMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.2,
    roughness: 0.2,
  });

  // Crimson red ambient cabin lighting matching reference cockpit
  const interiorGlowMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 0.65,
    roughness: 0.2,
  });

  // --------------------------------------------------------------------------
  // 1. Lowered Underbody Floor Tub, Center Tunnel & Inner Wheel-Well Liners
  // --------------------------------------------------------------------------
  const floorPan = new THREE.Mesh(
    getCachedGeo('psed_floor_pan', () => new THREE.BoxGeometry(1.84, 0.08, 4.1)),
    vehicleSharedMats.darkTrim
  );
  floorPan.position.set(0, 0.17, 0);
  chassisGroup.add(floorPan);

  const centerTunnel = new THREE.Mesh(
    getCachedGeo('psed_tunnel', () => new THREE.BoxGeometry(0.28, 0.24, 1.85)),
    vehicleSharedMats.interiorDark
  );
  centerTunnel.position.set(0, 0.3, -0.05);
  chassisGroup.add(centerTunnel);

  const frontFirewall = new THREE.Mesh(
    getCachedGeo('psed_firewall', () => new THREE.BoxGeometry(1.56, 0.56, 0.1)),
    vehicleSharedMats.interiorDark
  );
  frontFirewall.position.set(0, 0.5, 0.72);
  const rearBulkhead = new THREE.Mesh(
    getCachedGeo('psed_rear_bulk', () => new THREE.BoxGeometry(1.56, 0.56, 0.1)),
    vehicleSharedMats.interiorDark
  );
  rearBulkhead.position.set(0, 0.54, -0.94);
  chassisGroup.add(frontFirewall, rearBulkhead);

  // Dark inner wheel-well liners
  const linerGeo = getCachedGeo('psed_wheel_liner', () => {
    const g = new THREE.CylinderGeometry(0.4, 0.4, 0.36, 14, 1, true, 0, Math.PI);
    g.rotateZ(Math.PI / 2);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  for (const [lx, lz] of [
    [-0.89, wheelZFront],
    [0.89, wheelZFront],
    [-0.89, wheelZRear],
    [0.89, wheelZRear],
  ]) {
    const liner = new THREE.Mesh(linerGeo, vehicleSharedMats.grille);
    liner.position.set(lx, wheelR, lz);
    chassisGroup.add(liner);
  }

  // Carbon/Gloss-Black Sport Side Skirts + Rear Aero Blades
  const skirtGeo = getCachedGeo('psed_side_skirt', () =>
    new THREE.BoxGeometry(0.16, 0.075, 2.02)
  );
  const skirtBladeGeo = getCachedGeo('psed_skirt_blade', () =>
    new THREE.BoxGeometry(0.05, 0.16, 0.24)
  );
  for (const side of [-1, 1] as const) {
    const skirt = new THREE.Mesh(skirtGeo, carbonMat);
    skirt.position.set(side * 1.0, 0.18, 0.02);
    const blade = new THREE.Mesh(skirtBladeGeo, carbonMat);
    blade.position.set(side * 1.065, 0.24, -0.84);
    blade.rotation.x = -0.18;
    chassisGroup.add(skirt, blade);
  }

  // --------------------------------------------------------------------------
  // 2. Sculpted Widebody Front Fenders, Rear Haunches & Fender Vents
  // --------------------------------------------------------------------------
  const frontFenderGeo = getCachedGeo('psed_front_fender', () => {
    const s = new THREE.Shape();
    s.moveTo(0.68, 0.2);
    s.lineTo(1.045, 0.2);
    s.absarc(wheelZFront, wheelR, 0.395, Math.PI, 0, true);
    s.lineTo(2.14, 0.21);
    s.lineTo(2.21, 0.45);
    s.quadraticCurveTo(2.14, 0.65, 1.92, 0.72);
    s.quadraticCurveTo(1.44, 0.85, 0.68, 0.85);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.26,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.022,
      bevelSegments: 2,
      curveSegments: 14,
    });
    g.translate(0, 0, -0.13);
    g.rotateY(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  });

  const rearHaunchGeo = getCachedGeo('psed_rear_haunch', () => {
    const s = new THREE.Shape();
    s.moveTo(-2.18, 0.28);
    s.lineTo(-1.805, 0.21);
    s.absarc(wheelZRear, wheelR, 0.405, Math.PI, 0, true);
    s.lineTo(-0.74, 0.2);
    s.lineTo(-0.74, 0.86);
    s.quadraticCurveTo(-1.34, 0.92, -1.78, 0.9);
    s.lineTo(-2.18, 0.87);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.024,
      bevelSegments: 2,
      curveSegments: 14,
    });
    g.translate(0, 0, -0.14);
    g.rotateY(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  });

  // Extended widebody arch flare trim (steps outward around all 4 wheels)
  const flareGeo = getCachedGeo('psed_arch_flare', () => {
    const g = new THREE.TorusGeometry(0.415, 0.042, 6, 16, Math.PI);
    g.rotateY(Math.PI / 2);
    return g;
  });
  const fenderVentGeo = getCachedGeo('psed_fender_vent', () =>
    new THREE.BoxGeometry(0.035, 0.25, 0.085)
  );

  for (const side of [-1, 1] as const) {
    const fender = new THREE.Mesh(frontFenderGeo, paintMat);
    fender.position.set(side * 0.93, 0, 0);
    fender.castShadow = castShadow;
    fender.receiveShadow = true;

    const haunch = new THREE.Mesh(rearHaunchGeo, paintMat);
    haunch.position.set(side * 0.93, 0, 0);
    haunch.castShadow = castShadow;
    haunch.receiveShadow = true;

    const flareF = new THREE.Mesh(flareGeo, paintMat);
    flareF.position.set(side * 1.05, wheelR, wheelZFront);
    const flareR = new THREE.Mesh(flareGeo, paintMat);
    flareR.position.set(side * 1.06, wheelR, wheelZRear);

    // Signature vertical black aero fender vent behind front wheel
    const vent = new THREE.Mesh(fenderVentGeo, vehicleSharedMats.grille);
    vent.position.set(side * 1.055, 0.49, 0.9);
    vent.rotation.x = 0.14;

    chassisGroup.add(fender, haunch, flareF, flareR, vent);
  }

  // Lower door sill rails (remain intact if doors detach)
  const sillGeo = getCachedGeo('psed_door_sill', () =>
    new THREE.BoxGeometry(0.18, 0.14, 1.52)
  );
  for (const side of [-1, 1] as const) {
    const sill = new THREE.Mesh(sillGeo, paintMat);
    sill.position.set(side * 0.94, 0.27, -0.04);
    chassisGroup.add(sill);
  }

  // --------------------------------------------------------------------------
  // 3. Under-Hood Twin-Turbo Engine Bay & Front Intercooler Core
  // --------------------------------------------------------------------------
  const engineBlock = new THREE.Mesh(
    getCachedGeo('psed_engine_bay', () => new THREE.BoxGeometry(0.96, 0.36, 0.72)),
    vehicleSharedMats.grille
  );
  engineBlock.position.set(0, 0.46, 1.48);

  const valveCover = new THREE.Mesh(
    getCachedGeo('psed_valve_cover', () => new THREE.BoxGeometry(0.42, 0.09, 0.58)),
    carbonMat
  );
  valveCover.position.set(0, 0.68, 1.45);

  const strutBrace = new THREE.Mesh(
    getCachedGeo('psed_strut_brace', () => new THREE.BoxGeometry(1.24, 0.036, 0.045)),
    vehicleSharedMats.redCaliper
  );
  strutBrace.position.set(0, 0.72, 1.44);

  const intercoolerCore = new THREE.Mesh(
    getCachedGeo('psed_intercooler', () => new THREE.BoxGeometry(0.92, 0.22, 0.09)),
    vehicleSharedMats.intercooler
  );
  intercoolerCore.position.set(0, 0.3, 2.13);

  chassisGroup.add(engineBlock, valveCover, strutBrace, intercoolerCore);

  // --------------------------------------------------------------------------
  // 4. Sculpted 4-Door Body Panels, Dual Door Handles & Red Ambient Door Cards
  // --------------------------------------------------------------------------
  const buildSideDoors = (side: -1 | 1): THREE.Group => {
    const doorGroup = new THREE.Group();
    doorGroup.position.set(side * 0.96, 0.55, -0.05);

    // Combined 4-door outer flank
    const skin = new THREE.Mesh(
      getCachedGeo('psed_door_skin', () => new THREE.BoxGeometry(0.11, 0.58, 1.48)),
      paintMat
    );
    skin.castShadow = castShadow;
    skin.receiveShadow = true;

    // Subtle body-side lower sculpted crease & vertical shutline between Front/Rear doors
    const doorSeam = new THREE.Mesh(
      getCachedGeo('psed_door_seam', () => new THREE.BoxGeometry(0.015, 0.56, 0.018)),
      vehicleSharedMats.darkTrim
    );
    doorSeam.position.set(side * 0.052, 0, -0.05);

    const lowerCrease = new THREE.Mesh(
      getCachedGeo('psed_door_crease', () => new THREE.BoxGeometry(0.03, 0.05, 1.44)),
      paintMat
    );
    lowerCrease.position.set(side * 0.05, -0.18, 0);

    // Front & Rear Door Handles
    const handleGeo = getCachedGeo('psed_door_handle', () =>
      new THREE.BoxGeometry(0.03, 0.034, 0.16)
    );
    const frontHandle = new THREE.Mesh(handleGeo, paintMat);
    frontHandle.position.set(side * 0.062, 0.16, 0.08);
    const rearHandle = new THREE.Mesh(handleGeo, paintMat);
    rearHandle.position.set(side * 0.062, 0.16, -0.54);

    // Interior dark leather door panel, padded armrest & crimson ambient LED accent
    const doorCard = new THREE.Mesh(
      getCachedGeo('psed_door_card', () => new THREE.BoxGeometry(0.04, 0.48, 1.38)),
      vehicleSharedMats.interiorDark
    );
    doorCard.position.set(-side * 0.055, 0, 0);

    const armrest = new THREE.Mesh(
      getCachedGeo('psed_armrest', () => new THREE.BoxGeometry(0.07, 0.06, 0.72)),
      vehicleSharedMats.seatBolster
    );
    armrest.position.set(-side * 0.08, -0.03, 0.05);

    const doorLed = new THREE.Mesh(
      getCachedGeo('psed_door_led', () => new THREE.BoxGeometry(0.014, 0.014, 1.18)),
      interiorGlowMat
    );
    doorLed.position.set(-side * 0.072, 0.14, 0);

    doorGroup.add(
      skin,
      doorSeam,
      lowerCrease,
      frontHandle,
      rearHandle,
      doorCard,
      armrest,
      doorLed
    );
    return doorGroup;
  };

  const leftDoorGroup = buildSideDoors(-1);
  const rightDoorGroup = buildSideDoors(1);
  chassisGroup.add(leftDoorGroup, rightDoorGroup);

  // --------------------------------------------------------------------------
  // 5. Gloss-Black Aerodynamic Side Mirrors
  // --------------------------------------------------------------------------
  const buildMirror = (side: -1 | 1): THREE.Group => {
    const mg = new THREE.Group();
    mg.position.set(side * 0.99, 0.89, 0.56);

    const arm = new THREE.Mesh(
      getCachedGeo('psed_mirror_arm', () => new THREE.BoxGeometry(0.12, 0.034, 0.05)),
      vehicleSharedMats.darkTrim
    );
    arm.position.set(side * 0.05, 0.01, 0);

    const housing = new THREE.Mesh(
      getCachedGeo('psed_mirror_cap', () => new THREE.BoxGeometry(0.15, 0.082, 0.1)),
      carbonMat
    );
    housing.position.set(side * 0.115, 0.03, -0.02);
    housing.rotation.y = side * -0.16;

    const glass = new THREE.Mesh(
      getCachedGeo('psed_mirror_glass', () => new THREE.BoxGeometry(0.12, 0.06, 0.015)),
      vehicleSharedMats.chrome
    );
    glass.position.set(side * 0.115, 0.03, -0.068);
    glass.rotation.y = side * -0.16;

    mg.add(arm, housing, glass);
    return mg;
  };
  const leftMirror = buildMirror(-1);
  const rightMirror = buildMirror(1);
  chassisGroup.add(leftMirror, rightMirror);

  // --------------------------------------------------------------------------
  // 6. Sculpted Vented Hood & Trunk Decklid with "SOLARA BAY" Plate
  // --------------------------------------------------------------------------
  const bonnetGroup = new THREE.Group();
  bonnetGroup.position.set(0, 0.84, 0.74);

  const hoodGeo = getCachedGeo('psed_hood_sculpt', () => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.02);
    s.lineTo(1.42, -0.18);
    s.lineTo(1.44, -0.13);
    s.quadraticCurveTo(0.84, -0.01, 0, 0.035);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 1.54,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.018,
      bevelSegments: 2,
      curveSegments: 10,
    });
    g.translate(0, 0, -0.77);
    g.rotateY(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  });
  const bonnetMesh = new THREE.Mesh(hoodGeo, paintMat);
  bonnetMesh.castShadow = castShadow;
  bonnetGroup.add(bonnetMesh);

  // Raised center power bulge & twin recessed black hood extractor vents
  const bulge = new THREE.Mesh(
    getCachedGeo('psed_hood_bulge', () => new THREE.BoxGeometry(0.48, 0.028, 1.05)),
    paintMat
  );
  bulge.position.set(0, -0.028, 0.64);
  bulge.rotation.x = 0.12;
  bonnetGroup.add(bulge);

  const hoodVentGeo = getCachedGeo('psed_hood_vent', () =>
    new THREE.BoxGeometry(0.28, 0.024, 0.3)
  );
  for (const sx of [-0.36, 0.36]) {
    const vent = new THREE.Mesh(hoodVentGeo, vehicleSharedMats.grille);
    vent.position.set(sx, -0.025, 0.68);
    vent.rotation.x = 0.13;
    bonnetGroup.add(vent);
  }
  chassisGroup.add(bonnetGroup);

  // Rear Trunk Lid (`bootGroup`) + Crown Emblem + SOLARA BAY License Plate
  const bootGroup = new THREE.Group();
  bootGroup.position.set(0, 0.89, -1.52);

  const trunkMesh = new THREE.Mesh(
    getCachedGeo('psed_trunk_lid', () => new THREE.BoxGeometry(1.52, 0.065, 0.68)),
    paintMat
  );
  trunkMesh.position.set(0, 0, -0.34);
  trunkMesh.castShadow = castShadow;

  const rearFasciaUpper = new THREE.Mesh(
    getCachedGeo('psed_trunk_rear_drop', () => new THREE.BoxGeometry(1.56, 0.28, 0.08)),
    paintMat
  );
  rearFasciaUpper.position.set(0, -0.14, -0.66);

  const rearCrown = buildCrownEmblem(0.92);
  rearCrown.position.set(0, -0.05, -0.705);
  rearCrown.rotation.y = Math.PI;

  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures?.licensePlateSolara ?? null,
    roughness: 0.35,
    metalness: 0.1,
  });
  const plateMesh = new THREE.Mesh(
    getCachedGeo('psed_plate', () => new THREE.PlaneGeometry(0.32, 0.15)),
    plateMat
  );
  plateMesh.position.set(0, -0.18, -0.706);
  plateMesh.rotation.y = Math.PI;

  bootGroup.add(trunkMesh, rearFasciaUpper, rearCrown, plateMesh);
  chassisGroup.add(bootGroup);

  // --------------------------------------------------------------------------
  // 7. Aggressive Front Bumper, Crown Grille, Carbon Diffuser & Quad Exhausts
  // --------------------------------------------------------------------------
  const frontBumperGroup = new THREE.Group();
  frontBumperGroup.position.set(0, 0.38, 2.16);

  // Upper slim hexagonal grille + Crown emblem
  const upperGrille = new THREE.Mesh(
    getCachedGeo('psed_upper_grille', () => new THREE.BoxGeometry(0.96, 0.11, 0.06)),
    vehicleSharedMats.grille
  );
  upperGrille.position.set(0, 0.2, 0.02);

  const frontCrown = buildCrownEmblem(1.0);
  frontCrown.position.set(0, 0.2, 0.056);

  // Sculpted white bumper bridge & side bumper cheeks
  const bumperBridge = new THREE.Mesh(
    getCachedGeo('psed_fb_bridge', () => new THREE.BoxGeometry(1.98, 0.1, 0.14)),
    paintMat
  );
  bumperBridge.position.set(0, 0.12, 0.0);

  const bumperCheekGeo = getCachedGeo('psed_fb_cheek', () =>
    new THREE.BoxGeometry(0.36, 0.28, 0.16)
  );
  for (const sx of [-1, 1] as const) {
    const cheek = new THREE.Mesh(bumperCheekGeo, paintMat);
    cheek.position.set(sx * 0.84, -0.04, -0.02);
    frontBumperGroup.add(cheek);
  }

  // Huge lower center trapezoid air intake + twin tall side brake ducts
  const centerIntake = new THREE.Mesh(
    getCachedGeo('psed_fb_center_intake', () => new THREE.BoxGeometry(0.94, 0.23, 0.07)),
    vehicleSharedMats.grille
  );
  centerIntake.position.set(0, -0.06, 0.02);

  const sideIntakeGeo = getCachedGeo('psed_fb_side_intake', () =>
    new THREE.BoxGeometry(0.34, 0.21, 0.07)
  );
  const strakeGeo = getCachedGeo('psed_fb_strake', () =>
    new THREE.BoxGeometry(0.032, 0.22, 0.09)
  );
  const canardGeo = getCachedGeo('psed_fb_canard', () =>
    new THREE.BoxGeometry(0.04, 0.12, 0.24)
  );
  for (const sx of [-1, 1] as const) {
    const sIntake = new THREE.Mesh(sideIntakeGeo, vehicleSharedMats.grille);
    sIntake.position.set(sx * 0.72, -0.06, 0.015);
    const strake = new THREE.Mesh(strakeGeo, carbonMat);
    strake.position.set(sx * 0.51, -0.06, 0.035);
    const canard = new THREE.Mesh(canardGeo, carbonMat);
    canard.position.set(sx * 1.05, -0.14, 0.04);
    frontBumperGroup.add(sIntake, strake, canard);
  }

  // Extended carbon-fiber front chin splitter
  const frontSplitter = new THREE.Mesh(
    getCachedGeo('psed_front_splitter', () => new THREE.BoxGeometry(2.12, 0.045, 0.3)),
    carbonMat
  );
  frontSplitter.position.set(0, -0.21, 0.06);

  frontBumperGroup.add(upperGrille, frontCrown, bumperBridge, centerIntake, frontSplitter);
  chassisGroup.add(frontBumperGroup);

  // Rear Bumper + Carbon-Fiber Diffuser
  const rearBumperGroup = new THREE.Group();
  rearBumperGroup.position.set(0, 0.39, -2.18);

  const rbCheekGeo = getCachedGeo('psed_rb_cheek', () =>
    new THREE.BoxGeometry(0.36, 0.32, 0.16)
  );
  const rbVentGeo = getCachedGeo('psed_rb_side_vent', () =>
    new THREE.BoxGeometry(0.05, 0.18, 0.07)
  );
  for (const sx of [-1, 1] as const) {
    const rbCheek = new THREE.Mesh(rbCheekGeo, paintMat);
    rbCheek.position.set(sx * 0.84, 0.08, 0.02);
    const rbVent = new THREE.Mesh(rbVentGeo, vehicleSharedMats.grille);
    rbVent.position.set(sx * 0.99, 0.08, -0.02);
    rearBumperGroup.add(rbCheek, rbVent);
  }

  const diffuserBase = new THREE.Mesh(
    getCachedGeo('psed_diffuser_base', () => new THREE.BoxGeometry(1.76, 0.19, 0.24)),
    carbonMat
  );
  diffuserBase.position.set(0, -0.1, 0.02);

  const diffFinGeo = getCachedGeo('psed_diffuser_fin', () =>
    new THREE.BoxGeometry(0.028, 0.18, 0.27)
  );
  for (const fx of [-0.32, -0.14, 0.14, 0.32]) {
    const fin = new THREE.Mesh(diffFinGeo, carbonMat);
    fin.position.set(fx, -0.12, 0.0);
    rearBumperGroup.add(fin);
  }

  rearBumperGroup.add(diffuserBase);
  chassisGroup.add(rearBumperGroup);

  // Four Realistic Hollow-Bore Metallic Exhaust Outlets
  const exhaustGroup = new THREE.Group();
  exhaustGroup.position.set(0, 0.26, -2.23);
  const tipOuterGeo = getCachedGeo('psed_exh_outer', () => {
    const g = new THREE.CylinderGeometry(0.054, 0.054, 0.18, 12);
    g.rotateX(Math.PI / 2);
    return g;
  });
  const tipInnerGeo = getCachedGeo('psed_exh_inner', () => {
    const g = new THREE.CylinderGeometry(0.042, 0.042, 0.19, 10);
    g.rotateX(Math.PI / 2);
    return g;
  });
  for (const ex of [-0.66, -0.5, 0.5, 0.66]) {
    const outer = new THREE.Mesh(tipOuterGeo, vehicleSharedMats.chrome);
    outer.position.set(ex, 0, 0);
    const inner = new THREE.Mesh(tipInnerGeo, vehicleSharedMats.grille);
    inner.position.set(ex, 0, -0.006);
    exhaustGroup.add(outer, inner);
  }
  chassisGroup.add(exhaustGroup);

  // --------------------------------------------------------------------------
  // 8. Gloss-Black Sedan Roof, Pillars, Dark Tinted Windows & Racing Rear Wing
  // --------------------------------------------------------------------------
  const roofGroup = new THREE.Group();
  roofGroup.position.set(0, 1.33, -0.24);

  // Gloss-black / carbon central roof panel flanked by white structural side rails
  const roofCarbonPanel = new THREE.Mesh(
    getCachedGeo('psed_roof_carbon', () => new THREE.BoxGeometry(1.16, 0.052, 1.24)),
    carbonMat
  );
  roofCarbonPanel.castShadow = castShadow;

  const roofRailGeo = getCachedGeo('psed_roof_rail', () =>
    new THREE.BoxGeometry(0.11, 0.054, 1.26)
  );
  for (const sx of [-1, 1] as const) {
    const rail = new THREE.Mesh(roofRailGeo, paintMat);
    rail.position.set(sx * 0.63, 0, 0);
    roofGroup.add(rail);
  }

  const sharkFin = new THREE.Mesh(
    getCachedGeo('psed_shark_fin', () => new THREE.BoxGeometry(0.032, 0.065, 0.14)),
    vehicleSharedMats.darkTrim
  );
  sharkFin.position.set(0, 0.052, -0.44);
  sharkFin.rotation.x = 0.24;

  roofGroup.add(roofCarbonPanel, sharkFin);
  chassisGroup.add(roofGroup);

  // A, B, and C Pillars (4-door sedan greenhouse framing)
  const aPillarGeo = getCachedGeo('psed_a_pillar', () =>
    new THREE.BoxGeometry(0.072, 0.68, 0.075)
  );
  const bPillarGeo = getCachedGeo('psed_b_pillar', () =>
    new THREE.BoxGeometry(0.055, 0.5, 0.09)
  );
  const cPillarGeo = getCachedGeo('psed_c_pillar', () =>
    new THREE.BoxGeometry(0.12, 0.86, 0.11)
  );

  for (const side of [-1, 1] as const) {
    const pA = new THREE.Mesh(aPillarGeo, paintMat);
    pA.position.set(side * 0.68, 1.09, 0.54);
    pA.rotation.x = -0.78;
    pA.rotation.z = side * 0.14;

    const pB = new THREE.Mesh(bPillarGeo, vehicleSharedMats.darkTrim);
    pB.position.set(side * 0.77, 1.09, -0.1);
    pB.rotation.z = side * 0.16;

    const pC = new THREE.Mesh(cPillarGeo, paintMat);
    pC.position.set(side * 0.69, 1.11, -1.17);
    pC.rotation.x = 1.04;
    pC.rotation.z = side * -0.14;
    pC.castShadow = castShadow;

    chassisGroup.add(pA, pB, pC);
  }

  // Tall Carbon Racing Rear Wing with Realistic Billet Brackets (`spoilerGroup`)
  const spoilerGroup = new THREE.Group();
  spoilerGroup.position.set(0, 0.92, -2.02);

  const wingBladeGeo = getCachedGeo('psed_gt_wing', () => {
    const s = new THREE.Shape();
    s.moveTo(0.15, 0.016);
    s.quadraticCurveTo(0.02, 0.052, -0.15, -0.014);
    s.quadraticCurveTo(0.0, -0.012, 0.15, 0.016);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 1.98,
      bevelEnabled: false,
      curveSegments: 8,
    });
    g.translate(0, 0, -0.99);
    g.rotateY(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  });
  const wingBlade = new THREE.Mesh(wingBladeGeo, carbonMat);
  wingBlade.position.set(0, 0.34, -0.06);
  wingBlade.castShadow = castShadow;

  const endplateGeo = getCachedGeo('psed_wing_endplate', () =>
    new THREE.BoxGeometry(0.028, 0.16, 0.36)
  );
  const bracketGeo = getCachedGeo('psed_wing_bracket', () =>
    new THREE.BoxGeometry(0.036, 0.38, 0.095)
  );
  const footGeo = getCachedGeo('psed_wing_foot', () =>
    new THREE.BoxGeometry(0.075, 0.025, 0.16)
  );
  for (const side of [-1, 1] as const) {
    const ep = new THREE.Mesh(endplateGeo, carbonMat);
    ep.position.set(side * 1.0, 0.34, -0.06);
    const bracket = new THREE.Mesh(bracketGeo, vehicleSharedMats.darkTrim);
    bracket.position.set(side * 0.48, 0.18, 0.0);
    bracket.rotation.x = -0.22;
    const foot = new THREE.Mesh(footGeo, vehicleSharedMats.darkTrim);
    foot.position.set(side * 0.48, 0.01, 0.04);
    spoilerGroup.add(ep, bracket, foot);
  }
  spoilerGroup.add(wingBlade);
  chassisGroup.add(spoilerGroup);

  // Dark Tinted Windows (`windshieldMesh`, `rearGlassMesh`, `leftGlassMesh`, `rightGlassMesh`)
  const windshieldMesh = new THREE.Mesh(
    getCachedGeo('psed_windshield', () => new THREE.BoxGeometry(1.32, 0.72, 0.025)),
    glassMat
  );
  windshieldMesh.position.set(0, 1.09, 0.56);
  windshieldMesh.rotation.x = -0.82;

  const rearGlassMesh = new THREE.Mesh(
    getCachedGeo('psed_rear_glass', () => new THREE.BoxGeometry(1.26, 0.84, 0.025)),
    glassMat
  );
  rearGlassMesh.position.set(0, 1.11, -1.17);
  rearGlassMesh.rotation.x = 1.04;

  // Shaped 4-door sedan side windows
  const sideWinGeo = getCachedGeo('psed_side_window', () => {
    const s = new THREE.Shape();
    s.moveTo(-0.84, 0);
    s.lineTo(0.66, 0);
    s.lineTo(0.28, 0.46);
    s.lineTo(-0.56, 0.46);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false });
    g.translate(0, 0, -0.01);
    g.rotateY(-Math.PI / 2);
    return g;
  });
  const leftGlassMesh = new THREE.Mesh(sideWinGeo, glassMat);
  leftGlassMesh.position.set(-0.77, 0.85, -0.06);
  leftGlassMesh.rotation.z = -0.15;
  const rightGlassMesh = new THREE.Mesh(sideWinGeo, glassMat);
  rightGlassMesh.position.set(0.77, 0.85, -0.06);
  rightGlassMesh.rotation.z = 0.15;

  chassisGroup.add(windshieldMesh, rearGlassMesh, leftGlassMesh, rightGlassMesh);

  // Dual windshield wipers in detailGroup
  const wiperGeo = getCachedGeo('psed_wiper', () => new THREE.BoxGeometry(0.48, 0.016, 0.022));
  for (const wx of [-0.28, 0.24]) {
    const wiper = new THREE.Mesh(wiperGeo, vehicleSharedMats.darkTrim);
    wiper.position.set(wx, 0.87, 0.78);
    wiper.rotation.z = 0.08;
    detailGroup.add(wiper);
  }

  // Crack Overlays matching all 4 windows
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
  const wsCrack = makeCrackOverlay(1.26, 0.68);
  wsCrack.m.position.set(0, 1.095, 0.565);
  wsCrack.m.rotation.x = -0.82;

  const rgCrack = makeCrackOverlay(1.2, 0.78);
  rgCrack.m.position.set(0, 1.115, -1.175);
  rgCrack.m.rotation.x = 1.04;

  const lgCrack = makeCrackOverlay(1.26, 0.42);
  lgCrack.m.position.set(-0.79, 1.08, -0.12);
  lgCrack.m.rotation.y = Math.PI / 2;

  const rgSideCrack = makeCrackOverlay(1.26, 0.42);
  rgSideCrack.m.position.set(0.79, 1.08, -0.12);
  rgSideCrack.m.rotation.y = Math.PI / 2;

  chassisGroup.add(wsCrack.m, rgCrack.m, lgCrack.m, rgSideCrack.m);

  // --------------------------------------------------------------------------
  // 9. Modern LED Headlights & L-Hook LED Taillights
  // --------------------------------------------------------------------------
  const buildHeadlightCluster = (
    side: -1 | 1,
    indMat: THREE.MeshStandardMaterial
  ): THREE.Group => {
    const hl = new THREE.Group();
    hl.position.set(side * 0.73, 0.59, 2.13);

    const housing = new THREE.Mesh(
      getCachedGeo('psed_hl_housing', () => new THREE.BoxGeometry(0.4, 0.12, 0.14)),
      vehicleSharedMats.grille
    );
    const drlLower = new THREE.Mesh(
      getCachedGeo('psed_hl_drl_low', () => new THREE.BoxGeometry(0.36, 0.022, 0.05)),
      headlightMat
    );
    drlLower.position.set(0, -0.04, 0.056);

    const drlHook = new THREE.Mesh(
      getCachedGeo('psed_hl_drl_hook', () => new THREE.BoxGeometry(0.028, 0.07, 0.05)),
      headlightMat
    );
    drlHook.position.set(side * 0.17, -0.015, 0.052);

    const projGeo = getCachedGeo('psed_hl_proj', () => {
      const g = new THREE.CylinderGeometry(0.032, 0.032, 0.04, 10);
      g.rotateX(Math.PI / 2);
      return g;
    });
    const p1 = new THREE.Mesh(projGeo, headlightMat);
    p1.position.set(side * -0.07, 0.014, 0.056);
    const p2 = new THREE.Mesh(projGeo, headlightMat);
    p2.position.set(side * 0.05, 0.014, 0.048);

    const ind = new THREE.Mesh(
      getCachedGeo('psed_hl_ind', () => new THREE.BoxGeometry(0.065, 0.045, 0.06)),
      indMat
    );
    ind.position.set(side * 0.18, 0.02, 0.025);

    hl.rotation.y = side * 0.12;
    hl.add(housing, drlLower, drlHook, p1, p2, ind);
    return hl;
  };

  const buildTaillightCluster = (
    side: -1 | 1,
    indMat: THREE.MeshStandardMaterial
  ): THREE.Group => {
    const tl = new THREE.Group();
    tl.position.set(side * 0.72, 0.72, -2.19);

    const housing = new THREE.Mesh(
      getCachedGeo('psed_tl_housing', () => new THREE.BoxGeometry(0.48, 0.13, 0.08)),
      vehicleSharedMats.grille
    );
    // Signature L-hook LED tail bar
    const bladeMain = new THREE.Mesh(
      getCachedGeo('psed_tl_blade', () => new THREE.BoxGeometry(0.44, 0.026, 0.04)),
      taillightMat
    );
    bladeMain.position.set(0, -0.034, -0.028);

    const bladeOuter = new THREE.Mesh(
      getCachedGeo('psed_tl_hook', () => new THREE.BoxGeometry(0.04, 0.085, 0.04)),
      taillightMat
    );
    bladeOuter.position.set(side * 0.2, 0.0, -0.028);

    const revStrip = new THREE.Mesh(
      getCachedGeo('psed_tl_rev', () => new THREE.BoxGeometry(0.18, 0.022, 0.04)),
      reverseLightMat
    );
    revStrip.position.set(side * -0.1, 0.015, -0.03);

    const indStrip = new THREE.Mesh(
      getCachedGeo('psed_tl_ind', () => new THREE.BoxGeometry(0.16, 0.022, 0.04)),
      indMat
    );
    indStrip.position.set(side * 0.09, 0.015, -0.03);

    tl.add(housing, bladeMain, bladeOuter, revStrip, indStrip);
    return tl;
  };

  const hlLeftMesh = buildHeadlightCluster(-1, indicatorLeftMat);
  const hlRightMesh = buildHeadlightCluster(1, indicatorRightMat);
  const tlLeftMesh = buildTaillightCluster(-1, indicatorLeftMat);
  const tlRightMesh = buildTaillightCluster(1, indicatorRightMat);
  chassisGroup.add(hlLeftMesh, hlRightMesh, tlLeftMesh, tlRightMesh);

  // --------------------------------------------------------------------------
  // 10. Detailed 4-Seat Red-Stitched Cockpit, Digital Dash, Infotainment & Pedals
  // --------------------------------------------------------------------------
  const seatPanGeo = getCachedGeo('psed_seat_pan', () =>
    new THREE.BoxGeometry(0.44, 0.09, 0.45)
  );
  const thighBolsterGeo = getCachedGeo('psed_seat_tbol', () =>
    new THREE.BoxGeometry(0.085, 0.125, 0.43)
  );
  const seatBackGeo = getCachedGeo('psed_seat_back', () =>
    new THREE.BoxGeometry(0.42, 0.5, 0.09)
  );
  const sideBolsterGeo = getCachedGeo('psed_seat_sbol', () =>
    new THREE.BoxGeometry(0.075, 0.44, 0.14)
  );
  const headrestGeo = getCachedGeo('psed_seat_headrest', () =>
    new THREE.BoxGeometry(0.24, 0.18, 0.08)
  );
  const seatPipingGeo = getCachedGeo('psed_seat_piping', () =>
    new THREE.BoxGeometry(0.022, 0.44, 0.02)
  );

  for (const sx of [-0.42, 0.42]) {
    const seatGroup = new THREE.Group();
    seatGroup.position.set(sx, 0.28, 0.04);

    const pan = new THREE.Mesh(seatPanGeo, vehicleSharedMats.interiorDark);
    const tBolL = new THREE.Mesh(thighBolsterGeo, vehicleSharedMats.seatBolster);
    tBolL.position.set(-0.2, 0.035, 0);
    const tBolR = new THREE.Mesh(thighBolsterGeo, vehicleSharedMats.seatBolster);
    tBolR.position.set(0.2, 0.035, 0);

    const backPivot = new THREE.Group();
    backPivot.position.set(0, 0.04, -0.18);
    backPivot.rotation.x = -0.2;

    const back = new THREE.Mesh(seatBackGeo, vehicleSharedMats.interiorDark);
    back.position.set(0, 0.25, 0);

    const sBolL = new THREE.Mesh(sideBolsterGeo, vehicleSharedMats.seatBolster);
    sBolL.position.set(-0.2, 0.23, 0.04);
    const sBolR = new THREE.Mesh(sideBolsterGeo, vehicleSharedMats.seatBolster);
    sBolR.position.set(0.2, 0.23, 0.04);

    // Crimson red contrast stitching strips matching reference interior photo
    const pipL = new THREE.Mesh(seatPipingGeo, vehicleSharedMats.redStitch);
    pipL.position.set(-0.14, 0.24, 0.055);
    const pipR = new THREE.Mesh(seatPipingGeo, vehicleSharedMats.redStitch);
    pipR.position.set(0.14, 0.24, 0.055);

    const hr = new THREE.Mesh(headrestGeo, vehicleSharedMats.seatBolster);
    hr.position.set(0, 0.56, 0.01);

    backPivot.add(back, sBolL, sBolR, pipL, pipR, hr);
    seatGroup.add(pan, tBolL, tBolR, backPivot);
    chassisGroup.add(seatGroup);
  }

  // Rear 2-place performance bench seat visible through tinted rear doors
  const rearBenchBase = new THREE.Mesh(
    getCachedGeo('psed_rear_bench_base', () => new THREE.BoxGeometry(1.36, 0.16, 0.42)),
    vehicleSharedMats.interiorDark
  );
  rearBenchBase.position.set(0, 0.34, -0.58);
  const rearBenchBack = new THREE.Mesh(
    getCachedGeo('psed_rear_bench_back', () => new THREE.BoxGeometry(1.34, 0.44, 0.11)),
    vehicleSharedMats.seatBolster
  );
  rearBenchBack.position.set(0, 0.58, -0.78);
  rearBenchBack.rotation.x = -0.18;
  chassisGroup.add(rearBenchBase, rearBenchBack);

  // Detailed Two-Tier Leather Dashboard + Red Ambient Strip
  const dashBase = new THREE.Mesh(
    getCachedGeo('psed_dash_base', () => new THREE.BoxGeometry(1.5, 0.22, 0.36)),
    vehicleSharedMats.interiorDark
  );
  dashBase.position.set(0, 0.72, 0.54);

  const dashTopCowl = new THREE.Mesh(
    getCachedGeo('psed_dash_cowl', () => new THREE.BoxGeometry(1.48, 0.06, 0.4)),
    vehicleSharedMats.alcantara
  );
  dashTopCowl.position.set(0, 0.84, 0.55);

  const binnacleHood = new THREE.Mesh(
    getCachedGeo('psed_binnacle', () => new THREE.BoxGeometry(0.44, 0.095, 0.16)),
    vehicleSharedMats.alcantara
  );
  binnacleHood.position.set(-0.42, 0.88, 0.46);

  const dashLedStrip = new THREE.Mesh(
    getCachedGeo('psed_dash_led', () => new THREE.BoxGeometry(1.36, 0.014, 0.016)),
    interiorGlowMat
  );
  dashLedStrip.position.set(0, 0.78, 0.355);
  detailGroup.add(dashLedStrip);

  // Digital Instrument Cluster
  const clusterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures?.gaugeCluster ?? null,
    emissive: 0xffffff,
    emissiveMap: textures?.gaugeCluster ?? null,
    emissiveIntensity: textures?.gaugeCluster ? 0.95 : 0.65,
    roughness: 0.2,
  });
  const cluster = new THREE.Mesh(
    getCachedGeo('psed_cluster_plane', () => new THREE.PlaneGeometry(0.36, 0.095)),
    clusterMat
  );
  cluster.position.set(-0.42, 0.835, 0.4);
  cluster.rotation.y = Math.PI;
  cluster.rotation.x = 0.14;

  // Wide Floating Center Infotainment Display atop the dash (matches reference!)
  const navScreenBezel = new THREE.Mesh(
    getCachedGeo('psed_nav_bezel', () => new THREE.BoxGeometry(0.34, 0.17, 0.025)),
    vehicleSharedMats.darkTrim
  );
  navScreenBezel.position.set(0.02, 0.87, 0.36);

  const navMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures?.infotainmentScreen ?? null,
    emissive: 0xffffff,
    emissiveMap: textures?.infotainmentScreen ?? null,
    emissiveIntensity: textures?.infotainmentScreen ? 0.82 : 0.45,
    roughness: 0.16,
  });
  const navScreen = new THREE.Mesh(
    getCachedGeo('psed_nav_screen', () => new THREE.PlaneGeometry(0.31, 0.145)),
    navMat
  );
  navScreen.position.set(0.02, 0.87, 0.345);
  navScreen.rotation.y = Math.PI;

  // Center Console, Performance Gear Selector, Red-Stitched Armrest & Drilled Pedals
  const consolePlate = new THREE.Mesh(
    getCachedGeo('psed_console_plate', () => new THREE.BoxGeometry(0.23, 0.03, 0.82)),
    carbonMat
  );
  consolePlate.position.set(0, 0.43, 0.14);

  const shifterStalk = new THREE.Mesh(
    getCachedGeo('psed_shifter_stalk', () => new THREE.CylinderGeometry(0.013, 0.017, 0.14, 8)),
    vehicleSharedMats.brushedAlloy
  );
  shifterStalk.position.set(-0.02, 0.5, 0.22);
  shifterStalk.rotation.x = -0.14;
  const shifterGrip = new THREE.Mesh(
    getCachedGeo('psed_shifter_grip', () => new THREE.BoxGeometry(0.048, 0.036, 0.068)),
    vehicleSharedMats.interiorDark
  );
  shifterGrip.position.set(-0.02, 0.57, 0.21);

  const armrestPad = new THREE.Mesh(
    getCachedGeo('psed_center_armrest', () => new THREE.BoxGeometry(0.22, 0.07, 0.32)),
    vehicleSharedMats.seatBolster
  );
  armrestPad.position.set(0, 0.46, -0.22);
  const armrestStripe = new THREE.Mesh(
    getCachedGeo('psed_armrest_stripe', () => new THREE.BoxGeometry(0.02, 0.075, 0.3)),
    vehicleSharedMats.redStitch
  );
  armrestStripe.position.set(0, 0.462, -0.22);

  const pedalGeo = getCachedGeo('psed_pedal', () => new THREE.BoxGeometry(0.06, 0.095, 0.016));
  for (const [px, py] of [
    [-0.51, 0.35],
    [-0.42, 0.35],
    [-0.33, 0.34],
  ]) {
    const pedal = new THREE.Mesh(pedalGeo, vehicleSharedMats.brushedAlloy);
    pedal.position.set(px, py, 0.62);
    pedal.rotation.x = -0.55;
    detailGroup.add(pedal);
  }
  detailGroup.add(consolePlate, shifterStalk, shifterGrip, armrestPad, armrestStripe);

  // Flat-Bottom Sports Steering Wheel with Red 12-o'clock Stripe & Crown Badge
  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(-0.42, 0.785, 0.29);
  steeringWheelPivot.rotation.x = -0.28;

  const swTopArc = new THREE.Mesh(
    getCachedGeo('psed_sw_rim', () => new THREE.TorusGeometry(0.128, 0.02, 8, 18, Math.PI * 1.55)),
    vehicleSharedMats.interiorDark
  );
  swTopArc.rotation.z = -Math.PI * 0.275;

  const swFlatBot = new THREE.Mesh(
    getCachedGeo('psed_sw_flat', () => new THREE.BoxGeometry(0.18, 0.032, 0.034)),
    carbonMat
  );
  swFlatBot.position.set(0, -0.108, 0);

  const swTopMark = new THREE.Mesh(
    getCachedGeo('psed_sw_mark', () => new THREE.BoxGeometry(0.024, 0.04, 0.042)),
    vehicleSharedMats.redCaliper
  );
  swTopMark.position.set(0, 0.128, 0);

  const swHub = new THREE.Mesh(
    getCachedGeo('psed_sw_hub', () => {
      const g = new THREE.CylinderGeometry(0.046, 0.046, 0.035, 10);
      g.rotateX(Math.PI / 2);
      return g;
    }),
    vehicleSharedMats.interiorDark
  );
  const swSpokeH = new THREE.Mesh(
    getCachedGeo('psed_sw_spoke_h', () => new THREE.BoxGeometry(0.225, 0.028, 0.016)),
    vehicleSharedMats.brushedAlloy
  );
  const swSpokeV = new THREE.Mesh(
    getCachedGeo('psed_sw_spoke_v', () => new THREE.BoxGeometry(0.032, 0.1, 0.016)),
    vehicleSharedMats.brushedAlloy
  );
  swSpokeV.position.set(0, -0.052, 0);

  const swCrown = buildCrownEmblem(0.38);
  swCrown.position.set(0, -0.005, -0.022);
  swCrown.rotation.y = Math.PI;

  const paddleGeo = getCachedGeo('psed_paddle', () =>
    new THREE.BoxGeometry(0.032, 0.095, 0.012)
  );
  const paddleL = new THREE.Mesh(paddleGeo, vehicleSharedMats.brushedAlloy);
  paddleL.position.set(-0.082, 0.015, 0.026);
  const paddleR = new THREE.Mesh(paddleGeo, vehicleSharedMats.brushedAlloy);
  paddleR.position.set(0.082, 0.015, 0.026);

  steeringWheelPivot.add(
    swTopArc,
    swFlatBot,
    swTopMark,
    swHub,
    swSpokeH,
    swSpokeV,
    swCrown,
    paddleL,
    paddleR
  );

  // Rear-View Mirror & First-Person Cockpit Camera Anchor
  const rearViewMirror = new THREE.Mesh(
    getCachedGeo('psed_rvmirror', () => new THREE.BoxGeometry(0.18, 0.046, 0.028)),
    vehicleSharedMats.interiorDark
  );
  rearViewMirror.position.set(0, 1.24, 0.34);

  const firstPersonAnchor = new THREE.Object3D();
  firstPersonAnchor.name = 'firstPersonAnchor';
  firstPersonAnchor.position.set(-0.42, 1.04, -0.02);

  chassisGroup.add(
    dashBase,
    dashTopCowl,
    binnacleHood,
    cluster,
    navScreenBezel,
    navScreen,
    steeringWheelPivot,
    rearViewMirror,
    firstPersonAnchor
  );

  // --------------------------------------------------------------------------
  // 11. Grime / Scratch / Char Damage Overlay Shell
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
    getCachedGeo('psed_grime_shell', () => new THREE.BoxGeometry(w * 0.96, 0.66, len * 0.94)),
    grimeMat
  );
  grimeMesh.position.set(0, 0.58, 0);
  grimeMesh.visible = false;
  chassisGroup.add(grimeMesh);

  // --------------------------------------------------------------------------
  // 12. Four 10-Spoke Satin Bronze Performance Wheels + Red 6-Piston Calipers
  // --------------------------------------------------------------------------
  const wheelY = wheelR;
  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(-wheelX, wheelY, wheelZFront);
  const fl = makeDetailedWheel(wheelR, tireW, 3, castShadow, textures, -1);
  frontLeftPivot.add(fl.wheel, fl.caliperGroup);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(wheelX, wheelY, wheelZFront);
  const fr = makeDetailedWheel(wheelR, tireW, 3, castShadow, textures, 1);
  frontRightPivot.add(fr.wheel, fr.caliperGroup);

  const rearLeftPivot = new THREE.Group();
  rearLeftPivot.position.set(-wheelX, wheelY, wheelZRear);
  const rl = makeDetailedWheel(wheelR, tireW, 3, castShadow, textures, -1);
  rearLeftPivot.add(rl.wheel, rl.caliperGroup);

  const rearRightPivot = new THREE.Group();
  rearRightPivot.position.set(wheelX, wheelY, wheelZRear);
  const rr = makeDetailedWheel(wheelR, tireW, 3, castShadow, textures, 1);
  rearRightPivot.add(rr.wheel, rr.caliperGroup);

  group.add(frontLeftPivot, frontRightPivot, rearLeftPivot, rearRightPivot);

  // --------------------------------------------------------------------------
  // 13. Ground Contact Shadow
  // --------------------------------------------------------------------------
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadow = new THREE.Mesh(
    getCachedGeo('shared_shadow_plane', () => new THREE.PlaneGeometry(1, 1)),
    shadowMat
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  shadow.scale.set(w * 1.38, len * 1.26, 1);
  group.add(shadow);

  return {
    group,
    chassisGroup,
    frontLeftPivot,
    frontRightPivot,
    wheelMeshes: [fl.wheel, fr.wheel, rl.wheel, rr.wheel],
    headlightMat,
    taillightMat,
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
    detailGroup,
    firstPersonAnchor,
    interiorGlowMat,
  };
}
