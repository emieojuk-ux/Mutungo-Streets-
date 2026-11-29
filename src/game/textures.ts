import * as THREE from 'three';

// ============================================================================
// PROCEDURAL TEXTURES — CanvasTexture Generators (SRGBColorSpace + Anisotropy)
// ============================================================================

export interface CityTextures {
  roadTile: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  boardwalk: THREE.CanvasTexture;
  buildingFacades: THREE.CanvasTexture[];
  buildingEmissives: THREE.CanvasTexture[];
  contactShadow: THREE.CanvasTexture;
  crackMinor: THREE.CanvasTexture;
  crackHeavy: THREE.CanvasTexture;
  damageGrime: THREE.CanvasTexture;
  gaugeCluster: THREE.CanvasTexture;
  tireTread: THREE.CanvasTexture;
  carbonWeave: THREE.CanvasTexture;
  infotainmentScreen: THREE.CanvasTexture;
  licensePlateSolara: THREE.CanvasTexture;
  murramRoad: THREE.CanvasTexture;
  wornTarmac: THREE.CanvasTexture;
  lateriteTerrain: THREE.CanvasTexture;
  corrugatedIron: THREE.CanvasTexture;
  cinderblockWall: THREE.CanvasTexture;
  mutungoPlaster: THREE.CanvasTexture;
  dispose: () => void;
}

