import * as THREE from 'three';
import { CityTextures } from './textures';
import { PaintFinish } from './vehicleDamage';

// ============================================================================
// SHARED VEHICLE GEOMETRY CACHE, PBR MATERIALS & ALLOY WHEEL ASSEMBLIES
// ============================================================================

const geoCache = new Map<string, THREE.BufferGeometry>();

export function getCachedGeo<T extends THREE.BufferGeometry>(
  key: string,
  factory: () => T
): T {
  const existing = geoCache.get(key);
  if (existing) return existing as T;
  const created = factory();
  geoCache.set(key, created);
  return created;
}

export const vehicleSharedMats = {
  interiorDark: new THREE.MeshStandardMaterial({
    color: 0x11151c,
    roughness: 0.84,
    metalness: 0.06,
  }),
  alcantara: new THREE.MeshStandardMaterial({
    color: 0x1e222b,
    roughness: 0.92,
    metalness: 0.02,
  }),
  seatBolster: new THREE.MeshStandardMaterial({
    color: 0x262932,
    roughness: 0.72,
    metalness: 0.08,
  }),
  chrome: new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.14,
    metalness: 0.94,
  }),
  brushedAlloy: new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.26,
    metalness: 0.86,
  }),
  gunmetalAlloy: new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.32,
    metalness: 0.82,
  }),
  darkTrim: new THREE.MeshStandardMaterial({
    color: 0x161b22,
    roughness: 0.62,
    metalness: 0.22,
  }),
  grille: new THREE.MeshStandardMaterial({
    color: 0x0b0f17,
    roughness: 0.58,
    metalness: 0.38,
  }),
  brakeDisc: new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.34,
    metalness: 0.84,
  }),
  brakeHat: new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.65,
  }),
  redCaliper: new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.28,
    metalness: 0.38,
  }),
  goldAccent: new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.28,
    metalness: 0.82,
  }),
  rimAlloy: new THREE.MeshStandardMaterial({
    color: 0xd4d4d8,
    roughness: 0.22,
    metalness: 0.88,
  }),
  bronzeAlloy: new THREE.MeshStandardMaterial({
    color: 0x9b7236,
    roughness: 0.28,
    metalness: 0.86,
    envMapIntensity: 1.35,
  }),
  intercooler: new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.34,
    metalness: 0.82,
  }),
  redStitch: new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.52,
    metalness: 0.12,
  }),
};

const tireMatCache = new Map<string, THREE.MeshStandardMaterial>();
export function getTireMaterial(textures?: CityTextures): THREE.MeshStandardMaterial {
  const key = textures?.tireTread ? `tread_${textures.tireTread.uuid}` : 'plain';
  let mat = tireMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color: textures?.tireTread ? 0xd4d4d8 : 0x18181b,
      map: textures?.tireTread ?? null,
      roughness: 0.86,
      metalness: 0.05,
    });
    tireMatCache.set(key, mat);
  }
  return mat;
}

const carbonMatCache = new Map<string, THREE.MeshPhysicalMaterial>();
export function getCarbonMaterial(textures?: CityTextures): THREE.MeshPhysicalMaterial {
  const key = textures?.carbonWeave ? `carbon_${textures.carbonWeave.uuid}` : 'carbon_plain';
  let mat = carbonMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshPhysicalMaterial({
      color: textures?.carbonWeave ? 0xffffff : 0x181b20,
      map: textures?.carbonWeave ?? null,
      roughness: 0.26,
      metalness: 0.18,
      clearcoat: 0.88,
      clearcoatRoughness: 0.12,
    });
    carbonMatCache.set(key, mat);
  }
  return mat;
}

export function createPaintMaterial(
  colorHex: number,
  finish: PaintFinish
): THREE.MeshPhysicalMaterial {
  if (finish === 'metallic') {
    return new THREE.MeshPhysicalMaterial({
      color: colorHex,
      roughness: 0.16,
      metalness: 0.78,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.35,
    });
  }
  if (finish === 'matte') {
    return new THREE.MeshPhysicalMaterial({
      color: colorHex,
      roughness: 0.72,
      metalness: 0.16,
      clearcoat: 0.08,
      clearcoatRoughness: 0.65,
      envMapIntensity: 0.85,
    });
  }
  return new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness: 0.14,
    metalness: 0.34,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.25,
  });
}

export function createAutoGlassMaterial(
  tintColor = 0x1e293b,
  opacity = 0.36
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: tintColor,
    roughness: 0.05,
    metalness: 0.18,
    transparent: true,
    opacity,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.45,
    depthWrite: false,
  });
}

export interface DetailedWheelResult {
  wheel: THREE.Group;
  tireMesh: THREE.Mesh;
  caliperGroup: THREE.Group;
}

/**
 * Builds a curved LatheGeometry tire (with tread UVs), slotted brake disc,
 * multi-spoke forged/alloy rim, lug bolts, and a stationary brake caliper
 * returned separately so it mounts to the non-spinning steering pivot.
 */
