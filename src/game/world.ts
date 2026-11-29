import * as THREE from 'three';
import {
  BLOCK_COORDS,
  BLOCK_SIZE,
  DAY_CYCLE_SECONDS,
  GRID_BLOCKS,
  ROAD_COORDS,
  SIDEWALK_HEIGHT,
} from './constants';
import { CityTextures } from './textures';

// ============================================================================
// WORLD MODULE — 8x8 City Blocks, Palm Park, Waterfront Marina, Day/Night Rig
// ============================================================================

export interface BuildingCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  minY?: number;
  cx?: number;
  cz?: number;
  halfW?: number;
  halfD?: number;
  yaw?: number;
}

export interface WalkInZone {
  name: string;
  kind: 'home' | 'store' | 'cafe';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  doorX: number;
  doorZ: number;
  color: string;
}

export interface InteriorTrigger {
  kind: 'home' | 'store' | 'cafe';
  x: number;
  z: number;
  radius: number;
  cooldown: number;
  ringMesh: THREE.Mesh;
}

export interface RepairZone {
  name: string;
  x: number;
  z: number;
  radius: number;
  padMesh: THREE.Mesh;
}

export interface WorldContext {
  root: THREE.Group;
  colliders: BuildingCollider[];
  walkInZones: WalkInZone[];
  interiorTriggers: InteriorTrigger[];
  repairZones: RepairZone[];
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  updateDayNight: (elapsedSec: number, playerX: number, playerZ: number) => {
    isNight: boolean;
    nightFactor: number;
    timeLabel: string;
  };
  dispose: () => void;
}

// Reusable colors for zero-GC sky/fog interpolation
const _skyMorning = new THREE.Color(0x87ceeb);
const _skyNoon = new THREE.Color(0x5ab8eb);
const _skySunset = new THREE.Color(0xe87b56);
const _skyNight = new THREE.Color(0x0b1224);
const _skyCurrent = new THREE.Color();

const _sunDay = new THREE.Color(0xfff4d6);
const _sunSunset = new THREE.Color(0xff9e5e);
const _sunMoon = new THREE.Color(0x9bb8ff);
const _sunCurrent = new THREE.Color();

