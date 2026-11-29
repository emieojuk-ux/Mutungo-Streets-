import * as THREE from 'three';
import {
  DAY_CYCLE_SECONDS,
} from './constants';
import {
  distToMutungoRoads,
  MUTUNGO_BUILDINGS,
  MUTUNGO_COMPOUNDS,
  MUTUNGO_DRAINS,
  MUTUNGO_LANDMARKS,
  MUTUNGO_MAX_X,
  MUTUNGO_MAX_Z,
  MUTUNGO_MIN_X,
  MUTUNGO_MIN_Z,
  MUTUNGO_POTHOLES,
  MUTUNGO_ROADS,
  MUTUNGO_VEG_PATCHES,
  MutungoBuildingDef,
  MutungoRoofTone,
  mutungoTerrainHeight,
  MutungoWallTone,
} from './mutungoLayout';
import { CityTextures, createSignboardTexture } from './textures';
import {
  BuildingCollider,
  InteriorTrigger,
  RepairZone,
  WalkInZone,
  WorldContext,
} from './world';

// ============================================================================
// MUTUNGO BUILD 001 — 3D Neighbourhood World (Terrain, Roads, Buildings, Veg)
// ============================================================================

const _skyMorning = new THREE.Color(0x8cd3f5);
const _skyNoon = new THREE.Color(0x5ebae8);
const _skySunset = new THREE.Color(0xe58657);
const _skyNight = new THREE.Color(0x0d1528);
const _skyCurrent = new THREE.Color();

const _sunDay = new THREE.Color(0xfff4d4);
const _sunSunset = new THREE.Color(0xffa45c);
const _sunMoon = new THREE.Color(0x9bb8ff);
const _sunCurrent = new THREE.Color();

const _hemiSkyDay = new THREE.Color(0xb8e2ff);
const _hemiSkyNight = new THREE.Color(0x283a66);
const _hemiGroundDay = new THREE.Color(0x7c4f35);
const _hemiGroundNight = new THREE.Color(0x161b29);

const ROOF_COLORS: Record<MutungoRoofTone, number> = {
  rust: 0x7e3d26,
  terracotta: 0x9f3f26,
  silver: 0x9aa3ad,
  green: 0x2e5f3f,
  cream: 0xc2b299,
  slate: 0x525b66,
};

const WALL_COLORS: Record<MutungoWallTone, number> = {
  cream: 0xebe0cc,
  ochre: 0xdfb882,
  terracotta: 0xd18666,
  brick: 0xa24d36,
  cinderblock: 0x9ca3af,
  faded_blue: 0x9db4c8,
  white: 0xf1f5f9,
};

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function addObbCollider(
  colliders: BuildingCollider[],
  cx: number,
  cz: number,
  w: number,
  d: number,
  yaw: number,
  height: number,
  minY = 0
): void {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const c = Math.abs(Math.cos(yaw));
  const s = Math.abs(Math.sin(yaw));
  const extX = hw * c + hd * s;
  const extZ = hw * s + hd * c;
  colliders.push({
    minX: cx - extX,
    maxX: cx + extX,
    minZ: cz - extZ,
    maxZ: cz + extZ,
    height,
    minY,
    cx,
    cz,
    halfW: hw,
    halfD: hd,
    yaw,
  });
}