export function createSignboardTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const [can, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 160);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);

  ctx.fillStyle = accentHex;
  ctx.fillRect(16, 16, 480, 14);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText(title, 256, 84);

  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(subtitle, 256, 124);

  const tex = new THREE.CanvasTexture(can);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureColorTex(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createCityTextures(maxAnisotropy: number): CityTextures {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Road cell texture (1x1 = 40m x 40m cell: 28m block under sidewalk + 12m roads)
  // Road centers sit at cell edges (u=0/1, v=0/1), block sits in u=[0.15..0.85], v=[0.15..0.85]
  const [roadCanvas, rCtx] = makeCanvas(512, 512);
  rCtx.fillStyle = '#252932';
  rCtx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 30 + Math.floor(Math.random() * 22);
    rCtx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    rCtx.fillRect(x, y, 2, 2);
  }

  // Center lane lines along cell edges (roads wrap across edge 0 / 512)
  // Because road is split 6m on left edge + 6m on right edge, road centerline is at x=0 & y=0
  rCtx.fillStyle = '#eab308';
  // Dashed double-yellow / single-yellow on edges (x=2, x=508, y=2, y=508)
  for (let i = 90; i < 422; i += 32) {
    rCtx.fillRect(0, i, 4, 18);
    rCtx.fillRect(508, i, 4, 18);
    rCtx.fillRect(i, 0, 18, 4);
    rCtx.fillRect(i, 508, 18, 4);
  }

  // Zebra crosswalks near corners
  rCtx.fillStyle = 'rgba(241, 245, 249, 0.82)';
  const drawCrosswalkH = (cx: number, cy: number) => {
    for (let k = -24; k <= 24; k += 12) {
      rCtx.fillRect(cx + k, cy - 8, 6, 16);
    }
  };
  const drawCrosswalkV = (cx: number, cy: number) => {
    for (let k = -24; k <= 24; k += 12) {
      rCtx.fillRect(cx - 8, cy + k, 16, 6);
    }
  };
  // Place crosswalk bars at road entrances around the block
  drawCrosswalkH(32, 82);
  drawCrosswalkH(480, 82);
  drawCrosswalkH(32, 430);
  drawCrosswalkH(480, 430);
  drawCrosswalkV(82, 32);
  drawCrosswalkV(430, 32);
  drawCrosswalkV(82, 480);
  drawCrosswalkV(430, 480);

  const roadTile = configureColorTex(roadCanvas, aniso, 8, 8);

  // 2. Sidewalk concrete paver texture
  const [swCanvas, swCtx] = makeCanvas(256, 256);
  swCtx.fillStyle = '#9aa3af';
  swCtx.fillRect(0, 0, 256, 256);
  swCtx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
  swCtx.lineWidth = 2;
  for (let g = 0; g <= 256; g += 32) {
    swCtx.beginPath();
    swCtx.moveTo(g, 0);
    swCtx.lineTo(g, 256);
    swCtx.stroke();
    swCtx.beginPath();
    swCtx.moveTo(0, g);
    swCtx.lineTo(256, g);
    swCtx.stroke();
  }
  const sidewalk = configureColorTex(swCanvas, aniso, 4, 4);

  // 3. Park grass texture
  const [grCanvas, grCtx] = makeCanvas(256, 256);
  grCtx.fillStyle = '#3f8f4e';
  grCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    grCtx.fillStyle = Math.random() > 0.5 ? '#4ca35c' : '#327840';
    grCtx.fillRect(x, y, 3, 3);
  }
  const grass = configureColorTex(grCanvas, aniso, 3, 3);

  // 4. Marina wooden boardwalk texture
  const [bwCanvas, bwCtx] = makeCanvas(256, 256);
  bwCtx.fillStyle = '#9c7149';
  bwCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    bwCtx.fillStyle = y % 32 === 0 ? '#8c633e' : '#a87c53';
    bwCtx.fillRect(0, y, 256, 14);
    bwCtx.fillStyle = '#5c3f26';
    bwCtx.fillRect(0, y + 14, 256, 2);
  }
  const boardwalk = configureColorTex(bwCanvas, aniso, 10, 2);

  // 5. Building facade color + emissive window maps (3 distinct architectural styles)
  const buildingFacades: THREE.CanvasTexture[] = [];
  const buildingEmissives: THREE.CanvasTexture[] = [];
  const facadeThemes = [
    { wall: '#d6d3cb', frame: '#78716c', glass: '#3b5268', lit: '#fde68a' },
    { wall: '#334155', frame: '#1e293b', glass: '#475569', lit: '#bae6fd' },
    { wall: '#e2b89b', frame: '#9a6b4c', glass: '#3f4e5c', lit: '#fed7aa' },
  ];

  facadeThemes.forEach((theme) => {
    const [fCan, fCtx] = makeCanvas(256, 256);
    const [eCan, eCtx] = makeCanvas(256, 256);

    fCtx.fillStyle = theme.wall;
    fCtx.fillRect(0, 0, 256, 256);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, 256, 256);

    const cols = 6;
    const rows = 8;
    const cellW = 256 / cols;
    const cellH = 256 / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = c * cellW + 7;
        const wy = r * cellH + 6;
        const ww = cellW - 14;
        const wh = cellH - 12;

        fCtx.fillStyle = theme.frame;
        fCtx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
        fCtx.fillStyle = theme.glass;
        fCtx.fillRect(wx, wy, ww, wh);

        // ~58% of windows lit at night
        if (Math.random() < 0.58) {
          eCtx.fillStyle = theme.lit;
          eCtx.fillRect(wx, wy, ww, wh);
        }
      }
    }

    const fTex = configureColorTex(fCan, aniso, 1, 1);
    const eTex = configureColorTex(eCan, aniso, 1, 1);
    buildingFacades.push(fTex);
    buildingEmissives.push(eTex);
  });

  // 6. Soft radial contact shadow texture
  const [shCanvas, shCtx] = makeCanvas(128, 128);
  const grad = shCtx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  // 7. Procedural Windshield Crack Overlays (Minor & Heavy Spiderweb)
  const buildCrackTex = (dense: boolean): THREE.CanvasTexture => {
    const [cCan, cCtx] = makeCanvas(256, 256);
    cCtx.clearRect(0, 0, 256, 256);
    const ox = dense ? 112 : 164;
    const oy = dense ? 128 : 96;
    const rays = dense ? 22 : 9;
    cCtx.strokeStyle = dense ? 'rgba(241, 245, 249, 0.92)' : 'rgba(226, 232, 240, 0.82)';
    for (let r = 0; r < rays; r++) {
      const ang = (r / rays) * Math.PI * 2 + (r % 3) * 0.14;
      const len = dense ? 65 + (r % 4) * 28 : 28 + (r % 3) * 18;
      cCtx.lineWidth = dense && r % 3 === 0 ? 2.4 : 1.3;
      cCtx.beginPath();
      cCtx.moveTo(ox, oy);
      let px = ox;
      let py = oy;
      const steps = 4;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const jit = ((s * 37 + r * 19) % 10 - 5) * (dense ? 1.8 : 1.1);
        px = ox + Math.cos(ang) * len * t + jit;
        py = oy + Math.sin(ang) * len * t - jit * 0.6;
        cCtx.lineTo(px, py);
      }
      cCtx.stroke();
    }
    if (dense) {
      cCtx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
      cCtx.lineWidth = 1.2;
      for (const rad of [22, 46, 76, 106]) {
        cCtx.beginPath();
        cCtx.arc(ox, oy, rad, 0, Math.PI * 2);
        cCtx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(cCan);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };
  const crackMinor = buildCrackTex(false);
  const crackHeavy = buildCrackTex(true);

  // 8. Procedural Scratches, Scuffs, Mud & Soot Overlay
  const [gCan, gCtx] = makeCanvas(256, 256);
  gCtx.clearRect(0, 0, 256, 256);
  // Mud & dust splatter along lower border & corners
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const rad = 1 + Math.random() * 4.5;
    gCtx.fillStyle =
      i % 3 === 0
        ? 'rgba(55, 42, 30, 0.34)'
        : i % 3 === 1
        ? 'rgba(24, 24, 27, 0.42)'
        : 'rgba(120, 113, 108, 0.25)';
    gCtx.beginPath();
    gCtx.arc(x, y, rad, 0, Math.PI * 2);
    gCtx.fill();
  }
  // Exposed bare metal / deep paint scratches
  for (let i = 0; i < 42; i++) {
    const x = Math.random() * 220 + 18;
    const y = Math.random() * 220 + 18;
    const len = 14 + Math.random() * 52;
    const ang = (Math.random() - 0.5) * 0.65;
    gCtx.strokeStyle = i % 2 === 0 ? 'rgba(203, 213, 225, 0.85)' : 'rgba(15, 23, 42, 0.78)';
    gCtx.lineWidth = i % 4 === 0 ? 2.2 : 1.1;
    gCtx.beginPath();
    gCtx.moveTo(x, y);
    gCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    gCtx.stroke();
  }
  const damageGrime = new THREE.CanvasTexture(gCan);
  damageGrime.colorSpace = THREE.SRGBColorSpace;
  damageGrime.needsUpdate = true;

  // 9. High-DPI Instrument Cluster Dial Strip for Vehicle Interior
  const [dCan, dCtx] = makeCanvas(256, 64);
  dCtx.fillStyle = '#05080f';
  dCtx.fillRect(0, 0, 256, 64);
  // Subtle carbon backing border
  dCtx.strokeStyle = '#1e293b';
  dCtx.lineWidth = 3;
  dCtx.strokeRect(2, 2, 252, 60);
  // Left Tachometer & Right Speedometer
  for (const [cx, accent, needleAng] of [
    [54, '#f97316', -0.45],
    [202, '#38bdf8', -0.85],
  ] as const) {
    dCtx.strokeStyle = '#1e293b';
    dCtx.lineWidth = 5;
    dCtx.beginPath();
    dCtx.arc(cx, 34, 22, Math.PI * 0.78, Math.PI * 2.22);
    dCtx.stroke();
    dCtx.strokeStyle = accent;
    dCtx.lineWidth = 3;
    dCtx.beginPath();
    dCtx.arc(cx, 34, 22, Math.PI * 0.78, Math.PI * 1.92);
    dCtx.stroke();
    // Redline zone
    dCtx.strokeStyle = '#ef4444';
    dCtx.lineWidth = 3.5;
    dCtx.beginPath();
    dCtx.arc(cx, 34, 22, Math.PI * 1.92, Math.PI * 2.22);
    dCtx.stroke();
    // Needle
    dCtx.strokeStyle = '#f8fafc';
    dCtx.lineWidth = 2.2;
    dCtx.beginPath();
    dCtx.moveTo(cx, 34);
    dCtx.lineTo(cx + Math.cos(needleAng) * 18, 34 + Math.sin(needleAng) * 18);
    dCtx.stroke();
    dCtx.fillStyle = '#e2e8f0';
    dCtx.beginPath();
    dCtx.arc(cx, 34, 3.2, 0, Math.PI * 2);
    dCtx.fill();
  }
  // Center digital telemetry display
  dCtx.fillStyle = '#0f172a';
  dCtx.fillRect(94, 10, 68, 44);
  dCtx.strokeStyle = '#38bdf8';
  dCtx.lineWidth = 1.5;
  dCtx.strokeRect(94, 10, 68, 44);
  dCtx.fillStyle = '#38bdf8';
  dCtx.font = 'bold 16px monospace';
  dCtx.textAlign = 'center';
  dCtx.fillText('GT', 128, 30);
  dCtx.fillStyle = '#22c55e';
  dCtx.fillRect(102, 40, 52, 5);
  const gaugeCluster = new THREE.CanvasTexture(dCan);
  gaugeCluster.colorSpace = THREE.SRGBColorSpace;
  gaugeCluster.anisotropy = aniso;
  gaugeCluster.needsUpdate = true;

  // 10. Performance Tire Chevron Tread Texture
  const [trCanvas, trCtx] = makeCanvas(256, 128);
  trCtx.fillStyle = '#18191c';
  trCtx.fillRect(0, 0, 256, 128);
  // Circumferential rain grooves
  trCtx.fillStyle = '#090a0c';
  for (const gy of [28, 52, 76, 100]) {
    trCtx.fillRect(0, gy - 2, 256, 4);
  }
  // Directional V-chevron tread blocks
  trCtx.strokeStyle = '#0d0e11';
  trCtx.lineWidth = 5;
  for (let x = -32; x < 288; x += 24) {
    trCtx.beginPath();
    trCtx.moveTo(x, 6);
    trCtx.lineTo(x + 18, 64);
    trCtx.lineTo(x, 122);
    trCtx.stroke();
  }
  // Slight rubber highlight ribs
  trCtx.fillStyle = 'rgba(148, 163, 184, 0.08)';
  for (let x = 8; x < 256; x += 24) {
    trCtx.fillRect(x, 12, 10, 104);
  }
  const tireTread = configureColorTex(trCanvas, aniso, 4, 1);

  // 11. 2x2 Twill Carbon Fiber Weave Texture
  const [cbCanvas, cbCtx] = makeCanvas(64, 64);
  cbCtx.fillStyle = '#111317';
  cbCtx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const diag = ((x + y) / 8) % 2 === 0;
      cbCtx.fillStyle = diag ? '#22262e' : '#16191f';
      cbCtx.fillRect(x, y, 7, 7);
    }
  }
  const carbonWeave = configureColorTex(cbCanvas, aniso, 6, 6);

  // 12. Center Console Infotainment / Nav Display
  const [navCan, navCtx] = makeCanvas(128, 64);
  navCtx.fillStyle = '#070b14';
  navCtx.fillRect(0, 0, 128, 64);
  navCtx.strokeStyle = '#1e293b';
  navCtx.lineWidth = 2;
  navCtx.strokeRect(2, 2, 124, 60);
  // Subtle map grid lines
  navCtx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  navCtx.lineWidth = 1;
  for (let g = 16; g < 120; g += 20) {
    navCtx.beginPath();
    navCtx.moveTo(g, 6);
    navCtx.lineTo(g, 58);
    navCtx.stroke();
  }
  for (let g = 14; g < 60; g += 16) {
    navCtx.beginPath();
    navCtx.moveTo(6, g);
    navCtx.lineTo(122, g);
    navCtx.stroke();
  }
  // Route highlight & telemetry bar
  navCtx.strokeStyle = '#f97316';
  navCtx.lineWidth = 2.5;
  navCtx.beginPath();
  navCtx.moveTo(14, 48);
  navCtx.lineTo(48, 34);
  navCtx.lineTo(84, 34);
  navCtx.lineTo(108, 16);
  navCtx.stroke();
  navCtx.fillStyle = '#38bdf8';
  navCtx.fillRect(10, 10, 28, 6);
  const infotainmentScreen = new THREE.CanvasTexture(navCan);
  infotainmentScreen.colorSpace = THREE.SRGBColorSpace;
  infotainmentScreen.anisotropy = aniso;
  infotainmentScreen.needsUpdate = true;

  // 13. Solara Bay Crown License Plate
  const [lpCan, lpCtx] = makeCanvas(128, 64);
  lpCtx.fillStyle = '#090d16';
  lpCtx.fillRect(0, 0, 128, 64);
  lpCtx.strokeStyle = '#f8fafc';
  lpCtx.lineWidth = 3;
  lpCtx.strokeRect(3, 3, 122, 58);
  // Minimal crown glyph
  lpCtx.fillStyle = '#e2e8f0';
  lpCtx.beginPath();
  lpCtx.moveTo(50, 26);
  lpCtx.lineTo(52, 13);
  lpCtx.lineTo(58, 20);
  lpCtx.lineTo(64, 10);
  lpCtx.lineTo(70, 20);
  lpCtx.lineTo(76, 13);
  lpCtx.lineTo(78, 26);
  lpCtx.closePath();
  lpCtx.fill();
  lpCtx.fillStyle = '#f8fafc';
  lpCtx.font = 'bold 14px sans-serif';
  lpCtx.textAlign = 'center';
  lpCtx.fillText('SOLARA BAY', 64, 48);
  const licensePlateSolara = new THREE.CanvasTexture(lpCan);
  licensePlateSolara.colorSpace = THREE.SRGBColorSpace;
  licensePlateSolara.anisotropy = aniso;
  licensePlateSolara.needsUpdate = true;

  // 14. Mutungo Dusty Murram Road (red-orange laterite with worn dual tire tracks & gravel)
  const [murCan, murCtx] = makeCanvas(256, 256);
  murCtx.fillStyle = '#9a5837';
  murCtx.fillRect(0, 0, 256, 256);
  // Dusty pale edges & darker compacted tire tracks along V
  const edgeGrad = murCtx.createLinearGradient(0, 0, 256, 0);
  edgeGrad.addColorStop(0, 'rgba(130, 82, 52, 0.72)');
  edgeGrad.addColorStop(0.14, 'rgba(164, 99, 64, 0.25)');
  edgeGrad.addColorStop(0.32, 'rgba(105, 56, 33, 0.48)');
  edgeGrad.addColorStop(0.5, 'rgba(158, 92, 58, 0.15)');
  edgeGrad.addColorStop(0.68, 'rgba(105, 56, 33, 0.48)');
  edgeGrad.addColorStop(0.86, 'rgba(164, 99, 64, 0.25)');
  edgeGrad.addColorStop(1, 'rgba(130, 82, 52, 0.72)');
  murCtx.fillStyle = edgeGrad;
  murCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = Math.random();
    murCtx.fillStyle =
      shade > 0.68
        ? 'rgba(196, 128, 86, 0.42)'
        : shade > 0.34
        ? 'rgba(116, 63, 38, 0.45)'
        : 'rgba(72, 42, 26, 0.38)';
    murCtx.fillRect(x, y, 2 + Math.random() * 2, 2 + Math.random() * 2);
  }
  const murramRoad = configureColorTex(murCan, aniso, 1, 1);

  // 15. Mutungo Weathered / Patched Tarmac Road
  const [wtCan, wtCtx] = makeCanvas(256, 256);
  wtCtx.fillStyle = '#474a50';
  wtCtx.fillRect(0, 0, 256, 256);
  // Murram dust blown across road edges
  const dustEdge = wtCtx.createLinearGradient(0, 0, 256, 0);
  dustEdge.addColorStop(0, 'rgba(154, 88, 55, 0.88)');
  dustEdge.addColorStop(0.14, 'rgba(142, 86, 58, 0.28)');
  dustEdge.addColorStop(0.5, 'rgba(60, 64, 70, 0)');
  dustEdge.addColorStop(0.86, 'rgba(142, 86, 58, 0.28)');
  dustEdge.addColorStop(1, 'rgba(154, 88, 55, 0.88)');
  wtCtx.fillStyle = dustEdge;
  wtCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 54 + Math.floor(Math.random() * 34);
    wtCtx.fillStyle = `rgba(${v + 4},${v + 2},${v},0.45)`;
    wtCtx.fillRect(x, y, 2, 2);
  }
  // Occasional red-earth repair patches & surface cracks
  wtCtx.fillStyle = 'rgba(128, 72, 45, 0.45)';
  wtCtx.fillRect(64, 48, 34, 24);
  wtCtx.fillRect(148, 166, 42, 28);
  wtCtx.strokeStyle = 'rgba(26, 28, 32, 0.6)';
  wtCtx.lineWidth = 1.4;
  for (let c = 0; c < 6; c++) {
    wtCtx.beginPath();
    const sx = 45 + c * 28;
    const sy = (c * 43) % 230;
    wtCtx.moveTo(sx, sy);
    wtCtx.lineTo(sx + 16, sy + 20);
    wtCtx.lineTo(sx + 8, sy + 36);
    wtCtx.stroke();
  }
  const wornTarmac = configureColorTex(wtCan, aniso, 1, 1);

  // 16. Mutungo Red Laterite & Scrub Earth Terrain Texture
  const [ltCan, ltCtx] = makeCanvas(256, 256);
  ltCtx.fillStyle = '#8b5134';
  ltCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = Math.random();
    ltCtx.fillStyle =
      r > 0.72
        ? 'rgba(166, 102, 64, 0.45)'
        : r > 0.35
        ? 'rgba(104, 58, 34, 0.45)'
        : 'rgba(88, 112, 54, 0.22)';
    ltCtx.fillRect(x, y, 3, 3);
  }
  const lateriteTerrain = configureColorTex(ltCan, aniso, 22, 22);

  // 17. Corrugated Iron Sheet (Mabaati) Grayscale Albedo Texture (tinted per roof material)
  const [irCan, irCtx] = makeCanvas(128, 128);
  irCtx.fillStyle = '#d4d4d8';
  irCtx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 8) {
    const g = irCtx.createLinearGradient(x, 0, x + 8, 0);
    g.addColorStop(0, '#9ca3af');
    g.addColorStop(0.5, '#f4f4f5');
    g.addColorStop(1, '#71717a');
    irCtx.fillStyle = g;
    irCtx.fillRect(x, 0, 8, 128);
  }
  // Horizontal sheet overlap seams & weathering speckles
  irCtx.fillStyle = 'rgba(39, 39, 42, 0.25)';
  irCtx.fillRect(0, 62, 128, 2);
  for (let i = 0; i < 240; i++) {
    irCtx.fillStyle = Math.random() > 0.5 ? 'rgba(82, 54, 38, 0.22)' : 'rgba(255,255,255,0.12)';
    irCtx.fillRect(Math.random() * 128, Math.random() * 128, 3, 2);
  }
  const corrugatedIron = configureColorTex(irCan, aniso, 3, 2);

  // 18. Raw Cinderblock / Unfinished Masonry Texture
  const [cbCan, cbCtx] = makeCanvas(128, 128);
  cbCtx.fillStyle = '#8b9097';
  cbCtx.fillRect(0, 0, 128, 128);
  cbCtx.strokeStyle = '#5b6067';
  cbCtx.lineWidth = 2;
  for (let y = 0; y < 128; y += 16) {
    cbCtx.beginPath();
    cbCtx.moveTo(0, y);
    cbCtx.lineTo(128, y);
    cbCtx.stroke();
    const offset = (y / 16) % 2 === 0 ? 0 : 16;
    for (let x = offset; x < 128; x += 32) {
      cbCtx.beginPath();
      cbCtx.moveTo(x, y);
      cbCtx.lineTo(x, y + 16);
      cbCtx.stroke();
    }
  }
  for (let i = 0; i < 650; i++) {
    cbCtx.fillStyle = Math.random() > 0.5 ? 'rgba(60,64,70,0.2)' : 'rgba(210,214,220,0.15)';
    cbCtx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const cinderblockWall = configureColorTex(cbCan, aniso, 2, 2);

  // 19. Weathered Plastered Masonry Wall (with dusty lower splashback)
  const [plCan, plCtx] = makeCanvas(128, 128);
  plCtx.fillStyle = '#e8e4dc';
  plCtx.fillRect(0, 0, 128, 128);
  const splash = plCtx.createLinearGradient(0, 92, 0, 128);
  splash.addColorStop(0, 'rgba(138, 82, 52, 0)');
  splash.addColorStop(1, 'rgba(128, 72, 42, 0.36)');
  plCtx.fillStyle = splash;
  plCtx.fillRect(0, 92, 128, 36);
  for (let i = 0; i < 500; i++) {
    plCtx.fillStyle = Math.random() > 0.5 ? 'rgba(120,113,108,0.1)' : 'rgba(255,255,255,0.14)';
    plCtx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const mutungoPlaster = configureColorTex(plCan, aniso, 1, 1);
  mutungoPlaster.wrapT = THREE.ClampToEdgeWrapping;

  return {
    roadTile,
    sidewalk,
    grass,
    boardwalk,
    buildingFacades,
    buildingEmissives,
    contactShadow,
    crackMinor,
    crackHeavy,
    damageGrime,
    gaugeCluster,
    tireTread,
    carbonWeave,
    infotainmentScreen,
    licensePlateSolara,
    murramRoad,
    wornTarmac,
    lateriteTerrain,
    corrugatedIron,
    cinderblockWall,
    mutungoPlaster,
    dispose: () => {
      roadTile.dispose();
      sidewalk.dispose();
      grass.dispose();
      boardwalk.dispose();
      buildingFacades.forEach((t) => t.dispose());
      buildingEmissives.forEach((t) => t.dispose());
      contactShadow.dispose();
      crackMinor.dispose();
      crackHeavy.dispose();
      damageGrime.dispose();
      gaugeCluster.dispose();
      tireTread.dispose();
      carbonWeave.dispose();
      infotainmentScreen.dispose();
      licensePlateSolara.dispose();
      murramRoad.dispose();
      wornTarmac.dispose();
      lateriteTerrain.dispose();
      corrugatedIron.dispose();
      cinderblockWall.dispose();
      mutungoPlaster.dispose();
    },
  };
}
