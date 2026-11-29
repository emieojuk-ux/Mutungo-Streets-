// ============================================================================
// MUTUNGO BUILD 001 — Geographical Layout (Mutungo, Kampala, Uganda)
// Coordinates traced directly from Google Maps satellite & street screenshots:
//   X: -155..+155 (West to East, ~300m span)
//   Z: -130..+130 (North to South, ~248m span)
// ============================================================================

export type MutungoRoadSurface = 'murram' | 'tarmac_worn';

export interface MutungoRoadDef {
  id: string;
  name: string;
  surface: MutungoRoadSurface;
  width: number;
  points: [number, number][];
}

export type MutungoRoofStyle = 'gable' | 'hipped' | 'mono' | 'unfinished';
export type MutungoRoofTone = 'rust' | 'terracotta' | 'silver' | 'green' | 'cream' | 'slate';
export type MutungoWallTone =
  | 'cream'
  | 'ochre'
  | 'terracotta'
  | 'brick'
  | 'cinderblock'
  | 'faded_blue'
  | 'white';

export type MutungoBuildingKind =
  | 'house'
  | 'rental'
  | 'unfinished'
  | 'compound_house'
  | 'shop';

export interface MutungoBuildingDef {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  yaw: number;
  kind: MutungoBuildingKind;
  roofStyle: MutungoRoofStyle;
  roofTone: MutungoRoofTone;
  wallTone: MutungoWallTone;
  rentalUnits?: number; // number of doors for muzigo rental blocks
  landmarkId?: string;
}

export interface MutungoCompoundDef {
  x: number;
  z: number;
  w: number;
  d: number;
  yaw: number;
  wallColor: number;
  gateSide: 'N' | 'S' | 'E' | 'W';
  gateColor: number;
  hasWaterTank?: boolean;
  label?: string;
}

export interface MutungoLandmarkDef {
  id: string;
  name: string;
  shortLabel: string;
  x: number;
  z: number;
  yaw: number;
  color: string;
  signColor: number;
  kind: 'bar_grill' | 'gym' | 'shop' | 'residence' | 'school' | 'hangout';
}

export interface MutungoPotholeDef {
  x: number;
  z: number;
  rx: number;
  rz: number;
  yaw: number;
  wet?: boolean;
}

export interface MutungoDrainDef {
  points: [number, number][];
  width: number;
}

export interface MutungoVegPatch {
  x: number;
  z: number;
  radius: number;
  kind: 'banana_grove' | 'shade_trees' | 'open_grass' | 'drainage_swale';
  count: number;
}

export const MUTUNGO_MIN_X = -156;
export const MUTUNGO_MAX_X = 156;
export const MUTUNGO_MIN_Z = -130;
export const MUTUNGO_MAX_Z = 130;

// ----------------------------------------------------------------------------
// 1. Road Network Polylines (traced from satellite screenshot)
// ----------------------------------------------------------------------------
export const MUTUNGO_ROADS: MutungoRoadDef[] = [
  {
    id: 'north_diag',
    name: 'Mutungo Main Diagonal Rd',
    surface: 'tarmac_worn',
    width: 6.8,
    points: [
      [-51, -128],
      [-27, -96],
      [11, -95],
      [51, -54],
      [95, -16],
      [110, -11],
      [154, -7],
    ],
  },
  {
    id: 'north_spur',
    name: 'North Ridge Lane',
    surface: 'tarmac_worn',
    width: 5.8,
    points: [
      [11, -95],
      [13.5, -128],
    ],
  },
  {
    id: 'central_winding',
    name: 'Kudin Winding Rd',
    surface: 'murram',
    width: 6.2,
    points: [
      [-27, -96],
      [-36, -66],
      [-39, -45],
      [-63, -31],
      [-83, -20],
      [-117, -6],
      [-154, 9],
    ],
  },
  {
    id: 'nw_feeder',
    name: 'NW Feeder Track',
    surface: 'murram',
    width: 5.8,
    points: [
      [-154, -118],
      [-114, -78],
      [-95, -49],
      [-83, -20],
    ],
  },
  {
    id: 'west_stub',
    name: 'West Compound Lane',
    surface: 'murram',
    width: 5.2,
    points: [
      [-144, 6],
      [-117, 29],
    ],
  },
  {
    id: 'inner_bracket',
    name: 'Central Loop Lane',
    surface: 'murram',
    width: 5.8,
    points: [
      [-51, -37],
      [-36, -22],
      [-20, 7],
      [-18, 47],
    ],
  },
  {
    id: 'west_ns',
    name: 'Ssenyonjo - Zizas Rd',
    surface: 'murram',
    width: 5.8,
    points: [
      [-83, -20],
      [-75, 13],
      [-68, 47],
      [-76, 60],
      [-74, 94],
      [-68, 128],
    ],
  },
  {
    id: 'lower_curve',
    name: 'Lower Curved Residential Rd',
    surface: 'murram',
    width: 6.3,
    points: [
      [-68, 47],
      [-18, 47],
      [12, 48.5],
      [41, 39],
      [63, 25],
      [78, 14],
      [94, -1],
      [104, -12],
      [123, -37],
      [154, -69],
    ],
  },
  {
    id: 'se_branch',
    name: 'South-East Curved Rd',
    surface: 'murram',
    width: 5.8,
    points: [
      [78, 14],
      [87, 36],
      [92, 70],
      [93, 128],
    ],
  },
  {
    id: 'se_spur',
    name: 'East Pocket Lane',
    surface: 'murram',
    width: 5.2,
    points: [
      [92, 84],
      [120, 78],
      [145, 72],
    ],
  },
  {
    id: 'far_sw',
    name: 'West Hill Edge Rd',
    surface: 'murram',
    width: 5.4,
    points: [
      [-154, 52],
      [-140, 88],
      [-133, 128],
    ],
  },
  {
    id: 'ne_lane',
    name: 'Upper East Access',
    surface: 'murram',
    width: 5.2,
    points: [
      [51, -54],
      [82, -73],
      [115, -96],
    ],
  },
];