const _hemiSkyDay = new THREE.Color(0xa7dbff);
const _hemiSkyNight = new THREE.Color(0x283a66);
const _hemiGroundDay = new THREE.Color(0x475569);
const _hemiGroundNight = new THREE.Color(0x0f172a);

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createCityWorld(
  scene: THREE.Scene,
  textures: CityTextures,
  enableShadows: boolean
): WorldContext {
  const root = new THREE.Group();
  scene.add(root);

  const colliders: BuildingCollider[] = [];
  const walkInZones: WalkInZone[] = [];
  const interiorTriggers: InteriorTrigger[] = [];
  const repairZones: RepairZone[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // --------------------------------------------------------------------------
  // 1. Lighting Rig (Key Sun/Moon + Hemisphere Fill + Horizon Fog)
  // --------------------------------------------------------------------------
  const hemiLight = new THREE.HemisphereLight(0xa7dbff, 0x475569, 0.72);
  hemiLight.position.set(0, 80, 0);
  root.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff4d6, 1.55);
  sunLight.position.set(60, 85, 45);
  sunLight.castShadow = enableShadows;
  if (enableShadows) {
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    const d = 62;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 220;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.03;
  }
  root.add(sunLight);
  root.add(sunLight.target);

  scene.background = _skyCurrent.copy(_skySunset);
  scene.fog = new THREE.FogExp2(0xe87b56, 0.0038);

  // --------------------------------------------------------------------------
  // 2. Base Asphalt City Deck (332m x 332m) + Extended Distant Ground & Ocean
  // --------------------------------------------------------------------------
  const cityAsphaltGeo = trackGeo(new THREE.PlaneGeometry(332, 332));
  cityAsphaltGeo.rotateX(-Math.PI / 2);
  const cityAsphaltMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.roadTile,
      roughness: 0.88,
      metalness: 0.05,
    })
  );
  // Road tile is 8x8 repeats across 320m (-160..+160); match 332m scale
  textures.roadTile.repeat.set(332 / 40, 332 / 40);
  textures.roadTile.offset.set(-6 / 40, -6 / 40);

  const cityGround = new THREE.Mesh(cityAsphaltGeo, cityAsphaltMat);
  cityGround.position.set(0, 0, 0);
  cityGround.receiveShadow = true;
  root.add(cityGround);

  // Distant hinterland ground north/west/east so city never floats in an empty void
  const outerGroundGeo = trackGeo(new THREE.PlaneGeometry(1100, 720));
  outerGroundGeo.rotateX(-Math.PI / 2);
  const outerGroundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x364152,
      roughness: 0.95,
      metalness: 0,
    })
  );
  const outerGround = new THREE.Mesh(outerGroundGeo, outerGroundMat);
  outerGround.position.set(0, -0.18, -190);
  root.add(outerGround);

  // Waterfront Marina Boardwalk along South edge (Z = 166..176)
  const boardwalkGeo = trackGeo(new THREE.BoxGeometry(344, 0.35, 11));
  const boardwalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.boardwalk,
      roughness: 0.78,
      metalness: 0.05,
    })
  );
  const boardwalk = new THREE.Mesh(boardwalkGeo, boardwalkMat);
  boardwalk.position.set(0, 0.05, 171.5);
  boardwalk.receiveShadow = true;
  root.add(boardwalk);

  // Marina Pier extending out over the water at X = 0, Z = 176..207
  const pierGeo = trackGeo(new THREE.BoxGeometry(16, 0.45, 32));
  const pier = new THREE.Mesh(pierGeo, boardwalkMat);
  pier.position.set(0, 0.08, 192);
  pier.receiveShadow = true;
  root.add(pier);

  // Pier wooden pilings
  const pilingGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 3.2, 8));
  const pilingMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c3f26, roughness: 0.9 })
  );
  const pilingMesh = new THREE.InstancedMesh(pilingGeo, pilingMat, 12);
  const dummy = new THREE.Object3D();
  let pIdx = 0;
  for (const px of [-7.4, 7.4]) {
    for (let pz = 178; pz <= 206; pz += 5.5) {
      if (pIdx >= 12) break;
      dummy.position.set(px, -0.6, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pilingMesh.setMatrixAt(pIdx++, dummy.matrix);
    }
  }
  pilingMesh.instanceMatrix.needsUpdate = true;
  pilingMesh.computeBoundingSphere();
  root.add(pilingMesh);

  // Animated Ocean Water Plane using onBeforeCompile on MeshStandardMaterial
  const oceanUniforms = { uTime: { value: 0 } };
  const oceanGeo = trackGeo(new THREE.PlaneGeometry(1200, 520, 48, 24));
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0e6e8c,
      roughness: 0.18,
      metalness: 0.55,
    })
  );
  oceanMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = oceanUniforms.uTime;
    shader.vertexShader =
      `uniform float uTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         transformed.y += sin(transformed.x * 0.09 + uTime * 1.4) * 0.16
                        + cos(transformed.z * 0.11 + uTime * 1.1) * 0.12;`
      );
  };
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.set(0, -1.1, 425);
  root.add(ocean);

  // --------------------------------------------------------------------------
  // 3. Instanced Sidewalks (64 city blocks) + Palm Park + Buildings
  // --------------------------------------------------------------------------
  const sidewalkGeo = trackGeo(new THREE.BoxGeometry(BLOCK_SIZE, SIDEWALK_HEIGHT, BLOCK_SIZE));
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.sidewalk,
      roughness: 0.85,
      metalness: 0.04,
    })
  );
  const sidewalkInstances = new THREE.InstancedMesh(
    sidewalkGeo,
    sidewalkMat,
    GRID_BLOCKS * GRID_BLOCKS
  );
  sidewalkInstances.receiveShadow = true;

  let swIdx = 0;
  for (let bx = 0; bx < GRID_BLOCKS; bx++) {
    for (let bz = 0; bz < GRID_BLOCKS; bz++) {
      dummy.position.set(BLOCK_COORDS[bx], SIDEWALK_HEIGHT * 0.5, BLOCK_COORDS[bz]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      sidewalkInstances.setMatrixAt(swIdx++, dummy.matrix);
    }
  }
  sidewalkInstances.instanceMatrix.needsUpdate = true;
  sidewalkInstances.computeBoundingSphere();
  root.add(sidewalkInstances);

  // Building Materials (3 architectural facade themes with night emissive windows!)
  const buildingMats = textures.buildingFacades.map((facadeTex, idx) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        map: facadeTex,
        emissiveMap: textures.buildingEmissives[idx],
        emissive: new THREE.Color(0xffe7a3),
        emissiveIntensity: 0.15,
        roughness: 0.72,
        metalness: 0.12,
      })
    )
  );
  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.85,
      metalness: 0.15,
    })
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.5,
      metalness: 0.45,
    })
  );
  const parkGrassMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.grass,
      roughness: 0.92,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Shared unit geometries for buildings (scaled per building to keep geometry count minimal)
  const unitBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const palmPositions: { x: number; z: number; scale: number }[] = [];
  const rand = seededRand(4219);

  for (let bx = 0; bx < GRID_BLOCKS; bx++) {
    for (let bz = 0; bz < GRID_BLOCKS; bz++) {
      const cx = BLOCK_COORDS[bx];
      const cz = BLOCK_COORDS[bz];

      // Palm Park blocks: (3,3) and (4,3)
      const isPark = (bx === 3 && bz === 3) || (bx === 4 && bz === 3);
      if (isPark) {
        const lawnGeo = trackGeo(new THREE.PlaneGeometry(23, 23));
        lawnGeo.rotateX(-Math.PI / 2);
        const lawn = new THREE.Mesh(lawnGeo, parkGrassMat);
        lawn.position.set(cx, SIDEWALK_HEIGHT + 0.02, cz);
        lawn.receiveShadow = true;
        root.add(lawn);

        // Stone Fountain in block (3,3)
        if (bx === 3) {
          const basinGeo = trackGeo(new THREE.CylinderGeometry(3.6, 4.0, 0.75, 16));
          const basin = new THREE.Mesh(basinGeo, roofMat);
          basin.position.set(cx, SIDEWALK_HEIGHT + 0.375, cz);
          const waterPoolGeo = trackGeo(new THREE.CylinderGeometry(3.1, 3.1, 0.8, 16));
          const waterPool = new THREE.Mesh(waterPoolGeo, oceanMat);
          waterPool.position.set(cx, SIDEWALK_HEIGHT + 0.4, cz);
          const spire = new THREE.Mesh(
            trackGeo(new THREE.CylinderGeometry(0.45, 0.7, 2.2, 10)),
            roofMat
          );
          spire.position.set(cx, SIDEWALK_HEIGHT + 1.1, cz);
          root.add(basin, waterPool, spire);
          colliders.push({
            minX: cx - 3.8,
            maxX: cx + 3.8,
            minZ: cz - 3.8,
            maxZ: cz + 3.8,
            height: 2.5,
          });
        } else {
          // Pavilion gazebo in block (4,3)
          const pav = new THREE.Mesh(
            trackGeo(new THREE.CylinderGeometry(3.4, 3.6, 0.3, 8)),
            roofMat
          );
          pav.position.set(cx, SIDEWALK_HEIGHT + 0.15, cz);
          const pavRoof = new THREE.Mesh(
            trackGeo(new THREE.ConeGeometry(3.8, 1.8, 8)),
            accentMat
          );
          pavRoof.position.set(cx, SIDEWALK_HEIGHT + 3.6, cz);
          root.add(pav, pavRoof);
        }

        // Corners of park get lush palm trees
        for (const ox of [-8.5, 8.5]) {
          for (const oz of [-8.5, 8.5]) {
            palmPositions.push({
              x: cx + ox,
              z: cz + oz,
              scale: 0.9 + rand() * 0.35,
            });
          }
        }
        continue;
      }

      // ----------------------------------------------------------------------
      // Solara Auto Repair Drive-Through Bay: Block (3, 5) -> (-20, 60)
      // ----------------------------------------------------------------------
      if (bx === 3 && bz === 5) {
        const shopMat = trackMat(
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.72, metalness: 0.1 })
        );
        const emeraldTrim = trackMat(
          new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.38, metalness: 0.25 })
        );
        const steelMat = trackMat(
          new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.65 })
        );

        // North workshop office building (leaves wide South/East/West drive-through bay clear!)
        const shopW = 20;
        const shopD = 7;
        const shopH = 5.4;
        const shopZ = cz - 8.2;
        const shopMesh = new THREE.Mesh(unitBoxGeo, shopMat);
        shopMesh.position.set(cx, SIDEWALK_HEIGHT + shopH * 0.5, shopZ);
        shopMesh.scale.set(shopW, shopH, shopD);
        shopMesh.castShadow = enableShadows;
        shopMesh.receiveShadow = true;
        root.add(shopMesh);
        colliders.push({
          minX: cx - shopW * 0.5,
          maxX: cx + shopW * 0.5,
          minZ: shopZ - shopD * 0.5,
          maxZ: shopZ + shopD * 0.5,
          height: SIDEWALK_HEIGHT + shopH,
        });

        // Emerald signage strip on workshop
        const signMesh = new THREE.Mesh(
          unitBoxGeo,
          trackMat(new THREE.MeshBasicMaterial({ color: 0x10b981 }))
        );
        signMesh.position.set(cx, SIDEWALK_HEIGHT + 4.3, shopZ + shopD * 0.5 + 0.12);
        signMesh.scale.set(12, 0.55, 0.16);
        root.add(signMesh);

        // Canopy Roof (elevated high so vehicles pass freely underneath)
        const bayZ = cz + 3.0;
        const canopy = new THREE.Mesh(unitBoxGeo, steelMat);
        canopy.position.set(cx, SIDEWALK_HEIGHT + 4.8, bayZ);
        canopy.scale.set(15.5, 0.45, 11.5);
        canopy.castShadow = enableShadows;
        root.add(canopy);
        colliders.push({
          minX: cx - 7.75,
          maxX: cx + 7.75,
          minZ: bayZ - 5.75,
          maxZ: bayZ + 5.75,
          minY: SIDEWALK_HEIGHT + 4.55,
          height: SIDEWALK_HEIGHT + 5.05,
        });

        const canopyTrim = new THREE.Mesh(unitBoxGeo, emeraldTrim);
        canopyTrim.position.set(cx, SIDEWALK_HEIGHT + 4.82, bayZ + 5.78);
        canopyTrim.scale.set(15.6, 0.48, 0.18);
        root.add(canopyTrim);

        // 4 Canopy Support Columns at outer corners
        for (const [px, pz] of [
          [cx - 7.1, bayZ - 5.0],
          [cx + 7.1, bayZ - 5.0],
          [cx - 7.1, bayZ + 5.0],
          [cx + 7.1, bayZ + 5.0],
        ]) {
          const col = new THREE.Mesh(unitBoxGeo, steelMat);
          col.position.set(px, SIDEWALK_HEIGHT + 2.3, pz);
          col.scale.set(0.55, 4.6, 0.55);
          root.add(col);
          colliders.push({
            minX: px - 0.35,
            maxX: px + 0.35,
            minZ: pz - 0.35,
            maxZ: pz + 0.35,
            height: SIDEWALK_HEIGHT + 4.6,
          });
        }

        // Red Tool Chest & Tire Stacks next to workshop wall
        const toolChest = new THREE.Mesh(
          unitBoxGeo,
          trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }))
        );
        toolChest.position.set(cx - 5.2, SIDEWALK_HEIGHT + 0.75, shopZ + shopD * 0.5 + 0.8);
        toolChest.scale.set(2.2, 1.5, 0.9);
        root.add(toolChest);

        // Glowing Emerald Drive-In Repair Pad
        const padMat = trackMat(
          new THREE.MeshBasicMaterial({
            color: 0x10b981,
            transparent: true,
            opacity: 0.48,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        const padMesh = new THREE.Mesh(trackGeo(new THREE.RingGeometry(2.6, 3.6, 28)), padMat);
        padMesh.rotation.x = -Math.PI / 2;
        padMesh.position.set(cx, SIDEWALK_HEIGHT + 0.05, bayZ);
        root.add(padMesh);

        repairZones.push({
          name: 'Solara Auto Repair',
          x: cx,
          z: bayZ,
          radius: 4.8,
          padMesh,
        });
        continue;
      }

      // ----------------------------------------------------------------------
      // Seamless Walk-In Buildings:
      // 1) Marco's House (2, 6) -> (-60, 100)
      // 2) Midtown 24/7 Corner Store (5, 4) -> (60, 20)
      // 3) Waterfront Breeze Cafe (4, 7) -> (20, 140)
      // ----------------------------------------------------------------------
      const isHome = bx === 2 && bz === 6;
      const isStore = bx === 5 && bz === 4;
      const isCafe = bx === 4 && bz === 7;

      if (isHome || isStore || isCafe) {
        const wallH = 4.0;
        const wallT = 0.6;
        const bw = isHome ? 16 : 18;
        const bd = isStore ? 16 : 14;
        const minX = cx - bw * 0.5;
        const maxX = cx + bw * 0.5;
        const minZ = cz - bd * 0.5;
        const maxZ = cz + bd * 0.5;

        const extColor = isHome ? 0xf5ebe0 : isStore ? 0xe2e8f0 : 0xfde68a;
        const trimColor = isHome ? 0xf97316 : isStore ? 0x0ea5e9 : 0xec4899;
        const floorColor = isHome ? 0xc89f72 : isStore ? 0xdbeafe : 0xc2785c;

        const wallMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: extColor,
            roughness: 0.78,
            metalness: 0.05,
          })
        );
        const trimMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: trimColor,
            roughness: 0.45,
            metalness: 0.2,
          })
        );
        const floorMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: floorColor,
            roughness: 0.82,
            metalness: 0.05,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
          })
        );

        const addWall = (wx: number, wz: number, ww: number, wd: number, wy = SIDEWALK_HEIGHT, wh = wallH) => {
          const m = new THREE.Mesh(unitBoxGeo, wallMat);
          m.position.set(wx, wy + wh * 0.5, wz);
          m.scale.set(ww, wh, wd);
          m.castShadow = enableShadows;
          m.receiveShadow = true;
          root.add(m);
          colliders.push({
            minX: wx - ww * 0.5,
            maxX: wx + ww * 0.5,
            minZ: wz - wd * 0.5,
            maxZ: wz + wd * 0.5,
            minY: wy,
            height: wy + wh,
          });
        };

        // Interior Floor
        const floorPlane = new THREE.Mesh(
          trackGeo(new THREE.PlaneGeometry(bw - 0.6, bd - 0.6)),
          floorMat
        );
        floorPlane.rotation.x = -Math.PI / 2;
        floorPlane.position.set(cx, SIDEWALK_HEIGHT + 0.025, cz);
        floorPlane.receiveShadow = true;
        root.add(floorPlane);

        // Build 4 Perimeter Walls (leaving wide doorway gap on front side)
        if (isStore) {
          // Store doorway faces West (-X)
          const doorHalf = 2.3;
          addWall(cx, minZ + wallT * 0.5, bw, wallT); // North
          addWall(cx, maxZ - wallT * 0.5, bw, wallT); // South
          addWall(maxX - wallT * 0.5, cz, wallT, bd); // East
          const segLen = (bd - doorHalf * 2) * 0.5;
          addWall(minX + wallT * 0.5, minZ + segLen * 0.5, wallT, segLen); // West-North
          addWall(minX + wallT * 0.5, maxZ - segLen * 0.5, wallT, segLen); // West-South
          // Awning & Glowing Store Sign
          const awning = new THREE.Mesh(unitBoxGeo, trimMat);
          awning.position.set(minX - 0.9, SIDEWALK_HEIGHT + 3.4, cz);
          awning.scale.set(1.8, 0.25, 7.2);
          root.add(awning);
        } else {
          // Home & Cafe doorways face South (+Z)
          const doorHalf = isCafe ? 2.4 : 2.0;
          addWall(cx, minZ + wallT * 0.5, bw, wallT); // North
          addWall(minX + wallT * 0.5, cz, wallT, bd); // West
          addWall(maxX - wallT * 0.5, cz, wallT, bd); // East
          const segLen = (bw - doorHalf * 2) * 0.5;
          addWall(minX + segLen * 0.5, maxZ - wallT * 0.5, segLen, wallT); // South-West
          addWall(maxX - segLen * 0.5, maxZ - wallT * 0.5, segLen, wallT); // South-East
          // Front porch awning
          const awning = new THREE.Mesh(unitBoxGeo, trimMat);
          awning.position.set(cx, SIDEWALK_HEIGHT + 3.35, maxZ + 0.95);
          awning.scale.set(isCafe ? 8.2 : 5.4, 0.24, 1.9);
          root.add(awning);
        }

        // Upper Roof / 2nd Story Block (minY = 4.16 so player walks underneath freely!)
        const upperH = isHome ? 3.0 : isCafe ? 2.6 : 4.2;
        const upper = new THREE.Mesh(unitBoxGeo, buildingMats[isHome ? 2 : isStore ? 1 : 0]);
        upper.position.set(cx, SIDEWALK_HEIGHT + wallH + upperH * 0.5, cz);
        upper.scale.set(bw, upperH, bd);
        upper.castShadow = enableShadows;
        upper.receiveShadow = true;
        root.add(upper);
        colliders.push({
          minX,
          maxX,
          minZ,
          maxZ,
          minY: SIDEWALK_HEIGHT + wallH,
          height: SIDEWALK_HEIGHT + wallH + upperH,
        });

        // Roof cap
        const cap = new THREE.Mesh(unitBoxGeo, roofMat);
        cap.position.set(cx, SIDEWALK_HEIGHT + wallH + upperH + 0.2, cz);
        cap.scale.set(bw + 0.4, 0.4, bd + 0.4);
        root.add(cap);

        // Interior warm ceiling light panel + exterior doorway glow strip
        const ceilingGlowMat = trackMat(
          new THREE.MeshBasicMaterial({
            color: 0xfff7ed,
          })
        );
        const ceilingPanel = new THREE.Mesh(unitBoxGeo, ceilingGlowMat);
        ceilingPanel.position.set(cx, SIDEWALK_HEIGHT + wallH - 0.05, cz);
        ceilingPanel.scale.set(bw * 0.48, 0.08, bd * 0.48);
        root.add(ceilingPanel);

        const neonSignMat = trackMat(
          new THREE.MeshBasicMaterial({
            color: trimColor,
          })
        );
        const neonBar = new THREE.Mesh(unitBoxGeo, neonSignMat);
        if (isStore) {
          neonBar.position.set(minX - 1.75, SIDEWALK_HEIGHT + 3.45, cz);
          neonBar.scale.set(0.12, 0.26, 6.4);
        } else {
          neonBar.position.set(cx, SIDEWALK_HEIGHT + 3.4, maxZ + 1.85);
          neonBar.scale.set(isCafe ? 7.4 : 4.6, 0.24, 0.12);
        }
        root.add(neonBar);

        // Helper for interior furniture props
        const addProp = (
          px: number,
          py: number,
          pz: number,
          pw: number,
          ph: number,
          pd: number,
          colHex: number,
          withCollider = false
        ) => {
          const mat = trackMat(new THREE.MeshStandardMaterial({ color: colHex, roughness: 0.72 }));
          const m = new THREE.Mesh(unitBoxGeo, mat);
          m.position.set(px, SIDEWALK_HEIGHT + py + ph * 0.5, pz);
          m.scale.set(pw, ph, pd);
          root.add(m);
          if (withCollider) {
            colliders.push({
              minX: px - pw * 0.5,
              maxX: px + pw * 0.5,
              minZ: pz - pd * 0.5,
              maxZ: pz + pd * 0.5,
              height: SIDEWALK_HEIGHT + py + ph,
            });
          }
        };

        // Trigger Ring Helper
        const addTrigger = (kind: 'home' | 'store' | 'cafe', tx: number, tz: number, hex: number) => {
          const rMat = trackMat(
            new THREE.MeshBasicMaterial({
              color: hex,
              transparent: true,
              opacity: 0.78,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          );
          const ring = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.95, 1.3, 20)), rMat);
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(tx, SIDEWALK_HEIGHT + 0.05, tz);
          root.add(ring);
          interiorTriggers.push({ kind, x: tx, z: tz, radius: 2.3, cooldown: 0, ringMesh: ring });
        };

        if (isHome) {
          // Bed (NW corner)
          addProp(cx - 4.6, 0, cz - 3.6, 2.4, 0.48, 3.2, 0x7c5338, true);
          addProp(cx - 4.6, 0.48, cz - 3.3, 2.2, 0.25, 2.6, 0xf97316, false);
          addProp(cx - 4.6, 0.73, cz - 4.3, 1.8, 0.18, 0.6, 0xf8fafc, false);
          // Sofa + Coffee Table + Rug + TV
          addProp(cx + 3.8, 0, cz - 2.6, 3.2, 0.72, 1.2, 0x334155, true);
          addProp(cx + 3.8, 0, cz + 0.2, 1.8, 0.42, 1.0, 0x92400e, true);
          addProp(cx + 3.8, 0.9, cz + 3.6, 2.2, 1.2, 0.16, 0x0f172a, false);
          addProp(cx + 3.8, 0, cz + 3.6, 2.6, 0.8, 0.7, 0x475569, true);
          addTrigger('home', cx - 2.2, cz - 2.6, 0x38bdf8);
          walkInZones.push({
            name: "Marco's House",
            kind: 'home',
            minX,
            maxX,
            minZ,
            maxZ,
            doorX: cx,
            doorZ: maxZ,
            color: '#38bdf8',
          });
        } else if (isStore) {
          // 2 Convenience Aisles + Colorful Goods
          for (const az of [cz - 3.6, cz + 3.6]) {
            addProp(cx - 1.4, 0, az, 6.4, 1.85, 1.1, 0x475569, true);
            addProp(cx - 2.6, 1.85, az, 1.4, 0.35, 0.7, 0xef4444, false);
            addProp(cx - 0.4, 1.85, az, 1.4, 0.35, 0.7, 0x22c55e, false);
            addProp(cx + 1.4, 1.85, az, 1.1, 0.35, 0.7, 0xfacc15, false);
          }
          // Checkout Counter + Register + Medkit Display
          addProp(cx + 6.2, 0, cz, 1.4, 1.05, 6.2, 0x0284c7, true);
          addProp(cx + 6.2, 1.05, cz - 1.2, 0.7, 0.42, 0.7, 0x1e293b, false); // cash register
          addProp(cx + 6.2, 1.05, cz + 1.2, 0.65, 0.45, 0.65, 0xf8fafc, false); // medkit box
          addProp(cx + 6.2, 1.5, cz + 1.2, 0.4, 0.08, 0.4, 0xef4444, false);
          addTrigger('store', cx + 4.3, cz, 0x22c55e);
          walkInZones.push({
            name: 'Midtown 24/7 Mart',
            kind: 'store',
            minX,
            maxX,
            minZ,
            maxZ,
            doorX: minX,
            doorZ: cz,
            color: '#22c55e',
          });
        } else if (isCafe) {
          // Espresso Bar Counter along North Wall
          addProp(cx, 0, cz - 4.4, 8.6, 1.05, 1.4, 0x7c2d12, true);
          addProp(cx - 2.0, 1.05, cz - 4.4, 1.1, 0.65, 0.8, 0xd4d4d8, false); // espresso machine
          addProp(cx + 1.8, 1.05, cz - 4.4, 1.6, 0.55, 0.8, 0xfef3c7, false); // pastry case
          // Bistro Tables
          for (const [tx, tz] of [
            [cx - 5.2, cz + 1.2],
            [cx + 5.2, cz + 1.2],
            [cx + 5.2, cz - 1.8],
          ]) {
            addProp(tx, 0, tz, 1.2, 0.78, 1.2, 0xf8fafc, true);
          }
          addTrigger('cafe', cx, cz - 2.4, 0xf59e0b);
          walkInZones.push({
            name: 'Waterfront Breeze Cafe',
            kind: 'cafe',
            minX,
            maxX,
            minZ,
            maxZ,
            doorX: cx,
            doorZ: maxZ,
            color: '#f59e0b',
          });
        }

        // Palm trees flanking House & Cafe
        if (isHome || isCafe) {
          palmPositions.push({ x: cx - 10.5, z: maxZ + 1.6, scale: 0.92 });
          palmPositions.push({ x: cx + 10.5, z: maxZ + 1.6, scale: 0.92 });
        }
        continue;
      }

      // Downtown tall district vs Midtown vs Waterfront low-rise
      const isDowntown = bx >= 1 && bx <= 5 && bz >= 1 && bz <= 2;
      const isWaterfront = bz === 7;

      // Subdivide some blocks into 2 buildings or 1 large tower for silhouette variety
      const splitBlock = !isDowntown && rand() > 0.45;

      if (splitBlock) {
        const subOffsets = rand() > 0.5 ? [[-5.6, 0], [5.6, 0]] : [[0, -5.6], [0, 5.6]];
        const subW = subOffsets[0][0] !== 0 ? 9.5 : 20.5;
        const subD = subOffsets[0][1] !== 0 ? 9.5 : 20.5;

        for (const [ox, oz] of subOffsets) {
          const h = isWaterfront
            ? 6 + rand() * 6
            : 9 + rand() * 11;
          const themeIdx = Math.floor(rand() * buildingMats.length);
          const bMesh = new THREE.Mesh(unitBoxGeo, buildingMats[themeIdx]);
          bMesh.position.set(cx + ox, SIDEWALK_HEIGHT + h * 0.5, cz + oz);
          bMesh.scale.set(subW, h, subD);
          bMesh.castShadow = enableShadows;
          bMesh.receiveShadow = true;
          root.add(bMesh);

          // Rooftop cap + HVAC box
          const cap = new THREE.Mesh(unitBoxGeo, roofMat);
          cap.position.set(cx + ox, SIDEWALK_HEIGHT + h + 0.2, cz + oz);
          cap.scale.set(subW * 0.96, 0.4, subD * 0.96);
          root.add(cap);

          const hvac = new THREE.Mesh(unitBoxGeo, accentMat);
          hvac.position.set(
            cx + ox + (rand() - 0.5) * 3,
            SIDEWALK_HEIGHT + h + 0.9,
            cz + oz + (rand() - 0.5) * 3
          );
          hvac.scale.set(2.4, 1.1, 2.2);
          root.add(hvac);

          colliders.push({
            minX: cx + ox - subW * 0.5,
            maxX: cx + ox + subW * 0.5,
            minZ: cz + oz - subD * 0.5,
            maxZ: cz + oz + subD * 0.5,
            height: h + SIDEWALK_HEIGHT,
          });
        }
      } else {
        const bw = 19 + rand() * 3.2;
        const bd = 19 + rand() * 3.2;
        const h = isDowntown
          ? 24 + rand() * 18
          : isWaterfront
          ? 7 + rand() * 6
          : 12 + rand() * 12;
        const themeIdx = Math.floor(rand() * buildingMats.length);

        const bMesh = new THREE.Mesh(unitBoxGeo, buildingMats[themeIdx]);
        bMesh.position.set(cx, SIDEWALK_HEIGHT + h * 0.5, cz);
        bMesh.scale.set(bw, h, bd);
        bMesh.castShadow = enableShadows;
        bMesh.receiveShadow = true;
        root.add(bMesh);

        // Stepped penthouse / crown on taller buildings
        const crownW = bw * 0.68;
        const crownD = bd * 0.68;
        const crownH = isDowntown ? 3.5 + rand() * 3 : 1.6;
        const crown = new THREE.Mesh(unitBoxGeo, roofMat);
        crown.position.set(cx, SIDEWALK_HEIGHT + h + crownH * 0.5, cz);
        crown.scale.set(crownW, crownH, crownD);
        root.add(crown);

        if (isDowntown && rand() > 0.4) {
          const spire = new THREE.Mesh(unitBoxGeo, accentMat);
          spire.position.set(cx, SIDEWALK_HEIGHT + h + crownH + 2.6, cz);
          spire.scale.set(0.45, 5.2, 0.45);
          root.add(spire);
        }

        colliders.push({
          minX: cx - bw * 0.5,
          maxX: cx + bw * 0.5,
          minZ: cz - bd * 0.5,
          maxZ: cz + bd * 0.5,
          height: h + SIDEWALK_HEIGHT,
        });
      }

      // Waterfront blocks get coastal palm trees on corners
      if (isWaterfront) {
        palmPositions.push({ x: cx - 11.5, z: cz + 12.2, scale: 1.0 });
        palmPositions.push({ x: cx + 11.5, z: cz + 12.2, scale: 0.95 });
      }
    }
  }

  // --------------------------------------------------------------------------
  // 4. Instanced Palm Trees (Trunks + Crown Fronds)
  // --------------------------------------------------------------------------
  const palmCount = palmPositions.length;
  if (palmCount > 0) {
    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.3, 4.8, 7));
    const trunkMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x7c5338, roughness: 0.9 })
    );
    const frondGeo = trackGeo(new THREE.ConeGeometry(2.1, 1.5, 6));
    const frondMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x2f8545, roughness: 0.78 })
    );

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palmCount);
    const fronds = new THREE.InstancedMesh(frondGeo, frondMat, palmCount);
    trunks.castShadow = enableShadows;

    palmPositions.forEach((p, idx) => {
      dummy.position.set(p.x, SIDEWALK_HEIGHT + 2.4 * p.scale, p.z);
      dummy.rotation.set(0, idx * 0.8, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, SIDEWALK_HEIGHT + 4.9 * p.scale, p.z);
      dummy.rotation.set(0, idx * 0.8, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      fronds.setMatrixAt(idx, dummy.matrix);
    });
    trunks.instanceMatrix.needsUpdate = true;
    fronds.instanceMatrix.needsUpdate = true;
    trunks.computeBoundingSphere();
    fronds.computeBoundingSphere();
    root.add(trunks, fronds);
  }

  // --------------------------------------------------------------------------
  // 5. Instanced Streetlights along Avenues (Poles + Night-Emissive Bulbs)
  // --------------------------------------------------------------------------
  const lampCoords: { x: number; z: number }[] = [];
  for (let i = 1; i < ROAD_COORDS.length - 1; i += 2) {
    for (let j = 0; j < BLOCK_COORDS.length; j += 2) {
      lampCoords.push({ x: ROAD_COORDS[i] - 6.6, z: BLOCK_COORDS[j] });
      lampCoords.push({ x: ROAD_COORDS[i] + 6.6, z: BLOCK_COORDS[j] });
    }
  }
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.14, 5.2, 6));
  const poleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.6 })
  );
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.32, 8, 8));
  const bulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.1,
      roughness: 0.3,
    })
  );

  const polesMesh = new THREE.InstancedMesh(poleGeo, poleMat, lampCoords.length);
  const bulbsMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCoords.length);
  lampCoords.forEach((lc, idx) => {
    dummy.position.set(lc.x, SIDEWALK_HEIGHT + 2.6, lc.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    polesMesh.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(lc.x, SIDEWALK_HEIGHT + 5.25, lc.z);
    dummy.updateMatrix();
    bulbsMesh.setMatrixAt(idx, dummy.matrix);
  });
  polesMesh.instanceMatrix.needsUpdate = true;
  bulbsMesh.instanceMatrix.needsUpdate = true;
  polesMesh.computeBoundingSphere();
  bulbsMesh.computeBoundingSphere();
  root.add(polesMesh, bulbsMesh);

  // --------------------------------------------------------------------------
  // 6. Day/Night Cycle Updater (Start at 16:45 Golden Afternoon -> Sunset -> Night)
  // --------------------------------------------------------------------------
  const updateDayNight = (elapsedSec: number, playerX: number, playerZ: number) => {
    oceanUniforms.uTime.value = elapsedSec;

    // 0..1 cycle where 0 = midnight, 0.25 = sunrise (06:00), 0.5 = noon (12:00), 0.75 = sunset (18:00)
    // Start at ~16:30 (phase 0.69) so player sees golden hour quickly, then dusk & neon night
    const cyclePhase = (0.69 + elapsedSec / DAY_CYCLE_SECONDS) % 1;
    const totalMinutes = Math.floor(cyclePhase * 24 * 60);
    const hours = Math.floor(totalMinutes / 60) % 24;
    const mins = totalMinutes % 60;
    const timeLabel = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;

    // Sun elevation curve: -1 at midnight, +1 at noon
    const sunElev = Math.sin((cyclePhase - 0.25) * Math.PI * 2);
    const nightFactor = THREE.MathUtils.clamp((-sunElev + 0.15) / 0.55, 0, 1);
    const isNight = nightFactor > 0.5;

    // Sky & Fog blend
    if (sunElev > 0.35) {
      // Morning to Noon
      const t = THREE.MathUtils.clamp((sunElev - 0.35) / 0.65, 0, 1);
      _skyCurrent.copy(_skyMorning).lerp(_skyNoon, t);
      _sunCurrent.copy(_sunDay);
    } else if (sunElev > -0.15) {
      // Sunset / Sunrise band
      const t = THREE.MathUtils.clamp((sunElev + 0.15) / 0.5, 0, 1);
      _skyCurrent.copy(_skySunset).lerp(_skyMorning, t);
      _sunCurrent.copy(_sunSunset).lerp(_sunDay, t);
    } else {
      // Dusk to Night
      const t = THREE.MathUtils.clamp((-sunElev - 0.15) / 0.45, 0, 1);
      _skyCurrent.copy(_skySunset).lerp(_skyNight, t);
      _sunCurrent.copy(_sunSunset).lerp(_sunMoon, t);
    }

    (scene.background as THREE.Color).copy(_skyCurrent);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(_skyCurrent);
      scene.fog.density = THREE.MathUtils.lerp(0.0032, 0.0048, nightFactor);
    }

    // Move directional sun/moon light centered around player for crisp shadows
    const sunAngle = (cyclePhase - 0.25) * Math.PI * 2;
    const sunY = Math.max(24, Math.abs(Math.sin(sunAngle)) * 85 + 20);
    const sunX = Math.cos(sunAngle) * 70;
    sunLight.position.set(playerX + sunX, sunY, playerZ + 42);
    sunLight.target.position.set(playerX, 0, playerZ);
    sunLight.color.copy(_sunCurrent);
    sunLight.intensity = THREE.MathUtils.lerp(1.65, 0.55, nightFactor);

    hemiLight.color.copy(_hemiSkyDay).lerp(_hemiSkyNight, nightFactor);
    hemiLight.groundColor.copy(_hemiGroundDay).lerp(_hemiGroundNight, nightFactor);
    hemiLight.intensity = THREE.MathUtils.lerp(0.75, 0.42, nightFactor);

    // Light up city windows & streetlights at night!
    const winGlow = THREE.MathUtils.lerp(0.08, 1.35, nightFactor);
    for (let i = 0; i < buildingMats.length; i++) {
      buildingMats[i].emissiveIntensity = winGlow;
    }
    bulbMat.emissiveIntensity = THREE.MathUtils.lerp(0.15, 2.8, nightFactor);

    return { isNight, nightFactor, timeLabel };
  };

  const dispose = () => {
    scene.remove(root);
    disposableGeos.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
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
