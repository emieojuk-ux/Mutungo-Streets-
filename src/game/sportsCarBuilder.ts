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
// AAA SPORTS CAR BENCHMARK BUILDER ("Veloce GT")
// ============================================================================

export function buildSportsCarRig(
  colorHex: number,
  shadowTex: THREE.Texture,
  castShadow: boolean,
  options: VehicleRigOptions = {}
): VehicleRig {
  const spec = VEHICLE_SPECS.sports;
  const finish: PaintFinish = options.paintFinish ?? 'gloss';
  const textures = options.textures;

  const w = spec.width; // 2.05
  const len = spec.length; // 4.40
  const wheelR = 0.33;
  const tireW = 0.27;
  const wheelX = 0.9;
  const wheelZFront = 1.38;
  const wheelZRear = -1.34;

  const group = new THREE.Group();
  const chassisGroup = new THREE.Group();
  const detailGroup = new THREE.Group();
  chassisGroup.add(detailGroup);
  group.add(chassisGroup);

  const paintMat = createPaintMaterial(colorHex, finish);
  const glassMat = createAutoGlassMaterial(0x0f172a, 0.35);
  const carbonMat = getCarbonMaterial(textures);

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfef9c3,
    emissiveIntensity: 0.45,
    roughness: 0.1,
    metalness: 0.15,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.45,
    roughness: 0.18,
  });

  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xffffff,
    emissiveIntensity: 0.12,
    roughness: 0.18,
  });

  const indicatorLeftMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.18,
    roughness: 0.2,
  });

  const indicatorRightMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.18,
    roughness: 0.2,
  });

  const interiorGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.55,
    roughness: 0.2,
  });

  // --------------------------------------------------------------------------
  // 1. Underbody Carbon Floor Tub & Inner Wheel-Well Liners
  // --------------------------------------------------------------------------
  const floorPanGeo = getCachedGeo('sports_floor_pan', () =>
    new THREE.BoxGeometry(1.74, 0.08, 3.92)
  );
  const floorPan = new THREE.Mesh(floorPanGeo, vehicleSharedMats.darkTrim);
  floorPan.position.set(0, 0.18, 0);
  chassisGroup.add(floorPan);

  const tunnelGeo = getCachedGeo('sports_tunnel', () =>
    new THREE.BoxGeometry(0.26, 0.22, 1.32)
  );
  const centerTunnel = new THREE.Mesh(tunnelGeo, vehicleSharedMats.interiorDark);
  centerTunnel.position.set(0, 0.3, 0.02);
  chassisGroup.add(centerTunnel);

  const bulkheadGeo = getCachedGeo('sports_bulkhead', () =>
    new THREE.BoxGeometry(1.48, 0.56, 0.1)
  );
  const rearBulkhead = new THREE.Mesh(bulkheadGeo, vehicleSharedMats.interiorDark);
  rearBulkhead.position.set(0, 0.52, -0.54);
  const frontFirewall = new THREE.Mesh(bulkheadGeo, vehicleSharedMats.interiorDark);
  frontFirewall.position.set(0, 0.48, 0.68);
  chassisGroup.add(rearBulkhead, frontFirewall);

  // Dark inner wheel-well liners so daylight never leaks behind tires
  const linerGeo = getCachedGeo('sports_wheel_liner', () => {
    const g = new THREE.CylinderGeometry(0.39, 0.39, 0.34, 14, 1, true, 0, Math.PI);
    g.rotateZ(Math.PI / 2);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  for (const [lx, lz] of [
    [-0.84, wheelZFront],
    [0.84, wheelZFront],
    [-0.84, wheelZRear],
    [0.84, wheelZRear],
  ]) {
    const liner = new THREE.Mesh(linerGeo, vehicleSharedMats.grille);
    liner.position.set(lx, wheelR, lz);
    chassisGroup.add(liner);
  }

  // Carbon aero rocker skirts & winglets
  const skirtGeo = getCachedGeo('sports_side_skirt', () =>
    new THREE.BoxGeometry(0.14, 0.07, 1.88)
  );
  const wingletGeo = getCachedGeo('sports_skirt_winglet', () =>
    new THREE.BoxGeometry(0.04, 0.14, 0.18)
  );
  for (const side of [-1, 1] as const) {
    const skirt = new THREE.Mesh(skirtGeo, carbonMat);
    skirt.position.set(side * 0.97, 0.19, 0.02);
    const winglet = new THREE.Mesh(wingletGeo, carbonMat);
    winglet.position.set(side * 1.03, 0.24, -0.78);
    chassisGroup.add(skirt, winglet);
  }

  // --------------------------------------------------------------------------
  // 2. Sculpted Front Fenders & Muscular Rear Haunches (ExtrudeGeometry)
  // --------------------------------------------------------------------------
  const frontFenderGeo = getCachedGeo('sports_front_fender', () => {
    const s = new THREE.Shape();
    s.moveTo(0.58, 0.22);
    s.lineTo(0.99, 0.22);
    s.absarc(wheelZFront, wheelR, 0.39, Math.PI, 0, true);
    s.lineTo(2.06, 0.24);
    s.lineTo(2.14, 0.44);
    s.quadraticCurveTo(2.06, 0.62, 1.84, 0.68);
    s.quadraticCurveTo(1.38, 0.81, 0.58, 0.8);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.022,
      bevelSegments: 2,
      curveSegments: 14,
    });
    g.translate(0, 0, -0.12);
    g.rotateY(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  });

  const rearHaunchGeo = getCachedGeo('sports_rear_haunch', () => {
    const s = new THREE.Shape();
    s.moveTo(-2.08, 0.3);
    s.lineTo(-1.74, 0.23);
    s.absarc(wheelZRear, wheelR, 0.4, Math.PI, 0, true);
    s.lineTo(-0.56, 0.22);
    s.lineTo(-0.56, 0.8);
    s.quadraticCurveTo(-1.18, 0.9, -1.62, 0.88);
    s.lineTo(-2.08, 0.84);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.26,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.024,
      bevelSegments: 2,
      curveSegments: 14,
    });
    g.translate(0, 0, -0.13);
    g.rotateY(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  });

  for (const side of [-1, 1] as const) {
    const fender = new THREE.Mesh(frontFenderGeo, paintMat);
    fender.position.set(side * 0.89, 0, 0);
    fender.castShadow = castShadow;
    fender.receiveShadow = true;

    const haunch = new THREE.Mesh(rearHaunchGeo, paintMat);
    haunch.position.set(side * 0.88, 0, 0);
    haunch.castShadow = castShadow;
    haunch.receiveShadow = true;

    // Fender brake-extractor gill accent
    const gill = new THREE.Mesh(
      getCachedGeo('sports_fender_gill', () => new THREE.BoxGeometry(0.03, 0.22, 0.08)),
      carbonMat
    );
    gill.position.set(side * 1.01, 0.56, 0.86);
    gill.rotation.x = 0.22;

    chassisGroup.add(fender, haunch, gill);
  }

  // Lower door sill rails (stay intact even if doors detach)
  const sillGeo = getCachedGeo('sports_door_sill', () =>
    new THREE.BoxGeometry(0.18, 0.14, 1.24)
  );
  for (const side of [-1, 1] as const) {
    const sill = new THREE.Mesh(sillGeo, paintMat);
    sill.position.set(side * 0.89, 0.26, 0.01);
    chassisGroup.add(sill);
  }

  // --------------------------------------------------------------------------
  // 3. Under-Hood Radiator/Strut Bay & Mid-Rear Exposed Twin-Plenum Engine
  // --------------------------------------------------------------------------
  const engineBlock = new THREE.Mesh(
    getCachedGeo('sports_front_rad', () => new THREE.BoxGeometry(0.92, 0.34, 0.42)),
    vehicleSharedMats.grille
  );
  engineBlock.position.set(0, 0.42, 1.56);
  const strutBar = new THREE.Mesh(
    getCachedGeo('sports_strut_bar', () => new THREE.BoxGeometry(1.18, 0.035, 0.045)),
    vehicleSharedMats.redCaliper
  );
  strutBar.position.set(0, 0.65, 1.38);
  chassisGroup.add(engineBlock, strutBar);

  // Mid-rear V8/V10 engine bay visible beneath rear fastback glass
  const midEngineBay = new THREE.Mesh(
    getCachedGeo('sports_mid_bay', () => new THREE.BoxGeometry(1.06, 0.28, 0.88)),
    vehicleSharedMats.grille
  );
  midEngineBay.position.set(0, 0.56, -1.04);
  chassisGroup.add(midEngineBay);

  const plenumGeo = getCachedGeo('sports_plenum', () =>
    new THREE.BoxGeometry(0.24, 0.11, 0.64)
  );
  const valveCoverGeo = getCachedGeo('sports_valve_cover', () =>
    new THREE.BoxGeometry(0.12, 0.09, 0.68)
  );
  for (const side of [-1, 1] as const) {
    const plenum = new THREE.Mesh(plenumGeo, carbonMat);
    plenum.position.set(side * 0.16, 0.74, -1.04);
    plenum.rotation.z = side * -0.18;
    const valveCover = new THREE.Mesh(valveCoverGeo, vehicleSharedMats.redCaliper);
    valveCover.position.set(side * 0.34, 0.69, -1.04);
    valveCover.rotation.z = side * -0.3;
    chassisGroup.add(plenum, valveCover);
  }
  const heatShield = new THREE.Mesh(
    getCachedGeo('sports_heatshield', () => new THREE.BoxGeometry(0.96, 0.24, 0.03)),
    vehicleSharedMats.goldAccent
  );
  heatShield.position.set(0, 0.64, -1.46);
  detailGroup.add(heatShield);

  // --------------------------------------------------------------------------
  // 4. Sculpted Doors + Recessed Handles + Interior Door Panels
  // --------------------------------------------------------------------------
  const buildDoor = (side: -1 | 1): THREE.Group => {
    const doorGroup = new THREE.Group();
    doorGroup.position.set(side * 0.92, 0.52, 0.01);

    const skinGeo = getCachedGeo('sports_door_skin', () =>
      new THREE.BoxGeometry(0.11, 0.52, 1.18)
    );
    const skin = new THREE.Mesh(skinGeo, paintMat);
    skin.castShadow = castShadow;
    skin.receiveShadow = true;

    // Lower sculpted shoulder crease & side intake scoop
    const lowerAccent = new THREE.Mesh(
      getCachedGeo('sports_door_scoop', () => new THREE.BoxGeometry(0.06, 0.19, 0.64)),
      carbonMat
    );
    lowerAccent.position.set(side * 0.045, -0.1, -0.25);

    // Flush handle pocket + pull handle
    const handlePocket = new THREE.Mesh(
      getCachedGeo('sports_handle_pocket', () => new THREE.BoxGeometry(0.03, 0.055, 0.2)),
      vehicleSharedMats.grille
    );
    handlePocket.position.set(side * 0.052, 0.13, -0.3);

    const handleBar = new THREE.Mesh(
      getCachedGeo('sports_handle_bar', () => new THREE.BoxGeometry(0.025, 0.032, 0.16)),
      paintMat
    );
    handleBar.position.set(side * 0.062, 0.13, -0.3);

    // Interior door card, padded armrest & ambient LED strip
    const doorCard = new THREE.Mesh(
      getCachedGeo('sports_door_card', () => new THREE.BoxGeometry(0.04, 0.44, 1.06)),
      vehicleSharedMats.interiorDark
    );
    doorCard.position.set(-side * 0.055, 0, 0);

    const armrest = new THREE.Mesh(
      getCachedGeo('sports_armrest', () => new THREE.BoxGeometry(0.07, 0.06, 0.58)),
      vehicleSharedMats.seatBolster
    );
    armrest.position.set(-side * 0.08, -0.02, -0.04);

    const doorLed = new THREE.Mesh(
      getCachedGeo('sports_door_led', () => new THREE.BoxGeometry(0.014, 0.014, 0.78)),
      interiorGlowMat
    );
    doorLed.position.set(-side * 0.072, 0.14, 0.02);

    doorGroup.add(skin, lowerAccent, handlePocket, handleBar, doorCard, armrest, doorLed);
    return doorGroup;
  };

  const leftDoorGroup = buildDoor(-1);
  const rightDoorGroup = buildDoor(1);
  chassisGroup.add(leftDoorGroup, rightDoorGroup);

  // --------------------------------------------------------------------------
  // 5. Twin-Stalk Aero Side Mirrors
  // --------------------------------------------------------------------------
  const buildMirror = (side: -1 | 1): THREE.Group => {
    const mg = new THREE.Group();
    mg.position.set(side * 0.96, 0.83, 0.46);

    const stalk = new THREE.Mesh(
      getCachedGeo('sports_mirror_stalk', () => new THREE.BoxGeometry(0.13, 0.032, 0.045)),
      carbonMat
    );
    stalk.position.set(side * 0.055, 0.01, -0.01);
    stalk.rotation.z = side * 0.24;

    const cap = new THREE.Mesh(
      getCachedGeo('sports_mirror_cap', () => new THREE.BoxGeometry(0.15, 0.078, 0.095)),
      paintMat
    );
    cap.position.set(side * 0.125, 0.035, -0.03);
    cap.rotation.y = side * -0.18;

    const mirrorGlass = new THREE.Mesh(
      getCachedGeo('sports_mirror_glass', () => new THREE.BoxGeometry(0.12, 0.058, 0.015)),
      vehicleSharedMats.chrome
    );
    mirrorGlass.position.set(side * 0.125, 0.035, -0.075);
    mirrorGlass.rotation.y = side * -0.18;

    mg.add(stalk, cap, mirrorGlass);
    return mg;
  };
  const leftMirror = buildMirror(-1);
  const rightMirror = buildMirror(1);
  chassisGroup.add(leftMirror, rightMirror);

  // --------------------------------------------------------------------------
  // 6. Sculpted Sloped Bonnet & Rear Kammback Decklid
  // --------------------------------------------------------------------------
  const bonnetGroup = new THREE.Group();
  const bonnetHingeZ = 0.68;
  bonnetGroup.position.set(0, 0.78, bonnetHingeZ);

  const hoodGeo = getCachedGeo('sports_hood_sculpt', () => {
    const s = new THREE.Shape();
    // Profile in (z_local from hinge 0..1.42, y_local)
    s.moveTo(0, -0.02);
    s.lineTo(1.4, -0.19);
    s.lineTo(1.42, -0.14);
    s.quadraticCurveTo(0.82, -0.02, 0, 0.035);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 1.46,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.018,
      bevelSegments: 2,
      curveSegments: 10,
    });
    g.translate(0, 0, -0.73);
    g.rotateY(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  });
  const bonnetMesh = new THREE.Mesh(hoodGeo, paintMat);
  bonnetMesh.castShadow = castShadow;
  bonnetGroup.add(bonnetMesh);

  // Carbon dual hood extractors & center power bulge accent
  const hoodVentGeo = getCachedGeo('sports_hood_vent', () =>
    new THREE.BoxGeometry(0.28, 0.024, 0.34)
  );
  for (const sx of [-0.34, 0.34]) {
    const vent = new THREE.Mesh(hoodVentGeo, carbonMat);
    vent.position.set(sx, -0.02, 0.56);
    vent.rotation.x = 0.13;
    bonnetGroup.add(vent);
  }
  const hoodStripe = new THREE.Mesh(
    getCachedGeo('sports_hood_stripe', () => new THREE.BoxGeometry(0.18, 0.012, 1.24)),
    carbonMat
  );
  hoodStripe.position.set(0, -0.04, 0.68);
  hoodStripe.rotation.x = 0.125;
  bonnetGroup.add(hoodStripe);
  chassisGroup.add(bonnetGroup);

  // Rear Kammback Decklid (behind exposed engine glass)
  const bootGroup = new THREE.Group();
  bootGroup.position.set(0, 0.85, -1.48);
  const deckGeo = getCachedGeo('sports_decklid', () =>
    new THREE.BoxGeometry(1.46, 0.06, 0.62)
  );
  const deckMesh = new THREE.Mesh(deckGeo, paintMat);
  deckMesh.position.set(0, 0, -0.31);
  deckMesh.castShadow = castShadow;

  const ducktailLip = new THREE.Mesh(
    getCachedGeo('sports_ducktail', () => new THREE.BoxGeometry(1.52, 0.055, 0.12)),
    carbonMat
  );
  ducktailLip.position.set(0, 0.04, -0.58);
  ducktailLip.rotation.x = 0.25;

  const chmsl = new THREE.Mesh(
    getCachedGeo('sports_chmsl', () => new THREE.BoxGeometry(0.46, 0.02, 0.03)),
    taillightMat
  );
  chmsl.position.set(0, 0.06, -0.59);

  bootGroup.add(deckMesh, ducktailLip, chmsl);
  chassisGroup.add(bootGroup);

  // --------------------------------------------------------------------------
  // 7. Front Bumper + Carbon Splitter & Rear Bumper + 5-Fin Diffuser + Quad Exhaust
  // --------------------------------------------------------------------------
  const frontBumperGroup = new THREE.Group();
  frontBumperGroup.position.set(0, 0.34, 2.08);

  const fbFascia = new THREE.Mesh(
    getCachedGeo('sports_fb_fascia', () => new THREE.BoxGeometry(1.94, 0.28, 0.18)),
    paintMat
  );
  fbFascia.position.set(0, 0.04, -0.02);

  const splitter = new THREE.Mesh(
    getCachedGeo('sports_splitter', () => new THREE.BoxGeometry(2.04, 0.045, 0.28)),
    carbonMat
  );
  splitter.position.set(0, -0.14, 0.04);

  const lowerIntake = new THREE.Mesh(
    getCachedGeo('sports_fb_intake', () => new THREE.BoxGeometry(1.04, 0.18, 0.06)),
    vehicleSharedMats.grille
  );
  lowerIntake.position.set(0, -0.02, 0.06);

  const sideDuctGeo = getCachedGeo('sports_fb_duct', () =>
    new THREE.BoxGeometry(0.32, 0.17, 0.06)
  );
  const strakeGeo = getCachedGeo('sports_fb_strake', () =>
    new THREE.BoxGeometry(0.028, 0.18, 0.08)
  );
  for (const sx of [-1, 1] as const) {
    const duct = new THREE.Mesh(sideDuctGeo, vehicleSharedMats.grille);
    duct.position.set(sx * 0.74, -0.02, 0.05);
    const strake = new THREE.Mesh(strakeGeo, carbonMat);
    strake.position.set(sx * 0.56, -0.02, 0.065);
    const wingTip = new THREE.Mesh(
      getCachedGeo('sports_splitter_tip', () => new THREE.BoxGeometry(0.04, 0.1, 0.24)),
      carbonMat
    );
    wingTip.position.set(sx * 1.01, -0.1, 0.02);
    frontBumperGroup.add(duct, strake, wingTip);
  }
  frontBumperGroup.add(fbFascia, splitter, lowerIntake);
  chassisGroup.add(frontBumperGroup);

  const rearBumperGroup = new THREE.Group();
  rearBumperGroup.position.set(0, 0.37, -2.09);

  const rbUpper = new THREE.Mesh(
    getCachedGeo('sports_rb_upper', () => new THREE.BoxGeometry(1.94, 0.26, 0.16)),
    paintMat
  );
  rbUpper.position.set(0, 0.14, 0.02);

  const rbVentMesh = new THREE.Mesh(
    getCachedGeo('sports_rb_vent', () => new THREE.BoxGeometry(1.56, 0.14, 0.05)),
    vehicleSharedMats.grille
  );
  rbVentMesh.position.set(0, 0.16, -0.05);

  const diffuserBase = new THREE.Mesh(
    getCachedGeo('sports_diffuser_base', () => new THREE.BoxGeometry(1.64, 0.15, 0.26)),
    carbonMat
  );
  diffuserBase.position.set(0, -0.08, 0.02);

  const finGeo = getCachedGeo('sports_diffuser_fin', () =>
    new THREE.BoxGeometry(0.026, 0.14, 0.28)
  );
  for (const fx of [-0.54, -0.27, 0, 0.27, 0.54]) {
    const fin = new THREE.Mesh(finGeo, carbonMat);
    fin.position.set(fx, -0.11, 0);
    rearBumperGroup.add(fin);
  }
  const f1RainLight = new THREE.Mesh(
    getCachedGeo('sports_f1_light', () => new THREE.BoxGeometry(0.06, 0.11, 0.04)),
    taillightMat
  );
  f1RainLight.position.set(0, -0.08, -0.11);

  rearBumperGroup.add(rbUpper, rbVentMesh, diffuserBase, f1RainLight);
  chassisGroup.add(rearBumperGroup);

  // Quad Hollow-Bore Titanium Exhaust Tips
  const exhaustGroup = new THREE.Group();
  exhaustGroup.position.set(0, 0.28, -2.14);
  const tipOuterGeo = getCachedGeo('sports_exhaust_outer', () => {
    const g = new THREE.CylinderGeometry(0.052, 0.052, 0.18, 12);
    g.rotateX(Math.PI / 2);
    return g;
  });
  const tipInnerGeo = getCachedGeo('sports_exhaust_inner', () => {
    const g = new THREE.CylinderGeometry(0.04, 0.04, 0.19, 10);
    g.rotateX(Math.PI / 2);
    return g;
  });
  for (const ex of [-0.47, -0.34, 0.34, 0.47]) {
    const outer = new THREE.Mesh(tipOuterGeo, vehicleSharedMats.chrome);
    outer.position.set(ex, 0, 0);
    const inner = new THREE.Mesh(tipInnerGeo, vehicleSharedMats.grille);
    inner.position.set(ex, 0, -0.005);
    exhaustGroup.add(outer, inner);
  }
  chassisGroup.add(exhaustGroup);

  // --------------------------------------------------------------------------
  // 8. Greenhouse, Fastback Buttresses, Carbon Roof, Swan-Neck GT Wing & Glass
  // --------------------------------------------------------------------------
  const roofGroup = new THREE.Group();
  roofGroup.position.set(0, 1.22, -0.25);

  const roofShell = new THREE.Mesh(
    getCachedGeo('sports_roof_shell', () => new THREE.BoxGeometry(1.3, 0.055, 0.72)),
    paintMat
  );
  roofShell.castShadow = castShadow;

  const roofCarbon = new THREE.Mesh(
    getCachedGeo('sports_roof_carbon', () => new THREE.BoxGeometry(0.92, 0.062, 0.66)),
    carbonMat
  );

  const sharkFin = new THREE.Mesh(
    getCachedGeo('sports_shark_fin', () => new THREE.BoxGeometry(0.032, 0.06, 0.14)),
    carbonMat
  );
  sharkFin.position.set(0, 0.05, -0.24);
  sharkFin.rotation.x = 0.24;

  roofGroup.add(roofShell, roofCarbon, sharkFin);
  chassisGroup.add(roofGroup);

  // Swept A-Pillars & Fastback Flying-Buttress C-Pillars
  const aPillarGeo = getCachedGeo('sports_a_pillar', () =>
    new THREE.BoxGeometry(0.07, 0.78, 0.075)
  );
  const cButtressGeo = getCachedGeo('sports_c_buttress', () =>
    new THREE.BoxGeometry(0.14, 0.98, 0.12)
  );
  for (const side of [-1, 1] as const) {
    const pA = new THREE.Mesh(aPillarGeo, vehicleSharedMats.darkTrim);
    pA.position.set(side * 0.64, 1.0, 0.38);
    pA.rotation.x = -0.95;
    pA.rotation.z = side * 0.14;

    const pC = new THREE.Mesh(cButtressGeo, paintMat);
    pC.position.set(side * 0.65, 1.03, -1.03);
    pC.rotation.x = 1.18;
    pC.rotation.z = side * -0.14;
    pC.castShadow = castShadow;

    chassisGroup.add(pA, pC);
  }

  // Swan-Neck Carbon GT Spoiler
  const spoilerGroup = new THREE.Group();
  spoilerGroup.position.set(0, 0.88, -1.96);

  const wingBladeGeo = getCachedGeo('sports_gt_wing', () => {
    const s = new THREE.Shape();
    // Cambered airfoil cross section in (z_local, y_local)
    s.moveTo(0.14, 0.015);
    s.quadraticCurveTo(0.02, 0.048, -0.14, -0.012);
    s.quadraticCurveTo(0.0, -0.01, 0.14, 0.015);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 1.9,
      bevelEnabled: false,
      curveSegments: 8,
    });
    g.translate(0, 0, -0.95);
    g.rotateY(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  });
  const wingBlade = new THREE.Mesh(wingBladeGeo, carbonMat);
  wingBlade.position.set(0, 0.23, -0.04);
  wingBlade.castShadow = castShadow;

  const endplateGeo = getCachedGeo('sports_wing_endplate', () =>
    new THREE.BoxGeometry(0.025, 0.14, 0.34)
  );
  const strutGeo = getCachedGeo('sports_wing_strut', () =>
    new THREE.BoxGeometry(0.036, 0.28, 0.09)
  );
  for (const side of [-1, 1] as const) {
    const ep = new THREE.Mesh(endplateGeo, carbonMat);
    ep.position.set(side * 0.96, 0.23, -0.04);
    const strut = new THREE.Mesh(strutGeo, vehicleSharedMats.gunmetalAlloy);
    strut.position.set(side * 0.44, 0.12, 0.02);
    strut.rotation.x = -0.28;
    spoilerGroup.add(ep, strut);
  }
  spoilerGroup.add(wingBlade);
  chassisGroup.add(spoilerGroup);

  // Glass Panes (Reflective Automotive Glass)
  const windshieldMesh = new THREE.Mesh(
    getCachedGeo('sports_windshield', () => new THREE.BoxGeometry(1.24, 0.78, 0.025)),
    glassMat
  );
  windshieldMesh.position.set(0, 1.0, 0.39);
  windshieldMesh.rotation.x = -0.95;

  const rearGlassMesh = new THREE.Mesh(
    getCachedGeo('sports_rear_glass', () => new THREE.BoxGeometry(1.12, 0.96, 0.025)),
    glassMat
  );
  rearGlassMesh.position.set(0, 1.03, -1.03);
  rearGlassMesh.rotation.x = 1.18;

  // Sculpted trapezoidal side windows
  const sideWinGeo = getCachedGeo('sports_side_window', () => {
    const s = new THREE.Shape();
    s.moveTo(-0.56, 0);
    s.lineTo(0.58, 0);
    s.lineTo(0.06, 0.39);
    s.lineTo(-0.54, 0.39);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false });
    g.translate(0, 0, -0.01);
    g.rotateY(-Math.PI / 2);
    return g;
  });
  const leftGlassMesh = new THREE.Mesh(sideWinGeo, glassMat);
  leftGlassMesh.position.set(-0.74, 0.81, 0.04);
  const rightGlassMesh = new THREE.Mesh(sideWinGeo, glassMat);
  rightGlassMesh.position.set(0.74, 0.81, 0.04);

  chassisGroup.add(windshieldMesh, rearGlassMesh, leftGlassMesh, rightGlassMesh);

  // Dual windshield wipers & rear louver slats in detailGroup
  const wiperGeo = getCachedGeo('sports_wiper', () => new THREE.BoxGeometry(0.46, 0.016, 0.022));
  for (const wx of [-0.26, 0.24]) {
    const wiper = new THREE.Mesh(wiperGeo, vehicleSharedMats.darkTrim);
    wiper.position.set(wx, 0.81, 0.67);
    wiper.rotation.z = 0.08;
    detailGroup.add(wiper);
  }
  const louverGeo = getCachedGeo('sports_louver', () => new THREE.BoxGeometry(1.06, 0.02, 0.08));
  for (const lz of [-0.82, -1.04, -1.26]) {
    const t = (-lz - 0.6) / 0.9;
    const louver = new THREE.Mesh(louverGeo, carbonMat);
    louver.position.set(0, 1.19 - t * 0.3, lz);
    louver.rotation.x = 0.22;
    detailGroup.add(louver);
  }

  // Crack overlays aligned with each sports glass pane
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
  const wsCrack = makeCrackOverlay(1.18, 0.74);
  wsCrack.m.position.set(0, 1.005, 0.395);
  wsCrack.m.rotation.x = -0.95;

  const rgCrack = makeCrackOverlay(1.06, 0.88);
  rgCrack.m.position.set(0, 1.035, -1.035);
  rgCrack.m.rotation.x = 1.18;

  const lgCrack = makeCrackOverlay(0.92, 0.35);
  lgCrack.m.position.set(-0.75, 1.0, 0.0);
  lgCrack.m.rotation.y = Math.PI / 2;

  const rgSideCrack = makeCrackOverlay(0.92, 0.35);
  rgSideCrack.m.position.set(0.75, 1.0, 0.0);
  rgSideCrack.m.rotation.y = Math.PI / 2;

  chassisGroup.add(wsCrack.m, rgCrack.m, lgCrack.m, rgSideCrack.m);

  // --------------------------------------------------------------------------
  // 9. Multi-Element Projector Headlights & Razor-Blade LED Taillights
  // --------------------------------------------------------------------------
  const buildHeadlightCluster = (
    side: -1 | 1,
    indMat: THREE.MeshStandardMaterial
  ): THREE.Group => {
    const hl = new THREE.Group();
    hl.position.set(side * 0.71, 0.56, 2.04);

    const housing = new THREE.Mesh(
      getCachedGeo('sports_hl_housing', () => new THREE.BoxGeometry(0.36, 0.11, 0.14)),
      vehicleSharedMats.grille
    );
    const drl = new THREE.Mesh(
      getCachedGeo('sports_hl_drl', () => new THREE.BoxGeometry(0.34, 0.022, 0.05)),
      headlightMat
    );
    drl.position.set(0, -0.036, 0.055);

    const projGeo = getCachedGeo('sports_hl_proj', () => {
      const g = new THREE.CylinderGeometry(0.032, 0.032, 0.04, 10);
      g.rotateX(Math.PI / 2);
      return g;
    });
    const p1 = new THREE.Mesh(projGeo, headlightMat);
    p1.position.set(side * -0.06, 0.012, 0.055);
    const p2 = new THREE.Mesh(projGeo, headlightMat);
    p2.position.set(side * 0.05, 0.012, 0.045);

    const ind = new THREE.Mesh(
      getCachedGeo('sports_hl_ind', () => new THREE.BoxGeometry(0.06, 0.055, 0.06)),
      indMat
    );
    ind.position.set(side * 0.15, 0.0, 0.035);

    hl.rotation.y = side * 0.12;
    hl.add(housing, drl, p1, p2, ind);
    return hl;
  };

  const buildTaillightCluster = (
    side: -1 | 1,
    indMat: THREE.MeshStandardMaterial
  ): THREE.Group => {
    const tl = new THREE.Group();
    tl.position.set(side * 0.67, 0.71, -2.1);

    const housing = new THREE.Mesh(
      getCachedGeo('sports_tl_housing', () => new THREE.BoxGeometry(0.46, 0.1, 0.08)),
      vehicleSharedMats.grille
    );
    const bladeTop = new THREE.Mesh(
      getCachedGeo('sports_tl_blade', () => new THREE.BoxGeometry(0.42, 0.024, 0.04)),
      taillightMat
    );
    bladeTop.position.set(0, 0.022, -0.028);
    const bladeBot = new THREE.Mesh(bladeTop.geometry, taillightMat);
    bladeBot.position.set(0, -0.022, -0.028);

    const revStrip = new THREE.Mesh(
      getCachedGeo('sports_tl_rev', () => new THREE.BoxGeometry(0.16, 0.018, 0.04)),
      reverseLightMat
    );
    revStrip.position.set(side * -0.11, 0, -0.03);

    const indStrip = new THREE.Mesh(
      getCachedGeo('sports_tl_ind', () => new THREE.BoxGeometry(0.16, 0.018, 0.04)),
      indMat
    );
    indStrip.position.set(side * 0.12, 0, -0.03);

    tl.add(housing, bladeTop, bladeBot, revStrip, indStrip);
    return tl;
  };

  const hlLeftMesh = buildHeadlightCluster(-1, indicatorLeftMat);
  const hlRightMesh = buildHeadlightCluster(1, indicatorRightMat);
  const tlLeftMesh = buildTaillightCluster(-1, indicatorLeftMat);
  const tlRightMesh = buildTaillightCluster(1, indicatorRightMat);
  chassisGroup.add(hlLeftMesh, hlRightMesh, tlLeftMesh, tlRightMesh);

  // --------------------------------------------------------------------------
  // 10. AAA Cockpit (Racing Bucket Seats, Hooded Dash, Glowing Clusters, Pedals)
  // --------------------------------------------------------------------------
  const seatPanGeo = getCachedGeo('sports_seat_pan', () =>
    new THREE.BoxGeometry(0.44, 0.09, 0.44)
  );
  const thighBolsterGeo = getCachedGeo('sports_seat_tbol', () =>
    new THREE.BoxGeometry(0.08, 0.12, 0.42)
  );
  const seatBackGeo = getCachedGeo('sports_seat_back', () =>
    new THREE.BoxGeometry(0.4, 0.48, 0.09)
  );
  const sideBolsterGeo = getCachedGeo('sports_seat_sbol', () =>
    new THREE.BoxGeometry(0.075, 0.42, 0.14)
  );
  const headrestGeo = getCachedGeo('sports_seat_headrest', () =>
    new THREE.BoxGeometry(0.24, 0.2, 0.08)
  );
  const eyeletGeo = getCachedGeo('sports_seat_eyelet', () =>
    new THREE.BoxGeometry(0.06, 0.045, 0.105)
  );

  for (const sx of [-0.41, 0.41]) {
    const seatGroup = new THREE.Group();
    seatGroup.position.set(sx, 0.27, -0.06);

    const pan = new THREE.Mesh(seatPanGeo, vehicleSharedMats.alcantara);
    const tBolL = new THREE.Mesh(thighBolsterGeo, vehicleSharedMats.seatBolster);
    tBolL.position.set(-0.2, 0.035, 0);
    const tBolR = new THREE.Mesh(thighBolsterGeo, vehicleSharedMats.seatBolster);
    tBolR.position.set(0.2, 0.035, 0);

    const backPivot = new THREE.Group();
    backPivot.position.set(0, 0.04, -0.18);
    backPivot.rotation.x = -0.22;

    const back = new THREE.Mesh(seatBackGeo, vehicleSharedMats.alcantara);
    back.position.set(0, 0.24, 0);
    const backShell = new THREE.Mesh(
      getCachedGeo('sports_seat_cshell', () => new THREE.BoxGeometry(0.41, 0.49, 0.025)),
      carbonMat
    );
    backShell.position.set(0, 0.24, -0.048);

    const sBolL = new THREE.Mesh(sideBolsterGeo, vehicleSharedMats.seatBolster);
    sBolL.position.set(-0.2, 0.22, 0.04);
    const sBolR = new THREE.Mesh(sideBolsterGeo, vehicleSharedMats.seatBolster);
    sBolR.position.set(0.2, 0.22, 0.04);

    const hr = new THREE.Mesh(headrestGeo, vehicleSharedMats.seatBolster);
    hr.position.set(0, 0.56, 0.01);

    const eL = new THREE.Mesh(eyeletGeo, vehicleSharedMats.brushedAlloy);
    eL.position.set(-0.075, 0.44, 0);
    const eR = new THREE.Mesh(eyeletGeo, vehicleSharedMats.brushedAlloy);
    eR.position.set(0.075, 0.44, 0);
    backPivot.add(back, backShell, sBolL, sBolR, hr, eL, eR);
    seatGroup.add(pan, tBolL, tBolR, backPivot);
    chassisGroup.add(seatGroup);
  }

  // Two-Tier Hooded Dashboard
  const dashBase = new THREE.Mesh(
    getCachedGeo('sports_dash_base', () => new THREE.BoxGeometry(1.42, 0.2, 0.34)),
    vehicleSharedMats.interiorDark
  );
  dashBase.position.set(0, 0.68, 0.48);

  const dashTopCowl = new THREE.Mesh(
    getCachedGeo('sports_dash_cowl', () => new THREE.BoxGeometry(1.4, 0.06, 0.38)),
    vehicleSharedMats.alcantara
  );
  dashTopCowl.position.set(0, 0.79, 0.5);

  const binnacleHood = new THREE.Mesh(
    getCachedGeo('sports_binnacle', () => new THREE.BoxGeometry(0.42, 0.09, 0.16)),
    vehicleSharedMats.alcantara
  );
  binnacleHood.position.set(-0.41, 0.83, 0.41);

  const dashLedStrip = new THREE.Mesh(
    getCachedGeo('sports_dash_led', () => new THREE.BoxGeometry(1.3, 0.014, 0.016)),
    interiorGlowMat
  );
  dashLedStrip.position.set(0, 0.74, 0.31);
  detailGroup.add(dashLedStrip);

  // Glowing Digital + Dual-Dial Instrument Cluster
  const clusterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures?.gaugeCluster ?? null,
    emissive: 0xffffff,
    emissiveMap: textures?.gaugeCluster ?? null,
    emissiveIntensity: textures?.gaugeCluster ? 0.95 : 0.65,
    roughness: 0.2,
  });
  const cluster = new THREE.Mesh(
    getCachedGeo('sports_cluster_plane', () => new THREE.PlaneGeometry(0.34, 0.09)),
    clusterMat
  );
  cluster.position.set(-0.41, 0.785, 0.355);
  cluster.rotation.y = Math.PI;
  cluster.rotation.x = 0.14;

  // Glowing Center Infotainment / Telemetry Display
  const navMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures?.infotainmentScreen ?? null,
    emissive: 0xffffff,
    emissiveMap: textures?.infotainmentScreen ?? null,
    emissiveIntensity: textures?.infotainmentScreen ? 0.75 : 0.4,
    roughness: 0.18,
  });
  const navScreen = new THREE.Mesh(
    getCachedGeo('sports_nav_screen', () => new THREE.PlaneGeometry(0.24, 0.13)),
    navMat
  );
  navScreen.position.set(0.02, 0.76, 0.305);
  navScreen.rotation.y = Math.PI - 0.12;

  // Center Carbon Console, Sequential Shifter, Handbrake & Drilled Pedals (detailGroup)
  const consolePlate = new THREE.Mesh(
    getCachedGeo('sports_console_plate', () => new THREE.BoxGeometry(0.2, 0.03, 0.72)),
    carbonMat
  );
  consolePlate.position.set(0, 0.42, 0.12);

  const shifterStalk = new THREE.Mesh(
    getCachedGeo('sports_shifter_stalk', () => new THREE.CylinderGeometry(0.012, 0.016, 0.14, 8)),
    vehicleSharedMats.brushedAlloy
  );
  shifterStalk.position.set(0, 0.49, 0.18);
  shifterStalk.rotation.x = -0.15;
  const shiftKnob = new THREE.Mesh(
    getCachedGeo('sports_shifter_knob', () => new THREE.SphereGeometry(0.026, 8, 8)),
    vehicleSharedMats.redCaliper
  );
  shiftKnob.position.set(0, 0.56, 0.17);

  const handbrake = new THREE.Mesh(
    getCachedGeo('sports_handbrake', () => new THREE.BoxGeometry(0.026, 0.032, 0.18)),
    vehicleSharedMats.darkTrim
  );
  handbrake.position.set(-0.06, 0.45, -0.04);
  handbrake.rotation.x = 0.25;

  const pedalGeo = getCachedGeo('sports_pedal', () => new THREE.BoxGeometry(0.06, 0.095, 0.016));
  for (const [px, py] of [
    [-0.49, 0.34],
    [-0.4, 0.34],
    [-0.31, 0.33],
  ]) {
    const pedal = new THREE.Mesh(pedalGeo, vehicleSharedMats.brushedAlloy);
    pedal.position.set(px, py, 0.57);
    pedal.rotation.x = -0.55;
    detailGroup.add(pedal);
  }
  detailGroup.add(consolePlate, shifterStalk, shiftKnob, handbrake);

  // Flat-Bottom D-Ring Sport Steering Wheel with Shift Paddles
  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(-0.41, 0.735, 0.25);
  steeringWheelPivot.rotation.x = -0.3;

  const swTopArc = new THREE.Mesh(
    getCachedGeo('sports_sw_rim', () => new THREE.TorusGeometry(0.125, 0.019, 8, 18, Math.PI * 1.55)),
    vehicleSharedMats.alcantara
  );
  swTopArc.rotation.z = -Math.PI * 0.275;

  const swFlatBot = new THREE.Mesh(
    getCachedGeo('sports_sw_flat', () => new THREE.BoxGeometry(0.175, 0.032, 0.034)),
    carbonMat
  );
  swFlatBot.position.set(0, -0.105, 0);

  const swTopMark = new THREE.Mesh(
    getCachedGeo('sports_sw_mark', () => new THREE.BoxGeometry(0.024, 0.038, 0.04)),
    vehicleSharedMats.redCaliper
  );
  swTopMark.position.set(0, 0.125, 0);

  const swHub = new THREE.Mesh(
    getCachedGeo('sports_sw_hub', () => {
      const g = new THREE.CylinderGeometry(0.045, 0.045, 0.035, 10);
      g.rotateX(Math.PI / 2);
      return g;
    }),
    vehicleSharedMats.interiorDark
  );
  const swSpokeH = new THREE.Mesh(
    getCachedGeo('sports_sw_spoke_h', () => new THREE.BoxGeometry(0.22, 0.028, 0.016)),
    vehicleSharedMats.brushedAlloy
  );
  const swSpokeV = new THREE.Mesh(
    getCachedGeo('sports_sw_spoke_v', () => new THREE.BoxGeometry(0.032, 0.1, 0.016)),
    vehicleSharedMats.brushedAlloy
  );
  swSpokeV.position.set(0, -0.052, 0);

  const paddleGeo = getCachedGeo('sports_paddle', () =>
    new THREE.BoxGeometry(0.032, 0.095, 0.012)
  );
  const paddleL = new THREE.Mesh(paddleGeo, vehicleSharedMats.redCaliper);
  paddleL.position.set(-0.08, 0.015, 0.026);
  const paddleR = new THREE.Mesh(paddleGeo, vehicleSharedMats.redCaliper);
  paddleR.position.set(0.08, 0.015, 0.026);

  steeringWheelPivot.add(
    swTopArc,
    swFlatBot,
    swTopMark,
    swHub,
    swSpokeH,
    swSpokeV,
    paddleL,
    paddleR
  );

  // Rear-View Mirror & Future First-Person Cockpit Camera Anchor
  const rearViewMirror = new THREE.Mesh(
    getCachedGeo('sports_rvmirror', () => new THREE.BoxGeometry(0.18, 0.046, 0.028)),
    vehicleSharedMats.interiorDark
  );
  rearViewMirror.position.set(0, 1.14, 0.21);

  const firstPersonAnchor = new THREE.Object3D();
  firstPersonAnchor.name = 'firstPersonAnchor';
  firstPersonAnchor.position.set(-0.41, 0.96, -0.05);

  chassisGroup.add(
    dashBase,
    dashTopCowl,
    binnacleHood,
    cluster,
    navScreen,
    steeringWheelPivot,
    rearViewMirror,
    firstPersonAnchor
  );

  // --------------------------------------------------------------------------
  // 11. Grime / Scratch / Char Damage Shell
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
    getCachedGeo('sports_grime_shell', () => new THREE.BoxGeometry(w * 0.96, 0.62, len * 0.94)),
    grimeMat
  );
  grimeMesh.position.set(0, 0.56, 0);
  grimeMesh.visible = false;
  chassisGroup.add(grimeMesh);

  // --------------------------------------------------------------------------
  // 12. Four Performance Forged Alloy Wheels + Stationary Red Calipers
  // --------------------------------------------------------------------------
  const wheelY = wheelR;
  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(-wheelX, wheelY, wheelZFront);
  const fl = makeDetailedWheel(wheelR, tireW, 2, castShadow, textures, -1);
  frontLeftPivot.add(fl.wheel, fl.caliperGroup);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(wheelX, wheelY, wheelZFront);
  const fr = makeDetailedWheel(wheelR, tireW, 2, castShadow, textures, 1);
  frontRightPivot.add(fr.wheel, fr.caliperGroup);

  const rearLeftPivot = new THREE.Group();
  rearLeftPivot.position.set(-wheelX, wheelY, wheelZRear);
  const rl = makeDetailedWheel(wheelR, tireW, 2, castShadow, textures, -1);
  rearLeftPivot.add(rl.wheel, rl.caliperGroup);

  const rearRightPivot = new THREE.Group();
  rearRightPivot.position.set(wheelX, wheelY, wheelZRear);
  const rr = makeDetailedWheel(wheelR, tireW, 2, castShadow, textures, 1);
  rearRightPivot.add(rr.wheel, rr.caliperGroup);

  group.add(frontLeftPivot, frontRightPivot, rearLeftPivot, rearRightPivot);

  // --------------------------------------------------------------------------
  // 13. Ground Contact Shadow
  // --------------------------------------------------------------------------
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.58,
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