// Connected traffic routes for AI cars & boda-bodas
export const MUTUNGO_TRAFFIC_ROUTES: { closed: boolean; points: [number, number][] }[] = [
  // Route 0: Full outer Mutungo circuit (North Diag -> TJ -> Lower Curve -> West NS -> Central Winding)
  {
    closed: true,
    points: [
      [-27, -96],
      [11, -95],
      [51, -54],
      [95, -16],
      [104, -12],
      [94, -1],
      [78, 14],
      [63, 25],
      [41, 39],
      [12, 48.5],
      [-18, 47],
      [-68, 47],
      [-75, 13],
      [-83, -20],
      [-63, -31],
      [-39, -45],
      [-36, -66],
    ],
  },
  // Route 1: Inner central figure-8 loop around unfinished block
  {
    closed: true,
    points: [
      [-51, -37],
      [-36, -22],
      [-20, 7],
      [-18, 47],
      [-68, 47],
      [-75, 13],
      [-83, -20],
      [-63, -31],
    ],
  },
  // Route 2: Cross-neighborhood throughway (West exit <-> Kudin <-> TJ <-> East exit)
  {
    closed: false,
    points: [
      [-145, 6],
      [-117, -6],
      [-83, -20],
      [-63, -31],
      [-39, -45],
      [-36, -66],
      [-27, -96],
      [11, -95],
      [51, -54],
      [95, -16],
      [110, -11],
      [146, -7],
    ],
  },
  // Route 3: South-East branch <-> Lower Curve <-> Ssenyonjo South
  {
    closed: false,
    points: [
      [93, 118],
      [92, 70],
      [87, 36],
      [78, 14],
      [63, 25],
      [41, 39],
      [12, 48.5],
      [-18, 47],
      [-68, 47],
      [-76, 60],
      [-74, 94],
      [-69, 118],
    ],
  },
];

// ----------------------------------------------------------------------------
// 2. Geometry & Terrain Helpers (Distance-to-Road & Rolling Kampala Slope)
// ----------------------------------------------------------------------------
export function distToSegmentSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) {
    const ex = px - ax;
    const ez = pz - az;
    return ex * ex + ez * ez;
  }
  let t = ((px - ax) * dx + (pz - az) * dz) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = ax + t * dx;
  const cz = az + t * dz;
  const ex = px - cx;
  const ez = pz - cz;
  return ex * ex + ez * ez;
}

export function distToMutungoRoads(
  x: number,
  z: number
): { dist: number; road: MutungoRoadDef; clearance: number } {
  let bestDistSq = Infinity;
  let bestRoad = MUTUNGO_ROADS[0];
  let bestClearance = Infinity;

  for (let r = 0; r < MUTUNGO_ROADS.length; r++) {
    const road = MUTUNGO_ROADS[r];
    const pts = road.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const dSq = distToSegmentSq(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestRoad = road;
      }
      const d = Math.sqrt(dSq) - road.width * 0.5;
      if (d < bestClearance) {
        bestClearance = d;
      }
    }
  }
  return { dist: Math.sqrt(bestDistSq), road: bestRoad, clearance: bestClearance };
}

/**
 * Gentle Kampala hillside terrain height:
 * - Slightly higher toward North-West & North-East ridge, gently sloping down toward the central/south valley
 * - Smoothly graded across roads so cars drive effortlessly with zero jarring step seams
 */
export function mutungoTerrainHeight(x: number, z: number): number {
  const ridgeNorth = Math.max(0, (-z + 20) / 150) * 1.15;
  const westRise = Math.max(0, (-x + 15) / 170) * 0.65;
  const gentleRoll =
    Math.sin(x * 0.022 + 0.4) * Math.cos(z * 0.025) * 0.35 +
    Math.sin((x + z) * 0.015) * 0.22;
  // Subtle drainage dip in the central-east green gully
  const gullyDist = Math.sqrt(distToSegmentSq(x, z, 28, -42, 68, -4));
  const gullyDip = gullyDist < 18 ? (1 - gullyDist / 18) * -0.32 : 0;

  return ridgeNorth + westRise + gentleRoll + gullyDip;
}