function createRoadRibbonGeometry(
  points: [number, number][],
  width: number,
  yOffset: number
): THREE.BufferGeometry {
  // Subdivide segments every ~3.2m so ribbon follows terrain contours cleanly
  const sampled: [number, number, number][] = [];
  let accumDist = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[i + 1];
    const segLen = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.ceil(segLen / 3.2));
    for (let s = 0; s < steps; s++) {
      if (i > 0 && s === 0) continue;
      const t = s / steps;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      if (sampled.length > 0) {
        const prev = sampled[sampled.length - 1];
        accumDist += Math.hypot(x - prev[0], z - prev[1]);
      }
      sampled.push([x, z, accumDist]);
    }
  }
  const lastPt = points[points.length - 1];
  if (sampled.length > 0) {
    const prev = sampled[sampled.length - 1];
    accumDist += Math.hypot(lastPt[0] - prev[0], lastPt[1] - prev[1]);
  }
  sampled.push([lastPt[0], lastPt[1], accumDist]);

  const halfW = width * 0.5;
  const vertCount = sampled.length * 2;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let i = 0; i < sampled.length; i++) {
    const [x, z, dist] = sampled[i];
    const prev = sampled[Math.max(0, i - 1)];
    const next = sampled[Math.min(sampled.length - 1, i + 1)];
    let tx = next[0] - prev[0];
    let tz = next[1] - prev[1];
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen;
    tz /= tLen;
    // Right perpendicular
    const nx = -tz;
    const nz = tx;

    const lx = x - nx * halfW;
    const lz = z - nz * halfW;
    const rx = x + nx * halfW;
    const rz = z + nz * halfW;

    const ly = mutungoTerrainHeight(lx, lz) + yOffset;
    const ry = mutungoTerrainHeight(rx, rz) + yOffset;

    const vIdx = i * 2;
    positions[vIdx * 3] = lx;
    positions[vIdx * 3 + 1] = ly;
    positions[vIdx * 3 + 2] = lz;
    positions[(vIdx + 1) * 3] = rx;
    positions[(vIdx + 1) * 3 + 1] = ry;
    positions[(vIdx + 1) * 3 + 2] = rz;

    const vCoord = dist / 7.5;
    uvs[vIdx * 2] = 0;
    uvs[vIdx * 2 + 1] = vCoord;
    uvs[(vIdx + 1) * 2] = 1;
    uvs[(vIdx + 1) * 2 + 1] = vCoord;

    if (i < sampled.length - 1) {
      const a = vIdx;
      const b = vIdx + 1;
      const c = vIdx + 2;
      const d = vIdx + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createMutungoWorld(
  scene: THREE.Scene,
  textures: CityTextures,
  enableShadows: boolean,
  maxAnisotropy: number
): WorldContext {
  const root = new THREE.Group();
  scene.add(root);

  const colliders: BuildingCollider[] = [];
  const walkInZones: WalkInZone[] = [];
  const interiorTriggers: InteriorTrigger[] = [];
  const repairZones: RepairZone[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTex: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposableTex.push(t);
    return t;
  };

  const rand = seededRand(88103);

  // --------------------------------------------------------------------------
  // STAGE 1: LIGHTING, CONTOURED TERRAIN, DUSTY ROADS, POTHOLES & DRAINAGE
  // --------------------------------------------------------------------------
  const hemiLight = new THREE.HemisphereLight(0xb8e2ff, 0x7c4f35, 0.78);
  hemiLight.position.set(0, 80, 0);
  root.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff4d4, 1.62);
  sunLight.position.set(60, 85, 45);
  sunLight.castShadow = enableShadows;
  if (enableShadows) {
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    const d = 66;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 230;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.03;
  }
  root.add(sunLight);
  root.add(sunLight.target);

  scene.background = _skyCurrent.copy(_skySunset);
  scene.fog = new THREE.FogExp2(0xe58657, 0.0034);

  // Outer Kampala rolling hillside skirt so world never ends in empty void
  const outerGeo = trackGeo(new THREE.PlaneGeometry(1150, 1150));
  outerGeo.rotateX(-Math.PI / 2);
  const outerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b6a3b,
      roughness: 0.96,
      metalness: 0,
    })
  );
  const outerMesh = new THREE.Mesh(outerGeo, outerMat);
  outerMesh.position.set(0, -0.35, 0);
  root.add(outerMesh);

  // Main Mutungo contoured terrain mesh (336m x 284m)
  const terrainW = 336;
  const terrainD = 284;
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(terrainW, terrainD, 96, 80));
  terrainGeo.rotateX(-Math.PI / 2);

  const tPos = terrainGeo.attributes.position;
  const tColors = new Float32Array(tPos.count * 3);
  const _colEarth = new THREE.Color(0xc88d68);
  const _colGrass = new THREE.Color(0x6d934f);
  const _colDarkGully = new THREE.Color(0x52733e);
  const _colTmp = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i);
    const vz = tPos.getZ(i);
    const vy = mutungoTerrainHeight(vx, vz);
    tPos.setY(i, vy);

    // Blend green grass in drainage valleys & vegetation patches vs red-earth yards
    let greenWeight = 0.14;
    for (let p = 0; p < MUTUNGO_VEG_PATCHES.length; p++) {
      const vp = MUTUNGO_VEG_PATCHES[p];
      const d = Math.hypot(vx - vp.x, vz - vp.z);
      if (d < vp.radius * 1.15) {
        greenWeight = Math.max(greenWeight, 1 - d / (vp.radius * 1.15));
      }
    }
    const roadInfo = distToMutungoRoads(vx, vz);
    if (roadInfo.clearance < 2.2) {
      greenWeight *= 0.2;
    }
    _colTmp.copy(_colEarth).lerp(_colGrass, greenWeight);
    if (vy < 0.25 && greenWeight > 0.45) {
      _colTmp.lerp(_colDarkGully, 0.35);
    }
    tColors[i * 3] = _colTmp.r;
    tColors[i * 3 + 1] = _colTmp.g;
    tColors[i * 3 + 2] = _colTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.lateriteTerrain,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // Winding Road Network (Dusty Murram + Occasional Weathered Tarmac)
  const murramMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.murramRoad,
      roughness: 0.92,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const wornTarmacMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.wornTarmac,
      roughness: 0.84,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const roadShoulderMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x874e31,
      roughness: 0.96,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -0.5,
      polygonOffsetUnits: -0.5,
    })
  );

  for (const road of MUTUNGO_ROADS) {
    // Dusty wider road shoulder bed
    const shoulderGeo = trackGeo(createRoadRibbonGeometry(road.points, road.width + 1.5, 0.022));
    const shoulderMesh = new THREE.Mesh(shoulderGeo, roadShoulderMat);
    shoulderMesh.receiveShadow = true;
    root.add(shoulderMesh);

    // Main drivable road ribbon
    const roadGeo = trackGeo(
      createRoadRibbonGeometry(
        road.points,
        road.width,
        road.surface === 'tarmac_worn' ? 0.042 : 0.036
      )
    );
    const roadMesh = new THREE.Mesh(
      roadGeo,
      road.surface === 'tarmac_worn' ? wornTarmacMat : murramMat
    );
    roadMesh.receiveShadow = true;
    root.add(roadMesh);

    // Smooth circular junction pads at vertices so road intersections blend seamlessly
    const jMat = road.surface === 'tarmac_worn' ? wornTarmacMat : murramMat;
    const padGeo = trackGeo(new THREE.CircleGeometry(road.width * 0.54, 14));
    padGeo.rotateX(-Math.PI / 2);
    for (const [jx, jz] of road.points) {
      const pad = new THREE.Mesh(padGeo, jMat);
      pad.position.set(
        jx,
        mutungoTerrainHeight(jx, jz) + (road.surface === 'tarmac_worn' ? 0.044 : 0.038),
        jz
      );
      pad.receiveShadow = true;
      root.add(pad);
    }
  }

  // Drainage Channels & Roadside Culvert Bridges
  const drainBedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b352c,
      roughness: 0.95,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const culvertMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.85,
      metalness: 0.06,
    })
  );
  const unitBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));

  for (const dr of MUTUNGO_DRAINS) {
    const dGeo = trackGeo(createRoadRibbonGeometry(dr.points, dr.width, 0.028));
    const dMesh = new THREE.Mesh(dGeo, drainBedMat);
    dMesh.receiveShadow = true;
    root.add(dMesh);

    // Flat concrete culvert slab near midpoint for pedestrian/driveway crossing
    const mid = dr.points[Math.floor(dr.points.length * 0.5)];
    const prev = dr.points[Math.max(0, Math.floor(dr.points.length * 0.5) - 1)];
    const angle = Math.atan2(mid[0] - prev[0], mid[1] - prev[1]);
    const slab = new THREE.Mesh(unitBoxGeo, culvertMat);
    slab.position.set(mid[0], mutungoTerrainHeight(mid[0], mid[1]) + 0.06, mid[1]);
    slab.rotation.y = angle;
    slab.scale.set(dr.width + 0.6, 0.14, 2.6);
    slab.receiveShadow = true;
    root.add(slab);
  }

  // Potholes & Muddy Puddles along roads
  const potholeRimGeo = trackGeo(new THREE.CircleGeometry(1, 14));
  potholeRimGeo.rotateX(-Math.PI / 2);
  const potholeDryMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b2a19,
      roughness: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  const potholeWetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c3e2a,
      roughness: 0.14,
      metalness: 0.25,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  for (const ph of MUTUNGO_POTHOLES) {
    const hole = new THREE.Mesh(potholeRimGeo, ph.wet ? potholeWetMat : potholeDryMat);
    hole.position.set(ph.x, mutungoTerrainHeight(ph.x, ph.z) + 0.052, ph.z);
    hole.rotation.y = ph.yaw;
    hole.scale.set(ph.rx, 1, ph.rz);
    hole.receiveShadow = true;
    root.add(hole);
  }

  // --------------------------------------------------------------------------
  // STAGE 2: BUILDINGS, IRON-SHEET ROOFS, UNFINISHED STRUCTURES & COMPOUNDS
  // --------------------------------------------------------------------------
  const roofMats: Record<MutungoRoofTone, THREE.MeshStandardMaterial> = {
    rust: trackMat(
      new THREE.MeshStandardMaterial({
        color: ROOF_COLORS.rust,
        map: textures.corrugatedIron,
        roughness: 0.72,
        metalness: 0.28,
      })
    ),
    terracotta: trackMat(
      new THREE.MeshStandardMaterial({
        color: ROOF_COLORS.terracotta,
        map: textures.corrugatedIron,
        roughness: 0.58,
        metalness: 0.22,
      })
    ),
    silver: trackMat(
      new THREE.MeshStandardMaterial({
        color: ROOF_COLORS.silver,
        map: textures.corrugatedIron,
        roughness: 0.42,
        metalness: 0.62,
      })
    ),
    green: trackMat(
      new THREE.MeshStandardMaterial({
        color: ROOF_COLORS.green,
        map: textures.corrugatedIron,
        roughness: 0.52,
        metalness: 0.3,
      })
    ),
    cream: trackMat(
      new THREE.MeshStandardMaterial({
        color: ROOF_COLORS.cream,
        map: textures.corrugatedIron,
        roughness: 0.64,
        metalness: 0.22,
      })
    ),
    slate: trackMat(
      new THREE.MeshStandardMaterial({
        color: ROOF_COLORS.slate,
        map: textures.corrugatedIron,
        roughness: 0.6,
        metalness: 0.35,
      })
    ),
  };

  const wallMats: Record<MutungoWallTone, THREE.MeshStandardMaterial> = {
    cream: trackMat(
      new THREE.MeshStandardMaterial({
        color: WALL_COLORS.cream,
        map: textures.mutungoPlaster,
        roughness: 0.86,
        metalness: 0.02,
      })
    ),
    ochre: trackMat(
      new THREE.MeshStandardMaterial({
        color: WALL_COLORS.ochre,
        map: textures.mutungoPlaster,
        roughness: 0.88,
        metalness: 0.02,
      })
    ),
    terracotta: trackMat(
      new THREE.MeshStandardMaterial({
        color: WALL_COLORS.terracotta,
        map: textures.mutungoPlaster,
        roughness: 0.88,
        metalness: 0.02,
      })
    ),
    brick: trackMat(
      new THREE.MeshStandardMaterial({
        color: WALL_COLORS.brick,
        map: textures.cinderblockWall,
        roughness: 0.92,
        metalness: 0.02,
      })
    ),
    cinderblock: trackMat(
      new THREE.MeshStandardMaterial({
        color: WALL_COLORS.cinderblock,
        map: textures.cinderblockWall,
        roughness: 0.94,
        metalness: 0.02,
      })
    ),
    faded_blue: trackMat(
      new THREE.MeshStandardMaterial({
        color: WALL_COLORS.faded_blue,
        map: textures.mutungoPlaster,
        roughness: 0.85,
        metalness: 0.03,
      })
    ),
    white: trackMat(
      new THREE.MeshStandardMaterial({
        color: WALL_COLORS.white,
        map: textures.mutungoPlaster,
        roughness: 0.82,
        metalness: 0.03,
      })
    ),
  };

  const plinthMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c534a, roughness: 0.92, metalness: 0.04 })
  );
  const doorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4a2f1d, roughness: 0.78, metalness: 0.08 })
  );
  const windowLitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x263240,
      emissive: 0xffd78c,
      emissiveIntensity: 0.12,
      roughness: 0.3,
      metalness: 0.35,
    })
  );
  const concreteColMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c828a, roughness: 0.9, metalness: 0.05 })
  );
  const rebarMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b2d26, roughness: 0.65, metalness: 0.7 })
  );
  const tankMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.42, metalness: 0.15 })
  );

  // Unit Gable Roof Geometry (1x1x1 centered in X/Z, base at Y=0, apex at Y=1)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-0.5, 0);
  gableShape.lineTo(0.5, 0);
  gableShape.lineTo(0, 1);
  gableShape.closePath();
  const unitGableGeo = trackGeo(
    new THREE.ExtrudeGeometry(gableShape, { depth: 1, bevelEnabled: false })
  );
  unitGableGeo.translate(0, 0, -0.5);

  // Unit Mono-Pitch Wedge Roof Geometry
  const monoShape = new THREE.Shape();
  monoShape.moveTo(-0.5, 0);
  monoShape.lineTo(0.5, 0);
  monoShape.lineTo(0.5, 1);
  monoShape.closePath();
  const unitMonoGeo = trackGeo(
    new THREE.ExtrudeGeometry(monoShape, { depth: 1, bevelEnabled: false })
  );
  unitMonoGeo.translate(0, 0, -0.5);

  // Unit Hipped Pyramid Roof Geometry (square base 1x1 oriented axis-aligned, apex at Y=1)
  const unitHipGeo = trackGeo(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4));
  unitHipGeo.rotateY(Math.PI / 4);
  unitHipGeo.translate(0, 0.5, 0);

  // Helper: ensure building doesn't intrude into any drivable road corridor
  function adjustClearingForRoads(b: MutungoBuildingDef): { x: number; z: number; w: number; d: number } {
    let bx = b.x;
    let bz = b.z;
    let bw = b.w;
    let bd = b.d;
    const minNeeded = Math.min(bw, bd) * 0.48 + 0.55;
    const probe = distToMutungoRoads(bx, bz);
    if (probe.clearance < minNeeded) {
      const scale = Math.max(0.76, (probe.clearance + 0.3) / minNeeded);
      bw *= scale;
      bd *= scale;
    }
    return { x: bx, z: bz, w: bw, d: bd };
  }

  // Build every Mutungo building
  for (let i = 0; i < MUTUNGO_BUILDINGS.length; i++) {
    const rawB = MUTUNGO_BUILDINGS[i];
    const { x, z, w, d } = adjustClearingForRoads(rawB);
    const groundY = mutungoTerrainHeight(x, z);

    const bGroup = new THREE.Group();
    bGroup.position.set(x, groundY, z);
    bGroup.rotation.y = rawB.yaw;
    root.add(bGroup);

    if (rawB.kind === 'unfinished') {
      // Multi-part Unfinished Concrete Frame + Cinderblock Infill + Exposed Rebar
      const floors = rawB.h > 4.2 ? 2 : 1;
      const floorH = rawB.h / floors;

      // Ground foundation slab
      const slabGeo = unitBoxGeo;
      const baseSlab = new THREE.Mesh(slabGeo, concreteColMat);
      baseSlab.position.set(0, 0.16, 0);
      baseSlab.scale.set(w + 0.4, 0.32, d + 0.4);
      baseSlab.receiveShadow = true;
      bGroup.add(baseSlab);

      const colsX = w > 9 ? [-w * 0.46, 0, w * 0.46] : [-w * 0.44, w * 0.44];
      const colsZ = [-d * 0.44, d * 0.44];

      for (let f = 0; f < floors; f++) {
        const fy = 0.3 + f * floorH;
        // Concrete columns
        for (const cx of colsX) {
          for (const cz of colsZ) {
            const col = new THREE.Mesh(unitBoxGeo, concreteColMat);
            col.position.set(cx, fy + floorH * 0.5, cz);
            col.scale.set(0.32, floorH, 0.32);
            col.castShadow = enableShadows;
            bGroup.add(col);
          }
        }
        // Partial hollow cinderblock infill walls (waist-high / half-completed bays)
        const halfWallH = f === 0 ? floorH * 0.72 : floorH * 0.44;
        const backWall = new THREE.Mesh(unitBoxGeo, wallMats.cinderblock);
        backWall.position.set(0, fy + halfWallH * 0.5, -d * 0.44);
        backWall.scale.set(w * 0.92, halfWallH, 0.24);
        backWall.castShadow = enableShadows;
        bGroup.add(backWall);

        const sideWallL = new THREE.Mesh(unitBoxGeo, wallMats.cinderblock);
        sideWallL.position.set(-w * 0.46, fy + halfWallH * 0.5, 0);
        sideWallL.scale.set(0.24, halfWallH, d * 0.86);
        bGroup.add(sideWallL);

        const frontWaist = new THREE.Mesh(unitBoxGeo, wallMats.cinderblock);
        frontWaist.position.set(w * 0.18, fy + 0.55, d * 0.44);
        frontWaist.scale.set(w * 0.52, 1.1, 0.24);
        bGroup.add(frontWaist);

        // Floor slab / ring beam at top of first story
        if (f === 0) {
          const deck = new THREE.Mesh(unitBoxGeo, concreteColMat);
          deck.position.set(0, fy + floorH, 0);
          deck.scale.set(w + 0.25, 0.24, d + 0.25);
          deck.castShadow = enableShadows;
          deck.receiveShadow = true;
          bGroup.add(deck);
        }
      }

      // Exposed steel rebar rods protruding from top columns
      const topY = 0.3 + rawB.h;
      for (const cx of colsX) {
        for (const cz of colsZ) {
          const rod = new THREE.Mesh(unitBoxGeo, rebarMat);
          rod.position.set(cx, topY + 0.38, cz);
          rod.scale.set(0.08, 0.76, 0.08);
          bGroup.add(rod);
        }
      }

      addObbCollider(colliders, x, z, w + 0.2, d + 0.2, rawB.yaw, groundY + rawB.h + 0.4);
      continue;
    }

    // Standard House / Muzigo Rental / Compound House / Landmark Shop
    // 1. Foundation Plinth
    const plinth = new THREE.Mesh(unitBoxGeo, plinthMat);
    plinth.position.set(0, 0.18, 0);
    plinth.scale.set(w + 0.24, 0.36, d + 0.24);
    plinth.receiveShadow = true;
    bGroup.add(plinth);

    // 2. Main Walls
    const wall = new THREE.Mesh(unitBoxGeo, wallMats[rawB.wallTone]);
    wall.position.set(0, 0.25 + rawB.h * 0.5, 0);
    wall.scale.set(w, rawB.h, d);
    wall.castShadow = enableShadows;
    wall.receiveShadow = true;
    bGroup.add(wall);

    // 3. Doors & Windows (Muzigo rentals get 3-5 side-by-side doors along front!)
    const frontZ = d * 0.5 + 0.03;
    const backZ = -d * 0.5 - 0.03;
    const units = rawB.kind === 'rental' ? rawB.rentalUnits ?? 4 : 1;

    if (rawB.kind === 'rental') {
      // Narrow concrete veranda stoop in front of rental doors
      const stoop = new THREE.Mesh(unitBoxGeo, plinthMat);
      stoop.position.set(0, 0.14, d * 0.5 + 0.45);
      stoop.scale.set(w * 0.96, 0.28, 0.9);
      stoop.receiveShadow = true;
      bGroup.add(stoop);

      const step = w / units;
      for (let u = 0; u < units; u++) {
        const ux = -w * 0.5 + step * (u + 0.5);
        const door = new THREE.Mesh(unitBoxGeo, doorMat);
        door.position.set(ux - step * 0.16, 1.15, frontZ);
        door.scale.set(0.82, 1.9, 0.08);
        bGroup.add(door);

        const win = new THREE.Mesh(unitBoxGeo, windowLitMat);
        win.position.set(ux + step * 0.2, 1.55, frontZ);
        win.scale.set(0.75, 0.72, 0.08);
        bGroup.add(win);
      }
    } else {
      // Main Front Door + Windows
      const door = new THREE.Mesh(unitBoxGeo, doorMat);
      door.position.set(-w * 0.16, 1.2, frontZ);
      door.scale.set(rawB.kind === 'shop' ? 1.5 : 0.95, 2.0, 0.08);
      bGroup.add(door);

      for (const wx of [w * 0.22, -w * 0.36]) {
        if (Math.abs(wx) > w * 0.42) continue;
        const win = new THREE.Mesh(unitBoxGeo, windowLitMat);
        win.position.set(wx, 1.65, frontZ);
        win.scale.set(1.05, 0.85, 0.08);
        bGroup.add(win);
      }
      // Back window
      const bWin = new THREE.Mesh(unitBoxGeo, windowLitMat);
      bWin.position.set(0, 1.65, backZ);
      bWin.scale.set(1.15, 0.85, 0.08);
      bGroup.add(bWin);
    }

    // 4. 3D Corrugated Iron Roof (Gable / Hipped / Mono-pitch with overhanging eaves)
    const roofY = 0.25 + rawB.h;
    const roofMat = roofMats[rawB.roofTone];
    const overW = w + 0.75;
    const overD = d + 0.75;
    const roofH = Math.min(2.1, Math.max(0.85, Math.min(w, d) * 0.22));

    if (rawB.roofStyle === 'gable') {
      const roof = new THREE.Mesh(unitGableGeo, roofMat);
      // Orient ridge along longer axis
      if (w >= d) {
        roof.rotation.y = Math.PI * 0.5;
        roof.position.set(0, roofY, 0);
        roof.scale.set(overD, roofH, overW);
      } else {
        roof.position.set(0, roofY, 0);
        roof.scale.set(overW, roofH, overD);
      }
      roof.castShadow = enableShadows;
      roof.receiveShadow = true;
      bGroup.add(roof);
    } else if (rawB.roofStyle === 'hipped') {
      const roof = new THREE.Mesh(unitHipGeo, roofMat);
      roof.position.set(0, roofY, 0);
      roof.scale.set(overW, roofH * 1.15, overD);
      roof.castShadow = enableShadows;
      roof.receiveShadow = true;
      bGroup.add(roof);
    } else {
      // Mono-pitch roof sloping down toward front or rear
      const roof = new THREE.Mesh(unitMonoGeo, roofMat);
      roof.rotation.y = Math.PI * 0.5;
      roof.position.set(0, roofY, 0);
      roof.scale.set(overD, roofH * 0.75, overW);
      roof.castShadow = enableShadows;
      roof.receiveShadow = true;
      bGroup.add(roof);
    }

    // 5. Landmark Custom Architecture, Props, Signs & Interactive Zones
    if (rawB.landmarkId) {
      const lm = MUTUNGO_LANDMARKS.find((l) => l.id === rawB.landmarkId);
      if (lm) {
        let sub = 'MUTUNGO, KAMPALA';
        let bg = '#1e293b';
        let acc = '#f97316';
        if (lm.id === 'zizas_bar') {
          sub = 'BAR • NYAMA CHOMA • PORK JOINT';
          bg = '#29150b';
          acc = '#f97316';
        } else if (lm.id === 'tj_fitness') {
          sub = 'GYM • WEIGHTS • FITNESS STUDIO';
          bg = '#0b2919';
          acc = '#22c55e';
        } else if (lm.id === 'dans_place') {
          sub = 'LOUNGE • COLD DRINKS • MUTUNGO';
          bg = '#0f2537';
          acc = '#38bdf8';
        } else if (lm.id === 'kudin_agric') {
          sub = 'AGRO-VET • FARM TECH • SEEDS';
          bg = '#292209';
          acc = '#eab308';
        } else if (lm.id === 'st_anthony') {
          sub = 'PRIMARY SCHOOL • MUTUNGO';
          bg = '#2c0f14';
          acc = '#ef4444';
        } else if (lm.id === 'ssenyonjo_res') {
          sub = 'PRIVATE COMPOUND • MUTUNGO';
          bg = '#1f1628';
          acc = '#ec4899';
        }

        const signTex = trackTex(
          createSignboardTexture(lm.shortLabel.toUpperCase(), sub, bg, acc, maxAnisotropy)
        );
        const signMat = trackMat(
          new THREE.MeshBasicMaterial({ map: signTex })
        );
        const signBoard = new THREE.Mesh(unitBoxGeo, signMat);
        signBoard.position.set(0, rawB.h + 0.25, frontZ + 0.14);
        signBoard.scale.set(Math.min(w * 0.86, 6.2), 1.35, 0.12);
        bGroup.add(signBoard);

        // Specific landmark props
        if (lm.id === 'zizas_bar') {
          // Timber veranda overhang + posts
          const awning = new THREE.Mesh(unitBoxGeo, roofMats.rust);
          awning.position.set(0, 2.55, d * 0.5 + 1.5);
          awning.rotation.x = 0.12;
          awning.scale.set(w * 0.98, 0.12, 3.0);
          bGroup.add(awning);

          for (const px of [-w * 0.42, 0, w * 0.42]) {
            const post = new THREE.Mesh(unitBoxGeo, doorMat);
            post.position.set(px, 1.3, d * 0.5 + 2.75);
            post.scale.set(0.14, 2.5, 0.14);
            bGroup.add(post);
          }
          // Charcoal drum pork grill with glowing red embers
          const drumMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.7, metalness: 0.5 }));
          const grill = new THREE.Mesh(unitBoxGeo, drumMat);
          grill.position.set(w * 0.34, 0.65, d * 0.5 + 1.8);
          grill.scale.set(1.25, 0.85, 0.65);
          bGroup.add(grill);
          const emberMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf97316 }));
          const embers = new THREE.Mesh(unitBoxGeo, emberMat);
          embers.position.set(w * 0.34, 1.1, d * 0.5 + 1.8);
          embers.scale.set(1.05, 0.08, 0.48);
          bGroup.add(embers);

          // Outdoor plastic tables & stools
          const tableMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
          const stoolMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }));
          for (const tx of [-w * 0.28, -w * 0.04]) {
            const tbl = new THREE.Mesh(unitBoxGeo, tableMat);
            tbl.position.set(tx, 0.55, d * 0.5 + 1.65);
            tbl.scale.set(1.1, 0.72, 0.85);
            bGroup.add(tbl);
            const st = new THREE.Mesh(unitBoxGeo, stoolMat);
            st.position.set(tx, 0.26, d * 0.5 + 2.35);
            st.scale.set(0.45, 0.42, 0.45);
            bGroup.add(st);
          }

          // Interactive refreshment ring in front of Zizas Bar
          const sinY = Math.sin(rawB.yaw);
          const cosY = Math.cos(rawB.yaw);
          const tz = d * 0.5 + 4.2;
          const rx = x + sinY * tz;
          const rz = z + cosY * tz;
          const ringMat = trackMat(
            new THREE.MeshBasicMaterial({
              color: 0xf97316,
              transparent: true,
              opacity: 0.72,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          );
          const ringMesh = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.1, 1.5, 22)), ringMat);
          ringMesh.rotation.x = -Math.PI / 2;
          ringMesh.position.set(rx, mutungoTerrainHeight(rx, rz) + 0.09, rz);
          root.add(ringMesh);
          interiorTriggers.push({
            kind: 'cafe',
            x: rx,
            z: rz,
            radius: 2.5,
            cooldown: 0,
            ringMesh,
          });
          walkInZones.push({
            name: 'Zizas Bar & Pork Joint',
            kind: 'cafe',
            minX: rx - 4,
            maxX: rx + 4,
            minZ: rz - 4,
            maxZ: rz + 4,
            doorX: rx,
            doorZ: rz,
            color: '#f97316',
          });
        } else if (lm.id === 'tj_fitness') {
          // Gym awning + outdoor tire-flip prop + punching bag
          const awning = new THREE.Mesh(unitBoxGeo, roofMats.green);
          awning.position.set(0, 2.7, d * 0.5 + 1.2);
          awning.scale.set(w * 0.9, 0.14, 2.2);
          bGroup.add(awning);

          const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 }));
          const gymTire = new THREE.Mesh(
            trackGeo(new THREE.TorusGeometry(0.65, 0.24, 8, 16)),
            tireMat
          );
          gymTire.rotation.x = Math.PI * 0.5;
          gymTire.position.set(-w * 0.32, 0.28, d * 0.5 + 1.6);
          bGroup.add(gymTire);

          // Interactive stamina/health boost pad at TJ Dream of Fitness
          const sinY = Math.sin(rawB.yaw);
          const cosY = Math.cos(rawB.yaw);
          const tz = d * 0.5 + 3.4;
          const rx = x + sinY * tz;
          const rz = z + cosY * tz;
          const ringMat = trackMat(
            new THREE.MeshBasicMaterial({
              color: 0x22c55e,
              transparent: true,
              opacity: 0.72,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          );
          const ringMesh = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.1, 1.5, 22)), ringMat);
          ringMesh.rotation.x = -Math.PI / 2;
          ringMesh.position.set(rx, mutungoTerrainHeight(rx, rz) + 0.09, rz);
          root.add(ringMesh);
          interiorTriggers.push({
            kind: 'home',
            x: rx,
            z: rz,
            radius: 2.5,
            cooldown: 0,
            ringMesh,
          });
          walkInZones.push({
            name: 'TJ Dream of Fitness',
            kind: 'home',
            minX: rx - 4,
            maxX: rx + 4,
            minZ: rz - 4,
            maxZ: rz + 4,
            doorX: rx,
            doorZ: rz,
            color: '#22c55e',
          });
        } else if (lm.id === 'kudin_agric') {
          // Roadside grain/seedling sacks & shade veranda
          const sackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.9 }));
          for (let s = 0; s < 3; s++) {
            const sack = new THREE.Mesh(unitBoxGeo, sackMat);
            sack.position.set(-w * 0.28 + s * 0.85, 0.45, d * 0.5 + 0.65);
            sack.scale.set(0.65, 0.75, 0.55);
            bGroup.add(sack);
          }
          // Repair / Supply Pad at Kudin Agric
          const sinY = Math.sin(rawB.yaw);
          const cosY = Math.cos(rawB.yaw);
          const tz = d * 0.5 + 4.4;
          const rx = x + sinY * tz;
          const rz = z + cosY * tz;
          const padMat = trackMat(
            new THREE.MeshBasicMaterial({
              color: 0x10b981,
              transparent: true,
              opacity: 0.52,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          );
          const padMesh = new THREE.Mesh(trackGeo(new THREE.RingGeometry(2.1, 2.9, 24)), padMat);
          padMesh.rotation.x = -Math.PI / 2;
          padMesh.position.set(rx, mutungoTerrainHeight(rx, rz) + 0.09, rz);
          root.add(padMesh);
          repairZones.push({
            name: 'Kudin Roadside Garage',
            x: rx,
            z: rz,
            radius: 4.0,
            padMesh,
          });
        }
      }
    }

    addObbCollider(colliders, x, z, w, d, rawB.yaw, groundY + rawB.h + 0.4);
  }

  // Enclosed Residential Compounds (Walls + Gate Openings + Water Tanks)
  for (const comp of MUTUNGO_COMPOUNDS) {
    const gy = mutungoTerrainHeight(comp.x, comp.z);
    const cGroup = new THREE.Group();
    cGroup.position.set(comp.x, gy, comp.z);
    cGroup.rotation.y = comp.yaw;
    root.add(cGroup);

    const wallMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: comp.wallColor,
        map: textures.mutungoPlaster,
        roughness: 0.88,
      })
    );
    const gateMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: comp.gateColor,
        roughness: 0.45,
        metalness: 0.55,
      })
    );
    const wallH = 1.95;
    const wallT = 0.28;
    const gateGap = 4.6;

    const cosY = Math.cos(comp.yaw);
    const sinY = Math.sin(comp.yaw);

    const addSeg = (lx: number, lz: number, sw: number, sd: number) => {
      // Check segment midpoint against road clearance so compound fences never block roads
      const wx = comp.x + lx * cosY + lz * sinY;
      const wz = comp.z - lx * sinY + lz * cosY;
      if (distToMutungoRoads(wx, wz).clearance < 0.65) return;

      const m = new THREE.Mesh(unitBoxGeo, wallMat);
      m.position.set(lx, wallH * 0.5, lz);
      m.scale.set(sw, wallH, sd);
      m.castShadow = enableShadows;
      m.receiveShadow = true;
      cGroup.add(m);
      addObbCollider(colliders, wx, wz, sw, sd, comp.yaw, gy + wallH);
    };

    const sides: ('N' | 'S' | 'E' | 'W')[] = ['N', 'S', 'E', 'W'];
    for (const side of sides) {
      const isGate = side === comp.gateSide;
      if (side === 'N' || side === 'S') {
        const lz = side === 'N' ? -comp.d * 0.5 : comp.d * 0.5;
        if (!isGate) {
          addSeg(0, lz, comp.w, wallT);
        } else {
          const segW = Math.max(2, (comp.w - gateGap) * 0.5);
          addSeg(-comp.w * 0.5 + segW * 0.5, lz, segW, wallT);
          addSeg(comp.w * 0.5 - segW * 0.5, lz, segW, wallT);
          // Open steel double-swing gate leaves folded inward
          const leafL = new THREE.Mesh(unitBoxGeo, gateMat);
          leafL.position.set(-gateGap * 0.48, 0.95, lz + (side === 'N' ? 1.0 : -1.0));
          leafL.scale.set(0.12, 1.85, 2.0);
          cGroup.add(leafL);
          const leafR = new THREE.Mesh(unitBoxGeo, gateMat);
          leafR.position.set(gateGap * 0.48, 0.95, lz + (side === 'N' ? 1.0 : -1.0));
          leafR.scale.set(0.12, 1.85, 2.0);
          cGroup.add(leafR);
        }
      } else {
        const lx = side === 'W' ? -comp.w * 0.5 : comp.w * 0.5;
        if (!isGate) {
          addSeg(lx, 0, wallT, comp.d);
        } else {
          const segD = Math.max(2, (comp.d - gateGap) * 0.5);
          addSeg(lx, -comp.d * 0.5 + segD * 0.5, wallT, segD);
          addSeg(lx, comp.d * 0.5 - segD * 0.5, wallT, segD);
          const leafT = new THREE.Mesh(unitBoxGeo, gateMat);
          leafT.position.set(lx + (side === 'W' ? 1.0 : -1.0), 0.95, -gateGap * 0.48);
          leafT.scale.set(2.0, 1.85, 0.12);
          cGroup.add(leafT);
          const leafB = new THREE.Mesh(unitBoxGeo, gateMat);
          leafB.position.set(lx + (side === 'W' ? 1.0 : -1.0), 0.95, gateGap * 0.48);
          leafB.scale.set(2.0, 1.85, 0.12);
          cGroup.add(leafB);
        }
      }
    }

    // Elevated black Crestank water barrel on steel frame inside compound
    if (comp.hasWaterTank) {
      const stand = new THREE.Mesh(unitBoxGeo, concreteColMat);
      stand.position.set(-comp.w * 0.34, 1.15, -comp.d * 0.32);
      stand.scale.set(1.5, 2.3, 1.5);
      cGroup.add(stand);

      const tank = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.72, 0.72, 1.55, 12)),
        tankMat
      );
      tank.position.set(-comp.w * 0.34, 3.05, -comp.d * 0.32);
      tank.castShadow = enableShadows;
      cGroup.add(tank);
    }
  }

  // --------------------------------------------------------------------------
  // STAGE 3: INSTANCED VEGETATION (Banana/Matooke Groves & Mango Shade Trees)
  // --------------------------------------------------------------------------
  const bananaSpots: { x: number; z: number; scale: number; yaw: number }[] = [];
  const treeSpots: { x: number; z: number; scale: number; yaw: number }[] = [];

  for (const patch of MUTUNGO_VEG_PATCHES) {
    for (let k = 0; k < patch.count; k++) {
      const ang = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * patch.radius;
      const vx = patch.x + Math.cos(ang) * rad;
      const vz = patch.z + Math.sin(ang) * rad;
      // Keep roads clear!
      if (distToMutungoRoads(vx, vz).clearance < 1.35) continue;

      if (patch.kind === 'banana_grove' || (patch.kind === 'open_grass' && k % 2 === 0)) {
        bananaSpots.push({
          x: vx,
          z: vz,
          scale: 0.8 + rand() * 0.45,
          yaw: rand() * Math.PI * 2,
        });
      } else {
        treeSpots.push({
          x: vx,
          z: vz,
          scale: 0.85 + rand() * 0.48,
          yaw: rand() * Math.PI * 2,
        });
      }
    }
  }

  // Render Banana / Matooke Clumps (Stem + 3 broad tropical leaves via InstancedMesh)
  const dummy = new THREE.Object3D();
  if (bananaSpots.length > 0) {
    const bStemGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.17, 2.5, 6));
    const bStemMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c7c32, roughness: 0.9 }));
    const bLeafGeo = trackGeo(new THREE.BoxGeometry(0.68, 0.06, 2.1));
    bLeafGeo.translate(0, 0, 0.95);
    const bLeafMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4d8c34, roughness: 0.78 }));

    const bStems = new THREE.InstancedMesh(bStemGeo, bStemMat, bananaSpots.length);
    const bLeaves = new THREE.InstancedMesh(bLeafGeo, bLeafMat, bananaSpots.length * 4);
    bStems.castShadow = enableShadows;

    const _leafTint = new THREE.Color();
    bananaSpots.forEach((p, idx) => {
      const gy = mutungoTerrainHeight(p.x, p.z);
      dummy.position.set(p.x, gy + 1.25 * p.scale, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      bStems.setMatrixAt(idx, dummy.matrix);

      for (let f = 0; f < 4; f++) {
        const li = idx * 4 + f;
        dummy.position.set(p.x, gy + 2.35 * p.scale, p.z);
        dummy.rotation.set(0.32 + (f % 2) * 0.14, p.yaw + f * (Math.PI * 0.5) + 0.2, 0);
        dummy.scale.set(p.scale, p.scale, p.scale);
        dummy.updateMatrix();
        bLeaves.setMatrixAt(li, dummy.matrix);
        _leafTint.setHSL(0.27 + (rand() - 0.5) * 0.04, 0.48, 0.36 + (rand() - 0.5) * 0.08);
        bLeaves.setColorAt(li, _leafTint);
      }
    });
    bStems.instanceMatrix.needsUpdate = true;
    bLeaves.instanceMatrix.needsUpdate = true;
    if (bLeaves.instanceColor) bLeaves.instanceColor.needsUpdate = true;
    bStems.computeBoundingSphere();
    bLeaves.computeBoundingSphere();
    root.add(bStems, bLeaves);
  }

  // Render Broad Mango / Jackfruit Shade Trees (Trunk + Double Rounded Crown)
  if (treeSpots.length > 0) {
    const tTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.38, 3.6, 7));
    const tTrunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.92 }));
    const tCrownGeo = trackGeo(new THREE.DodecahedronGeometry(2.25, 1));
    const tCrownMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2e642d, roughness: 0.82 }));

    const tTrunks = new THREE.InstancedMesh(tTrunkGeo, tTrunkMat, treeSpots.length);
    const tCrowns = new THREE.InstancedMesh(tCrownGeo, tCrownMat, treeSpots.length * 2);
    tTrunks.castShadow = enableShadows;
    tCrowns.castShadow = enableShadows;

    const _crownTint = new THREE.Color();
    treeSpots.forEach((p, idx) => {
      const gy = mutungoTerrainHeight(p.x, p.z);
      dummy.position.set(p.x, gy + 1.8 * p.scale, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      tTrunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, gy + 4.3 * p.scale, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.scale * 1.15, p.scale * 0.78, p.scale * 1.12);
      dummy.updateMatrix();
      tCrowns.setMatrixAt(idx * 2, dummy.matrix);

      dummy.position.set(p.x + 0.7 * p.scale, gy + 3.8 * p.scale, p.z - 0.5 * p.scale);
      dummy.scale.set(p.scale * 0.85, p.scale * 0.65, p.scale * 0.85);
      dummy.updateMatrix();
      tCrowns.setMatrixAt(idx * 2 + 1, dummy.matrix);

      _crownTint.setHSL(0.31 + (rand() - 0.5) * 0.04, 0.42, 0.25 + (rand() - 0.5) * 0.07);
      tCrowns.setColorAt(idx * 2, _crownTint);
      tCrowns.setColorAt(idx * 2 + 1, _crownTint);
    });
    tTrunks.instanceMatrix.needsUpdate = true;
    tCrowns.instanceMatrix.needsUpdate = true;
    if (tCrowns.instanceColor) tCrowns.instanceColor.needsUpdate = true;
    tTrunks.computeBoundingSphere();
    tCrowns.computeBoundingSphere();
    root.add(tTrunks, tCrowns);
  }

  // --------------------------------------------------------------------------
  // STAGE 4: TIMBER UTILITY POLES, OVERHEAD WIRES, STREETLIGHTS & ROAD STALLS
  // --------------------------------------------------------------------------
  const poleSpots: { x: number; z: number; yaw: number; wireToNext: boolean }[] = [];
  for (const road of MUTUNGO_ROADS.slice(0, 8)) {
    for (let i = 0; i < road.points.length; i++) {
      const [px, pz] = road.points[i];
      const next = road.points[Math.min(road.points.length - 1, i + 1)];
      const prev = road.points[Math.max(0, i - 1)];
      const tx = next[0] - prev[0];
      const tz = next[1] - prev[1];
      const len = Math.hypot(tx, tz) || 1;
      const nx = -tz / len;
      const nz = tx / len;
      const ox = px + nx * (road.width * 0.5 + 0.85);
      const oz = pz + nz * (road.width * 0.5 + 0.85);
      if (distToMutungoRoads(ox, oz).clearance > 0.35) {
        poleSpots.push({
          x: ox,
          z: oz,
          yaw: Math.atan2(tx, tz),
          wireToNext: i < road.points.length - 1,
        });
      }
    }
  }

  const nightBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.15,
      roughness: 0.3,
    })
  );

  if (poleSpots.length > 0) {
    const uPoleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.15, 6.2, 6));
    const uPoleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.9 }));
    const uArmGeo = trackGeo(new THREE.BoxGeometry(1.1, 0.1, 0.1));
    const uBulbGeo = trackGeo(new THREE.SphereGeometry(0.24, 7, 7));

    const poles = new THREE.InstancedMesh(uPoleGeo, uPoleMat, poleSpots.length);
    const arms = new THREE.InstancedMesh(uArmGeo, uPoleMat, poleSpots.length);
    const bulbs = new THREE.InstancedMesh(uBulbGeo, nightBulbMat, poleSpots.length);
    poles.castShadow = enableShadows;

    const wireVerts: number[] = [];
    poleSpots.forEach((p, idx) => {
      const gy = mutungoTerrainHeight(p.x, p.z);
      dummy.position.set(p.x, gy + 3.1, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, gy + 5.95, p.z);
      dummy.updateMatrix();
      arms.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, gy + 5.72, p.z);
      dummy.updateMatrix();
      bulbs.setMatrixAt(idx, dummy.matrix);

      if (p.wireToNext && idx + 1 < poleSpots.length) {
        const nxt = poleSpots[idx + 1];
        const dist = Math.hypot(nxt.x - p.x, nxt.z - p.z);
        if (dist < 48) {
          const ny = mutungoTerrainHeight(nxt.x, nxt.z);
          const mx = (p.x + nxt.x) * 0.5;
          const mz = (p.z + nxt.z) * 0.5;
          const my = (gy + ny) * 0.5 + 5.4;
          wireVerts.push(p.x, gy + 5.9, p.z, mx, my, mz);
          wireVerts.push(mx, my, mz, nxt.x, ny + 5.9, nxt.z);
        }
      }
    });
    poles.instanceMatrix.needsUpdate = true;
    arms.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    poles.computeBoundingSphere();
    arms.computeBoundingSphere();
    bulbs.computeBoundingSphere();
    root.add(poles, arms, bulbs);

    if (wireVerts.length > 0) {
      const wireGeo = trackGeo(new THREE.BufferGeometry());
      wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wireVerts, 3));
      const wireMat = trackMat(new THREE.LineBasicMaterial({ color: 0x18181b }));
      root.add(new THREE.LineSegments(wireGeo, wireMat));
    }
  }

  // Roadside Stalls, Boda-Boda Shade Shelter & Jerrycan Stacks
  const stallSpots: { x: number; z: number; yaw: number; tarpHex: number }[] = [
    { x: 96, z: -22, yaw: -0.78, tarpHex: 0x0284c7 }, // Boda stage shelter near TJ junction
    { x: -16, z: 52, yaw: 0.0, tarpHex: 0xea580c }, // Roadside rolex / fruit stall
    { x: -64, z: -25, yaw: 0.45, tarpHex: 0x16a34a }, // Stall near Kudin Agric bend
    { x: 46, z: 42, yaw: -0.35, tarpHex: 0xeab308 }, // Stall on Lower Curved Rd
  ];
  for (const st of stallSpots) {
    const gy = mutungoTerrainHeight(st.x, st.z);
    const sg = new THREE.Group();
    sg.position.set(st.x, gy, st.z);
    sg.rotation.y = st.yaw;
    root.add(sg);

    const poleM = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c3f26, roughness: 0.9 }));
    for (const [px, pz] of [[-1.3, -0.9], [1.3, -0.9], [-1.3, 0.9], [1.3, 0.9]]) {
      const po = new THREE.Mesh(unitBoxGeo, poleM);
      po.position.set(px, 1.15, pz);
      po.scale.set(0.09, 2.3, 0.09);
      sg.add(po);
    }
    const tarpM = trackMat(new THREE.MeshStandardMaterial({ color: st.tarpHex, roughness: 0.72, side: THREE.DoubleSide }));
    const roof = new THREE.Mesh(unitBoxGeo, tarpM);
    roof.position.set(0, 2.32, 0);
    roof.rotation.x = 0.08;
    roof.scale.set(2.9, 0.08, 2.2);
    roof.castShadow = enableShadows;
    sg.add(roof);

    const counter = new THREE.Mesh(unitBoxGeo, poleM);
    counter.position.set(0, 0.55, 0);
    counter.scale.set(2.2, 0.85, 0.85);
    sg.add(counter);

    // Bright yellow water jerrycans beside stall
    const jcanMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.42 }));
    const jcan = new THREE.Mesh(unitBoxGeo, jcanMat);
    jcan.position.set(1.4, 0.32, 0.45);
    jcan.scale.set(0.32, 0.55, 0.24);
    sg.add(jcan);
  }

  // --------------------------------------------------------------------------
  // DAY/NIGHT CYCLE UPDATER
  // --------------------------------------------------------------------------
  const updateDayNight = (elapsedSec: number, playerX: number, playerZ: number) => {
    // Start in bright golden afternoon (~15:40, phase 0.65) so Mutungo colors pop immediately
    const cyclePhase = (0.65 + elapsedSec / DAY_CYCLE_SECONDS) % 1;
    const totalMinutes = Math.floor(cyclePhase * 24 * 60);
    const hours = Math.floor(totalMinutes / 60) % 24;
    const mins = totalMinutes % 60;
    const timeLabel = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;

    const sunElev = Math.sin((cyclePhase - 0.25) * Math.PI * 2);
    const nightFactor = THREE.MathUtils.clamp((-sunElev + 0.15) / 0.55, 0, 1);
    const isNight = nightFactor > 0.5;

    if (sunElev > 0.35) {
      const t = THREE.MathUtils.clamp((sunElev - 0.35) / 0.65, 0, 1);
      _skyCurrent.copy(_skyMorning).lerp(_skyNoon, t);
      _sunCurrent.copy(_sunDay);
    } else if (sunElev > -0.15) {
      const t = THREE.MathUtils.clamp((sunElev + 0.15) / 0.5, 0, 1);
      _skyCurrent.copy(_skySunset).lerp(_skyMorning, t);
      _sunCurrent.copy(_sunSunset).lerp(_sunDay, t);
    } else {
      const t = THREE.MathUtils.clamp((-sunElev - 0.15) / 0.45, 0, 1);
      _skyCurrent.copy(_skySunset).lerp(_skyNight, t);
      _sunCurrent.copy(_sunSunset).lerp(_sunMoon, t);
    }

    (scene.background as THREE.Color).copy(_skyCurrent);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(_skyCurrent);
      scene.fog.density = THREE.MathUtils.lerp(0.0028, 0.0046, nightFactor);
    }

    const sunAngle = (cyclePhase - 0.25) * Math.PI * 2;
    const sunY = Math.max(26, Math.abs(Math.sin(sunAngle)) * 88 + 22);
    const sunX = Math.cos(sunAngle) * 72;
    sunLight.position.set(playerX + sunX, sunY, playerZ + 40);
    sunLight.target.position.set(playerX, mutungoTerrainHeight(playerX, playerZ), playerZ);
    sunLight.color.copy(_sunCurrent);
    sunLight.intensity = THREE.MathUtils.lerp(1.68, 0.58, nightFactor);

    hemiLight.color.copy(_hemiSkyDay).lerp(_hemiSkyNight, nightFactor);
    hemiLight.groundColor.copy(_hemiGroundDay).lerp(_hemiGroundNight, nightFactor);
    hemiLight.intensity = THREE.MathUtils.lerp(0.8, 0.44, nightFactor);

    windowLitMat.emissiveIntensity = THREE.MathUtils.lerp(0.06, 1.25, nightFactor);
    nightBulbMat.emissiveIntensity = THREE.MathUtils.lerp(0.12, 2.5, nightFactor);

    return { isNight, nightFactor, timeLabel };
  };

  const dispose = () => {
    scene.remove(root);
    disposableGeos.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
    disposableTex.forEach((t) => t.dispose());
  };

  return {
    root,
    colliders,
    walkInZones,
    interiorTriggers,
    repairZones,
    sunLight,
    hemiLight,
    updateDayNight,
    dispose,
  };
}

export const MUTUNGO_BOUNDS = {
  minX: MUTUNGO_MIN_X,
  maxX: MUTUNGO_MAX_X,
  minZ: MUTUNGO_MIN_Z,
  maxZ: MUTUNGO_MAX_Z,
};