export function makeDetailedWheel(
  wheelR: number,
  tireW: number,
  style: 0 | 1 | 2 | 3,
  castShadow: boolean,
  textures?: CityTextures,
  sideSign: -1 | 1 = 1
): DetailedWheelResult {
  const wheel = new THREE.Group();
  const isBronzeSplit = style === 3;
  const rimR = wheelR * (isBronzeSplit ? 0.71 : 0.66);
  const hw = tireW * 0.5;

  // Curved Lathe tire profile mapped with tread across the outer crown (v = 0.25..0.75)
  const tireKey = `lathe_tire_${wheelR.toFixed(3)}_${tireW.toFixed(3)}_${isBronzeSplit ? 'lp' : 'std'}`;
  const tGeo = getCachedGeo(tireKey, () => {
    const profile: THREE.Vector2[] = [
      new THREE.Vector2(rimR * 0.96, -hw * 0.9),
      new THREE.Vector2(rimR + (wheelR - rimR) * 0.42, -hw * 1.04),
      new THREE.Vector2(wheelR * 0.955, -hw * 0.94),
      new THREE.Vector2(wheelR, -hw * 0.72),
      new THREE.Vector2(wheelR, 0),
      new THREE.Vector2(wheelR, hw * 0.72),
      new THREE.Vector2(wheelR * 0.955, hw * 0.94),
      new THREE.Vector2(rimR + (wheelR - rimR) * 0.42, hw * 1.04),
      new THREE.Vector2(rimR * 0.96, hw * 0.9),
    ];
    const g = new THREE.LatheGeometry(profile, 24);
    g.rotateZ(Math.PI / 2);
    g.computeVertexNormals();
    return g;
  });

  const tireMesh = new THREE.Mesh(tGeo, getTireMaterial(textures));
  tireMesh.castShadow = castShadow;
  wheel.add(tireMesh);

  // Dark/bronze inner alloy barrel + machined/bronze outer lip ring
  const barrelKey = `rim_barrel_${rimR.toFixed(3)}_${tireW.toFixed(3)}`;
  const rGeo = getCachedGeo(barrelKey, () => {
    const g = new THREE.CylinderGeometry(rimR, rimR, tireW * 0.94, 20, 1, true);
    g.rotateZ(Math.PI / 2);
    return g;
  });
  const rimBarrel = new THREE.Mesh(
    rGeo,
    isBronzeSplit ? vehicleSharedMats.bronzeAlloy : vehicleSharedMats.darkTrim
  );

  const lipKey = `rim_lip_${rimR.toFixed(3)}`;
  const lipGeo = getCachedGeo(lipKey, () => {
    const g = new THREE.TorusGeometry(rimR * 0.985, wheelR * 0.025, 8, 24);
    g.rotateY(Math.PI / 2);
    return g;
  });
  const outerLip = new THREE.Mesh(
    lipGeo,
    isBronzeSplit
      ? vehicleSharedMats.bronzeAlloy
      : style === 2
      ? vehicleSharedMats.chrome
      : vehicleSharedMats.brushedAlloy
  );
  outerLip.position.x = sideSign * (hw * 0.88);
  wheel.add(rimBarrel, outerLip);

  // Ventilated brake rotor + inner dark hat (spins with wheel)
  const rotorFactor = isBronzeSplit ? 0.56 : 0.52;
  const discKey = `brake_disc_${wheelR.toFixed(3)}_${rotorFactor.toFixed(2)}`;
  const discGeo = getCachedGeo(discKey, () => {
    const g = new THREE.CylinderGeometry(
      wheelR * rotorFactor,
      wheelR * rotorFactor,
      0.024,
      18
    );
    g.rotateZ(Math.PI / 2);
    return g;
  });
  const disc = new THREE.Mesh(discGeo, vehicleSharedMats.brakeDisc);
  disc.position.x = sideSign * (hw * 0.06);

  const hatKey = `brake_hat_${wheelR.toFixed(3)}`;
  const hatGeo = getCachedGeo(hatKey, () => {
    const g = new THREE.CylinderGeometry(wheelR * 0.24, wheelR * 0.26, 0.055, 14);
    g.rotateZ(Math.PI / 2);
    return g;
  });
  const hat = new THREE.Mesh(hatGeo, vehicleSharedMats.brakeHat);
  hat.position.x = sideSign * (hw * 0.14);
  wheel.add(disc, hat);

  // Center hub & lug pattern
  const hubKey = `wheel_hub_${wheelR.toFixed(3)}_${tireW.toFixed(3)}`;
  const hubGeo = getCachedGeo(hubKey, () => {
    const g = new THREE.CylinderGeometry(wheelR * 0.15, wheelR * 0.17, tireW * 0.35, 12);
    g.rotateZ(Math.PI / 2);
    return g;
  });
  const hub = new THREE.Mesh(
    hubGeo,
    isBronzeSplit ? vehicleSharedMats.bronzeAlloy : vehicleSharedMats.gunmetalAlloy
  );
  hub.position.x = sideSign * (hw * 0.54);
  wheel.add(hub);

  if (style === 2 || style === 3) {
    // Forged Split-V / Split-Y 5-Twin-Spoke Performance Wheel (Bronze or Gunmetal)
    const ySpokeKey = `yspoke_${wheelR.toFixed(3)}_${tireW.toFixed(3)}_${isBronzeSplit ? 'b' : 'g'}`;
    const ySpokeGeo = getCachedGeo(ySpokeKey, () =>
      new THREE.BoxGeometry(tireW * 0.14, rimR * 0.88, wheelR * (isBronzeSplit ? 0.048 : 0.058))
    );
    const spokeColorMat = isBronzeSplit
      ? vehicleSharedMats.bronzeAlloy
      : vehicleSharedMats.gunmetalAlloy;
    for (let s = 0; s < 5; s++) {
      const baseAngle = (s / 5) * Math.PI * 2;
      for (const branch of [-1, 1] as const) {
        const sp = new THREE.Mesh(ySpokeGeo, spokeColorMat);
        const branchOffset = branch * (isBronzeSplit ? 0.2 : 0.18);
        const a = baseAngle + branchOffset;
        const midR = rimR * 0.54;
        sp.position.set(
          sideSign * (hw * 0.7),
          Math.cos(a) * midR,
          Math.sin(a) * midR
        );
        sp.rotation.x = -(baseAngle + branch * (isBronzeSplit ? 0.31 : 0.28));
        sp.rotation.z = sideSign * (isBronzeSplit ? -0.18 : -0.14); // deep concave dish
        wheel.add(sp);
      }
    }
    const centerCapKey = `ccap_${wheelR.toFixed(3)}`;
    const centerCapGeo = getCachedGeo(centerCapKey, () => {
      const g = new THREE.CylinderGeometry(wheelR * 0.09, wheelR * 0.1, 0.04, 10);
      g.rotateZ(Math.PI / 2);
      return g;
    });
    const centerCap = new THREE.Mesh(
      centerCapGeo,
      isBronzeSplit ? vehicleSharedMats.darkTrim : vehicleSharedMats.redCaliper
    );
    centerCap.position.x = sideSign * (hw * 0.78);
    wheel.add(centerCap);
    if (isBronzeSplit) {
      const nutKey = `lug_nut_${wheelR.toFixed(3)}`;
      const nutGeo = getCachedGeo(nutKey, () => new THREE.BoxGeometry(0.035, 0.022, 0.022));
      for (let n = 0; n < 5; n++) {
        const a = (n / 5) * Math.PI * 2;
        const nut = new THREE.Mesh(nutGeo, vehicleSharedMats.chrome);
        nut.position.set(
          sideSign * (hw * 0.74),
          Math.cos(a) * wheelR * 0.18,
          Math.sin(a) * wheelR * 0.18
        );
        wheel.add(nut);
      }
    }
  } else {
    // 5-spoke or 6-spoke alloy wheel
    const spokeCount = style === 0 ? 5 : 6;
    const spokeKey = `spoke_${spokeCount}_${wheelR.toFixed(3)}_${tireW.toFixed(3)}`;
    const spokeGeo = getCachedGeo(spokeKey, () =>
      new THREE.BoxGeometry(tireW * 0.24, rimR * 1.82, wheelR * 0.115)
    );
    for (let s = 0; s < spokeCount; s++) {
      const sp = new THREE.Mesh(spokeGeo, vehicleSharedMats.rimAlloy);
      sp.position.x = sideSign * (hw * 0.72);
      sp.rotation.x = (s / spokeCount) * Math.PI;
      wheel.add(sp);
    }

    const nutKey = `lug_nut_${wheelR.toFixed(3)}`;
    const nutGeo = getCachedGeo(nutKey, () =>
      new THREE.BoxGeometry(0.035, 0.026, 0.026)
    );
    for (let n = 0; n < 5; n++) {
      const a = (n / 5) * Math.PI * 2;
      const nut = new THREE.Mesh(nutGeo, vehicleSharedMats.chrome);
      nut.position.set(
        sideSign * (hw * 0.82),
        Math.cos(a) * wheelR * 0.19,
        Math.sin(a) * wheelR * 0.19
      );
      wheel.add(nut);
    }
  }

  // Stationary multi-piston brake caliper (mounted on non-spinning pivot)
  const caliperGroup = new THREE.Group();
  const calBodyKey = `cal_body_${wheelR.toFixed(3)}`;
  const calBodyGeo = getCachedGeo(calBodyKey, () =>
    new THREE.BoxGeometry(0.062, wheelR * 0.34, wheelR * 0.2)
  );
  const calCapKey = `cal_cap_${wheelR.toFixed(3)}`;
  const calCapGeo = getCachedGeo(calCapKey, () =>
    new THREE.BoxGeometry(0.072, wheelR * 0.16, wheelR * 0.14)
  );
  const calBody = new THREE.Mesh(calBodyGeo, vehicleSharedMats.redCaliper);
  const calBridge = new THREE.Mesh(calCapGeo, vehicleSharedMats.darkTrim);
  calBridge.position.set(0, 0, wheelR * 0.04);
  caliperGroup.add(calBody, calBridge);
  caliperGroup.position.set(sideSign * (hw * 0.18), wheelR * 0.14, -wheelR * 0.34);
  caliperGroup.rotation.x = -0.36;

  return { wheel, tireMesh, caliperGroup };
}