// ----------------------------------------------------------------------------
// 3. Recognizable Mutungo Landmarks
// ----------------------------------------------------------------------------
export const MUTUNGO_LANDMARKS: MutungoLandmarkDef[] = [
  {
    id: 'zizas_bar',
    name: 'Zizas Bar and Pork Joint',
    shortLabel: 'Zizas Bar & Pork Joint',
    x: -38,
    z: 112,
    yaw: 0.14,
    color: '#f97316',
    signColor: 0xea580c,
    kind: 'bar_grill',
  },
  {
    id: 'tj_fitness',
    name: 'TJ Dream of Fitness',
    shortLabel: 'TJ Dream of Fitness',
    x: 84,
    z: -12,
    yaw: -0.78,
    color: '#22c55e',
    signColor: 0x16a34a,
    kind: 'gym',
  },
  {
    id: 'dans_place',
    name: "Dan's Place",
    shortLabel: "Dan's Place",
    x: 68,
    z: 6,
    yaw: -0.68,
    color: '#38bdf8',
    signColor: 0x0284c7,
    kind: 'hangout',
  },
  {
    id: 'kudin_agric',
    name: 'Kudin Agric & Tech Investments',
    shortLabel: 'Kudin Agric & Tech',
    x: -88,
    z: -33,
    yaw: 0.48,
    color: '#eab308',
    signColor: 0xca8a04,
    kind: 'shop',
  },
  {
    id: 'ssenyonjo_res',
    name: 'Ssenyonjo Allan Residence',
    shortLabel: 'Ssenyonjo Residence',
    x: -102,
    z: 82,
    yaw: 0.08,
    color: '#ec4899',
    signColor: 0x9f1239,
    kind: 'residence',
  },
  {
    id: 'st_anthony',
    name: 'St Anthony Primary School',
    shortLabel: 'St Anthony School',
    x: 138,
    z: 8,
    yaw: -0.1,
    color: '#ef4444',
    signColor: 0xdc2626,
    kind: 'school',
  },
];

// ----------------------------------------------------------------------------
// 4. Enclosed Residential Compounds (Walls + Gates + Courtyards)
// ----------------------------------------------------------------------------
export const MUTUNGO_COMPOUNDS: MutungoCompoundDef[] = [
  // Ssenyonjo Allan Residence compound (bottom-left residential block)
  {
    x: -102,
    z: 83,
    w: 28,
    d: 26,
    yaw: 0.05,
    wallColor: 0xd6c7b2,
    gateSide: 'E',
    gateColor: 0x1e293b,
    hasWaterTank: true,
    label: 'Ssenyonjo Residence',
  },
  // Terracotta-roofed walled compound in south-center-east (bottom right of Lower Curve)
  {
    x: 56,
    z: 96,
    w: 30,
    d: 26,
    yaw: -0.05,
    wallColor: 0xe7d7c1,
    gateSide: 'N',
    gateColor: 0x166534,
    hasWaterTank: true,
  },
  // Unfinished 2-story construction site compound (center-west between roads)
  {
    x: -55,
    z: 10,
    w: 22,
    d: 20,
    yaw: -0.04,
    wallColor: 0x9ca3af,
    gateSide: 'W',
    gateColor: 0x7c2d12,
    hasWaterTank: false,
  },
  // Upper-center compound near North Ridge
  {
    x: -7,
    z: -62,
    w: 24,
    d: 20,
    yaw: 0.36,
    wallColor: 0xd6d3d1,
    gateSide: 'N',
    gateColor: 0x1e3a8a,
    hasWaterTank: true,
  },
  // East pocket compound south of St Anthony edge
  {
    x: 122,
    z: 24,
    w: 26,
    d: 22,
    yaw: -0.14,
    wallColor: 0xf1e3d3,
    gateSide: 'N',
    gateColor: 0x334155,
    hasWaterTank: true,
  },
];

// ----------------------------------------------------------------------------
// 5. Drainage Swales & Roadside Channels + Potholes
// ----------------------------------------------------------------------------
export const MUTUNGO_DRAINS: MutungoDrainDef[] = [
  // Drainage ditch along south edge of Main Diagonal Rd
  {
    width: 1.0,
    points: [
      [18, -81],
      [49, -49],
      [88, -14],
    ],
  },
  // Open earth drain along the central-east gully
  {
    width: 1.4,
    points: [
      [25, -45],
      [42, -26],
      [58, -10],
    ],
  },
  // Roadside storm channel on Lower Curved Residential Rd
  {
    width: 0.95,
    points: [
      [-10, 53],
      [15, 54],
      [43, 44.5],
      [66, 30],
    ],
  },
];

export const MUTUNGO_POTHOLES: MutungoPotholeDef[] = [
  { x: -34, z: -55, rx: 1.25, rz: 0.95, yaw: 0.3, wet: true },
  { x: -69, z: -27, rx: 1.4, rz: 1.0, yaw: -0.4, wet: false },
  { x: -102, z: -12, rx: 1.1, rz: 0.85, yaw: 0.2, wet: true },
  { x: -73, z: 28, rx: 1.35, rz: 0.9, yaw: 1.4, wet: true },
  { x: -73, z: 78, rx: 1.15, rz: 0.95, yaw: 0.1, wet: false },
  { x: -32, z: 47, rx: 1.5, rz: 1.05, yaw: 0.05, wet: true },
  { x: -2, z: 48, rx: 1.2, rz: 0.88, yaw: -0.1, wet: false },
  { x: 34, z: 41, rx: 1.35, rz: 0.92, yaw: -0.35, wet: true },
  { x: 69, z: 20, rx: 1.15, rz: 0.85, yaw: -0.6, wet: false },
  { x: 88, z: 54, rx: 1.4, rz: 0.95, yaw: 1.5, wet: true },
  { x: 38, z: -67, rx: 1.1, rz: 0.8, yaw: 0.75, wet: false },
  { x: 118, z: -10, rx: 1.25, rz: 0.9, yaw: 0.15, wet: true },
  { x: -26, z: -2, rx: 1.2, rz: 0.9, yaw: 0.4, wet: false },
];

// ----------------------------------------------------------------------------
// 6. Vegetation & Open Space Clusters (matching satellite green patches)
// ----------------------------------------------------------------------------
export const MUTUNGO_VEG_PATCHES: MutungoVegPatch[] = [
  // Central-East green drainage & banana grove (just NW of TJ Dream of Fitness)
  { x: 34, z: -28, radius: 16, kind: 'banana_grove', count: 16 },
  { x: 52, z: -14, radius: 13, kind: 'shade_trees', count: 8 },
  // Open scrub & banana patch inside lower-mid block (just north of Lower Curved Rd)
  { x: 2, z: 28, radius: 10, kind: 'shade_trees', count: 6 },
  { x: -38, z: 28, radius: 9, kind: 'open_grass', count: 5 },
  // Shade trees behind Zizas Bar & Pork Joint / South-center
  { x: -4, z: 105, radius: 12, kind: 'banana_grove', count: 10 },
  { x: 26, z: 106, radius: 10, kind: 'shade_trees', count: 6 },
  // Top-center-west lush slope
  { x: -58, z: -96, radius: 15, kind: 'banana_grove', count: 14 },
  { x: -94, z: -104, radius: 16, kind: 'shade_trees', count: 9 },
  // West edge hill greenery around Ssenyonjo & West Stub
  { x: -130, z: 54, radius: 13, kind: 'banana_grove', count: 11 },
  { x: -124, z: 105, radius: 11, kind: 'shade_trees', count: 6 },
  // North-East trees above Upper East Access
  { x: 74, z: -98, radius: 14, kind: 'shade_trees', count: 8 },
  { x: 132, z: -94, radius: 14, kind: 'banana_grove', count: 12 },
  // South-East open pockets
  { x: 126, z: 98, radius: 13, kind: 'banana_grove', count: 11 },
  { x: 105, z: 54, radius: 9, kind: 'shade_trees', count: 5 },
];

// ----------------------------------------------------------------------------
// 7. Dense Closely-Packed Residential Buildings, Rentals, Houses & Unfinished
//    (Carefully matched to clusters & roof orientations in Screenshot 2)
// ----------------------------------------------------------------------------
export const MUTUNGO_BUILDINGS: MutungoBuildingDef[] = [
  // === LANDMARK BUILDINGS ===
  // 1. Zizas Bar and Pork Joint (south-center, east of Ssenyonjo-Zizas Rd)
  {
    x: -38,
    z: 112,
    w: 11.5,
    d: 7.2,
    h: 3.3,
    yaw: 0.14,
    kind: 'shop',
    roofStyle: 'mono',
    roofTone: 'rust',
    wallTone: 'ochre',
    landmarkId: 'zizas_bar',
  },
  // 2. TJ Dream of Fitness (corner SW of Main Diagonal & Lower Curve junction)
  {
    x: 84,
    z: -12,
    w: 11.0,
    d: 6.8,
    h: 3.8,
    yaw: -0.78,
    kind: 'shop',
    roofStyle: 'gable',
    roofTone: 'green',
    wallTone: 'cream',
    landmarkId: 'tj_fitness',
  },
  // 3. Dan's Place (just SW of TJ Dream of Fitness along Lower Curved Rd)
  {
    x: 68,
    z: 6,
    w: 9.2,
    d: 6.4,
    h: 3.4,
    yaw: -0.68,
    kind: 'shop',
    roofStyle: 'mono',
    roofTone: 'terracotta',
    wallTone: 'white',
    landmarkId: 'dans_place',
  },
  // 4. Kudin Agric & Tech Investments Limited (NW curve storefront)
  {
    x: -88,
    z: -33,
    w: 10.5,
    d: 6.2,
    h: 3.6,
    yaw: 0.48,
    kind: 'shop',
    roofStyle: 'gable',
    roofTone: 'silver',
    wallTone: 'faded_blue',
    landmarkId: 'kudin_agric',
  },
  // 5. Ssenyonjo Allan Residence (main house inside SW walled compound)
  {
    x: -104,
    z: 80,
    w: 13.0,
    d: 10.5,
    h: 3.7,
    yaw: 0.05,
    kind: 'compound_house',
    roofStyle: 'hipped',
    roofTone: 'terracotta',
    wallTone: 'cream',
    landmarkId: 'ssenyonjo_res',
  },
  // 6. St Anthony Primary School (far right edge block)
  {
    x: 138,
    z: 8,
    w: 16.5,
    d: 7.5,
    h: 3.9,
    yaw: -0.1,
    kind: 'shop',
    roofStyle: 'gable',
    roofTone: 'terracotta',
    wallTone: 'cream',
    landmarkId: 'st_anthony',
  },

  // === ICONIC UNFINISHED 2-STORY CONCRETE STRUCTURE (center-left inside loop) ===
  {
    x: -55,
    z: 9,
    w: 11.2,
    d: 7.4,
    h: 5.8,
    yaw: -0.05,
    kind: 'unfinished',
    roofStyle: 'unfinished',
    roofTone: 'slate',
    wallTone: 'cinderblock',
  },
  // Adjacent rental / shed inside unfinished yard
  {
    x: -52,
    z: 21,
    w: 12.5,
    d: 5.2,
    h: 2.9,
    yaw: 0.02,
    kind: 'rental',
    roofStyle: 'mono',
    roofTone: 'silver',
    wallTone: 'cinderblock',
    rentalUnits: 4,
  },
  {
    x: -52,
    z: 33,
    w: 13.0,
    d: 5.0,
    h: 2.8,
    yaw: 0.0,
    kind: 'rental',
    roofStyle: 'gable',
    roofTone: 'cream',
    wallTone: 'ochre',
    rentalUnits: 4,
  },
  {
    x: -36,
    z: 18,
    w: 6.2,
    d: 14.5,
    h: 3.1,
    yaw: -0.08,
    kind: 'rental',
    roofStyle: 'gable',
    roofTone: 'cream',
    wallTone: 'cream',
    rentalUnits: 5,
  },

  // === CLUSTER A: NORTH-WEST CORNER (Dense Diagonal Houses above Kudin Agric) ===
  { x: -136, z: -108, w: 9.5, d: 6.0, h: 3.1, yaw: 0.72, kind: 'house', roofStyle: 'gable', roofTone: 'rust', wallTone: 'ochre' },
  { x: -124, z: -115, w: 8.2, d: 5.5, h: 2.9, yaw: 0.65, kind: 'house', roofStyle: 'mono', roofTone: 'silver', wallTone: 'brick' },
  { x: -138, z: -85, w: 11.0, d: 6.4, h: 3.4, yaw: -0.78, kind: 'rental', roofStyle: 'gable', roofTone: 'terracotta', wallTone: 'cream', rentalUnits: 3 },
  { x: -124, z: -72, w: 9.0, d: 5.8, h: 3.0, yaw: -0.72, kind: 'house', roofStyle: 'hipped', roofTone: 'rust', wallTone: 'ochre' },
  { x: -140, z: -56, w: 10.2, d: 6.0, h: 3.2, yaw: 0.62, kind: 'house', roofStyle: 'gable', roofTone: 'cream', wallTone: 'white' },
  { x: -122, z: -48, w: 11.5, d: 5.8, h: 3.1, yaw: 0.55, kind: 'rental', roofStyle: 'mono', roofTone: 'rust', wallTone: 'brick', rentalUnits: 4 },
  { x: -136, z: -32, w: 8.8, d: 5.6, h: 2.9, yaw: 0.45, kind: 'house', roofStyle: 'gable', roofTone: 'silver', wallTone: 'faded_blue' },
  { x: -114, z: -34, w: 10.0, d: 6.2, h: 3.3, yaw: 0.5, kind: 'house', roofStyle: 'hipped', roofTone: 'terracotta', wallTone: 'cream' },
  { x: -102, z: -96, w: 12.0, d: 7.2, h: 3.5, yaw: 0.7, kind: 'compound_house', roofStyle: 'hipped', roofTone: 'terracotta', wallTone: 'ochre' },
  { x: -84, z: -88, w: 9.2, d: 6.2, h: 3.2, yaw: 0.65, kind: 'house', roofStyle: 'gable', roofTone: 'cream', wallTone: 'white' },
  { x: -78, z: -68, w: 10.8, d: 6.0, h: 3.0, yaw: 0.48, kind: 'rental', roofStyle: 'gable', roofTone: 'rust', wallTone: 'ochre', rentalUnits: 4 },
  { x: -66, z: -56, w: 8.4, d: 5.6, h: 3.1, yaw: 0.42, kind: 'house', roofStyle: 'mono', roofTone: 'silver', wallTone: 'cinderblock' },
  { x: -56, z: -76, w: 9.0, d: 6.0, h: 3.2, yaw: -0.25, kind: 'house', roofStyle: 'gable', roofTone: 'rust', wallTone: 'brick' },
  { x: -72, z: -112, w: 10.5, d: 6.5, h: 3.4, yaw: 0.35, kind: 'house', roofStyle: 'hipped', roofTone: 'green', wallTone: 'cream' },

  // === CLUSTER B: TOP-CENTER & NORTH-EAST RIDGE (North of Main Diagonal Rd) ===
  { x: -10, z: -112, w: 10.0, d: 6.4, h: 3.3, yaw: 0.1, kind: 'house', roofStyle: 'hipped', roofTone: 'cream', wallTone: 'cream' },
  { x: 28, z: -110, w: 12.0, d: 6.2, h: 3.4, yaw: -0.35, kind: 'rental', roofStyle: 'gable', roofTone: 'rust', wallTone: 'ochre', rentalUnits: 4 },
  { x: 48, z: -102, w: 9.6, d: 6.5, h: 3.5, yaw: -0.68, kind: 'house', roofStyle: 'hipped', roofTone: 'terracotta', wallTone: 'white' },
  { x: 64, z: -86, w: 11.2, d: 6.8, h: 3.4, yaw: -0.72, kind: 'house', roofStyle: 'hipped', roofTone: 'rust', wallTone: 'cream' },
  { x: 88, z: -108, w: 11.5, d: 6.2, h: 3.2, yaw: -0.65, kind: 'rental', roofStyle: 'gable', roofTone: 'silver', wallTone: 'faded_blue', rentalUnits: 4 },
  { x: 104, z: -116, w: 9.2, d: 5.8, h: 3.0, yaw: -0.62, kind: 'house', roofStyle: 'gable', roofTone: 'rust', wallTone: 'brick' },
  { x: 76, z: -56, w: 12.2, d: 7.4, h: 3.7, yaw: -0.75, kind: 'compound_house', roofStyle: 'hipped', roofTone: 'terracotta', wallTone: 'cream' },
  { x: 96, z: -64, w: 10.4, d: 6.6, h: 3.4, yaw: -0.72, kind: 'house', roofStyle: 'hipped', roofTone: 'slate', wallTone: 'white' },
  { x: 102, z: -42, w: 12.8, d: 6.4, h: 3.5, yaw: -0.74, kind: 'rental', roofStyle: 'gable', roofTone: 'rust', wallTone: 'ochre', rentalUnits: 4 },
  { x: 122, z: -66, w: 10.0, d: 6.0, h: 3.1, yaw: -0.62, kind: 'house', roofStyle: 'mono', roofTone: 'silver', wallTone: 'cream' },
  { x: 132, z: -80, w: 9.5, d: 5.8, h: 3.0, yaw: -0.58, kind: 'house', roofStyle: 'gable', roofTone: 'rust', wallTone: 'brick' },
  { x: 138, z: -30, w: 11.0, d: 6.4, h: 3.3, yaw: -0.52, kind: 'rental', roofStyle: 'gable', roofTone: 'silver', wallTone: 'cinderblock', rentalUnits: 4 },

  // === CLUSTER C: UPPER-CENTER COMPOUND & LONG RENTAL BLOCKS ===
  { x: -10, z: -62, w: 14.5, d: 7.2, h: 3.5, yaw: 0.36, kind: 'rental', roofStyle: 'gable', roofTone: 'rust', wallTone: 'cream', rentalUnits: 5 },
  { x: 10, z: -72, w: 12.2, d: 8.4, h: 3.7, yaw: -0.3, kind: 'compound_house', roofStyle: 'hipped', roofTone: 'cream', wallTone: 'white' },
  { x: -16, z: -44, w: 13.5, d: 5.8, h: 3.1, yaw: 0.35, kind: 'rental', roofStyle: 'mono', roofTone: 'cream', wallTone: 'ochre', rentalUnits: 4 },
  { x: -6, z: -32, w: 11.0, d: 5.4, h: 3.0, yaw: -0.68, kind: 'house', roofStyle: 'gable', roofTone: 'rust', wallTone: 'brick' },

  // === CLUSTER D: CENTRAL STRIP (Between Inner Bracket & Central-East Green Gully) ===
  { x: 8, z: -8, w: 13.0, d: 5.8, h: 3.2, yaw: -0.78, kind: 'rental', roofStyle: 'gable', roofTone: 'terracotta', wallTone: 'cream', rentalUnits: 4 },
  { x: 22, z: 6, w: 11.5, d: 5.6, h: 3.0, yaw: -0.74, kind: 'house', roofStyle: 'gable', roofTone: 'rust', wallTone: 'ochre' },
  { x: 35, z: 16, w: 12.0, d: 5.8, h: 3.2, yaw: -0.82, kind: 'rental', roofStyle: 'mono', roofTone: 'terracotta', wallTone: 'cream', rentalUnits: 4 },
  { x: 50, z: 4, w: 11.2, d: 6.4, h: 3.4, yaw: -0.76, kind: 'house', roofStyle: 'hipped', roofTone: 'terracotta', wallTone: 'white' },
  { x: 44, z: -10, w: 9.0, d: 5.6, h: 3.1, yaw: -0.72, kind: 'house', roofStyle: 'gable', roofTone: 'cream', wallTone: 'ochre' },
  { x: 64, z: -20, w: 10.0, d: 6.2, h: 3.3, yaw: -0.65, kind: 'house', roofStyle: 'hipped', roofTone: 'rust', wallTone: 'cream' },
  // Unfinished mid-build wall structure along central yard edge
  { x: -4, z: 8, w: 8.6, d: 5.8, h: 2.6, yaw: -0.68, kind: 'unfinished', roofStyle: 'unfinished', roofTone: 'slate', wallTone: 'cinderblock' },

  // === CLUSTER E: WEST-MID BLOCK (West of Ssenyonjo-Zizas Rd, above Ssenyonjo Residence) ===
  { x: -134, z: -12, w: 9.2, d: 5.8, h: 3.0, yaw: 0.42, kind: 'house', roofStyle: 'gable', roofTone: 'rust', wallTone: 'ochre' },
  { x: -102, z: 6, w: 10.5, d: 6.2, h: 3.2, yaw: 0.46, kind: 'rental', roofStyle: 'mono', roofTone: 'silver', wallTone: 'brick', rentalUnits: 3 },
  { x: -92, z: 22, w: 9.4, d: 5.8, h: 3.1, yaw: 0.35, kind: 'house', roofStyle: 'gable', roofTone: 'terracotta', wallTone: 'cream' },
  { x: -112, z: 38, w: 10.0, d: 6.0, h: 3.0, yaw: 0.28, kind: 'house', roofStyle: 'hipped', roofTone: 'rust', wallTone: 'ochre' },
  { x: -132, z: 22, w: 8.6, d: 5.4, h: 2.8, yaw: 0.55, kind: 'house', roofStyle: 'gable', roofTone: 'cream', wallTone: 'faded_blue' },
  { x: -94, z: 48, w: 11.2, d: 6.2, h: 3.2, yaw: 0.08, kind: 'rental', roofStyle: 'gable', roofTone: 'rust', wallTone: 'cream', rentalUnits: 4 },
  { x: -118, z: 58, w: 9.5, d: 6.0, h: 3.1, yaw: 0.12, kind: 'house', roofStyle: 'mono', roofTone: 'silver', wallTone: 'ochre' },
  { x: -128, z: 78, w: 8.8, d: 5.6, h: 3.0, yaw: -0.15, kind: 'house', roofStyle: 'gable', roofTone: 'rust', wallTone: 'brick' },
  { x: -116, z: 112, w: 10.6, d: 6.4, h: 3.3, yaw: 0.06, kind: 'house', roofStyle: 'hipped', roofTone: 'cream', wallTone: 'white' },
  { x: -94, z: 112, w: 9.4, d: 5.8, h: 3.1, yaw: 0.1, kind: 'house', roofStyle: 'gable', roofTone: 'rust', wallTone: 'ochre' },

  // === CLUSTER F: SOUTH-CENTER DENSE NEIGHBORHOOD (Between Lower Curved Rd & Zizas Bar) ===
  { x: -56, z: 66, w: 10.8, d: 6.4, h: 3.2, yaw: 0.12, kind: 'rental', roofStyle: 'gable', roofTone: 'terracotta', wallTone: 'cream', rentalUnits: 4 },
  { x: -38, z: 64, w: 8.6, d: 6.2, h: 3.1, yaw: 0.05, kind: 'house', roofStyle: 'hipped', roofTone: 'slate', wallTone: 'white' },
  { x: -22, z: 64, w: 9.4, d: 5.8, h: 3.0, yaw: 0.08, kind: 'house', roofStyle: 'gable', roofTone: 'rust', wallTone: 'brick' },
  { x: -4, z: 64, w: 10.2, d: 6.0, h: 3.1, yaw: -0.05, kind: 'rental', roofStyle: 'mono', roofTone: 'rust', wallTone: 'ochre', rentalUnits: 3 },
  { x: 16, z: 64, w: 12.0, d: 6.2, h: 3.2, yaw: -0.18, kind: 'rental', roofStyle: 'gable', roofTone: 'terracotta', wallTone: 'cream', rentalUnits: 4 },
  { x: 38, z: 58, w: 11.4, d: 6.0, h: 3.1, yaw: -0.32, kind: 'house', roofStyle: 'hipped', roofTone: 'rust', wallTone: 'ochre' },
  { x: 58, z: 46, w: 10.8, d: 5.8, h: 3.2, yaw: -0.52, kind: 'rental', roofStyle: 'gable', roofTone: 'cream', wallTone: 'white', rentalUnits: 4 },
  { x: -58, z: 86, w: 9.2, d: 6.2, h: 3.0, yaw: 0.14, kind: 'house', roofStyle: 'gable', roofTone: 'rust', wallTone: 'ochre' },
  { x: -42, z: 88, w: 11.6, d: 5.8, h: 3.1, yaw: 0.16, kind: 'rental', roofStyle: 'mono', roofTone: 'terracotta', wallTone: 'cream', rentalUnits: 4 },
  { x: -24, z: 84, w: 8.8, d: 5.6, h: 2.9, yaw: 0.1, kind: 'house', roofStyle: 'gable', roofTone: 'rust', wallTone: 'brick' },
  { x: -6, z: 84, w: 10.0, d: 6.0, h: 3.1, yaw: -0.04, kind: 'house', roofStyle: 'hipped', roofTone: 'silver', wallTone: 'faded_blue' },
  { x: 18, z: 82, w: 13.0, d: 6.2, h: 3.2, yaw: -0.14, kind: 'rental', roofStyle: 'gable', roofTone: 'rust', wallTone: 'ochre', rentalUnits: 5 },
  { x: -58, z: 108, w: 9.8, d: 5.8, h: 3.0, yaw: 0.15, kind: 'house', roofStyle: 'mono', roofTone: 'silver', wallTone: 'cinderblock' },
  { x: -16, z: 104, w: 9.4, d: 5.8, h: 3.1, yaw: 0.08, kind: 'house', roofStyle: 'gable', roofTone: 'terracotta', wallTone: 'cream' },
  { x: 14, z: 108, w: 11.2, d: 6.2, h: 3.2, yaw: -0.08, kind: 'rental', roofStyle: 'gable', roofTone: 'cream', wallTone: 'ochre', rentalUnits: 4 },

  // Terracotta compound house + secondary unit (south-center-east)
  { x: 52, z: 96, w: 13.5, d: 9.8, h: 3.8, yaw: -0.05, kind: 'compound_house', roofStyle: 'hipped', roofTone: 'terracotta', wallTone: 'white' },
  { x: 70, z: 98, w: 8.6, d: 11.0, h: 3.5, yaw: -0.04, kind: 'house', roofStyle: 'hipped', roofTone: 'terracotta', wallTone: 'cream' },
  { x: 72, z: 72, w: 10.5, d: 6.4, h: 3.3, yaw: -0.12, kind: 'house', roofStyle: 'gable', roofTone: 'rust', wallTone: 'ochre' },
  // Small unfinished blockwork room near south-center
  { x: 36, z: 80, w: 7.4, d: 5.6, h: 2.5, yaw: -0.1, kind: 'unfinished', roofStyle: 'unfinished', roofTone: 'slate', wallTone: 'cinderblock' },

  // === CLUSTER G: FAR EAST & SOUTH-EAST (Around TJ Dream, St Anthony, SE Branch) ===
  { x: 102, z: 18, w: 10.2, d: 6.2, h: 3.2, yaw: -0.22, kind: 'house', roofStyle: 'hipped', roofTone: 'terracotta', wallTone: 'cream' },
  { x: 122, z: 24, w: 12.6, d: 7.6, h: 3.6, yaw: -0.14, kind: 'compound_house', roofStyle: 'hipped', roofTone: 'rust', wallTone: 'white' },
  { x: 108, z: 42, w: 9.4, d: 5.8, h: 3.1, yaw: -0.15, kind: 'house', roofStyle: 'gable', roofTone: 'cream', wallTone: 'ochre' },
  { x: 134, z: 46, w: 11.0, d: 6.4, h: 3.3, yaw: -0.18, kind: 'rental', roofStyle: 'gable', roofTone: 'silver', wallTone: 'faded_blue', rentalUnits: 4 },
  { x: 112, z: 62, w: 10.4, d: 6.0, h: 3.2, yaw: -0.2, kind: 'house', roofStyle: 'mono', roofTone: 'rust', wallTone: 'brick' },
  { x: 136, z: 62, w: 9.2, d: 5.8, h: 3.0, yaw: -0.22, kind: 'house', roofStyle: 'gable', roofTone: 'terracotta', wallTone: 'cream' },
  { x: 112, z: 104, w: 10.8, d: 7.2, h: 3.5, yaw: -0.08, kind: 'house', roofStyle: 'hipped', roofTone: 'cream', wallTone: 'white' },
  { x: 134, z: 98, w: 9.6, d: 6.2, h: 3.2, yaw: 0.12, kind: 'house', roofStyle: 'gable', roofTone: 'rust', wallTone: 'ochre' },
];
