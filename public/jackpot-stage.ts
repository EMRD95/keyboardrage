import * as THREE from 'three';
import type { Frame } from './koi-art.js';
import {
  JP_BUMPER, JP_HALF_W, JP_LOWER_EDGE, JP_MEDAL, JP_MEGA_CENTER_Z, JP_MEGA_TOWER_ID, JP_RADIUS, JP_SHELF_LEN,
  JP_SIDE_OPEN_Z, JP_THICK, JP_UPPER_Y, JP_WIDTH,
  type CoinEvent, type JackpotTable,
} from './jackpot-table.js';
import type { JackpotSlots } from './jackpot.js';
import { drawKrCoinFace, drawKrCoinHeight, krBackdropCanvas } from './jackpot-art.js';

// High-detail studio HDRI dome with multi-bank fluorescent ceiling ribs, warm champagne
// key strips, brushed titanium midtone walls, and soft cyan/violet arcade rim lights.
// Smooth PMREM pre-filter keeps liquid metallic coin reflections crisp with ZERO flicker!
function buildArcadeEnv(renderer: THREE.WebGLRenderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const env = new THREE.Scene();

  const domeCanvas = document.createElement('canvas');
  domeCanvas.width = 512; domeCanvas.height = 256;
  const g = domeCanvas.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.00, '#f4f8ff');
  grad.addColorStop(0.18, '#dcd2ee');
  grad.addColorStop(0.38, '#939eb8');
  grad.addColorStop(0.50, '#5a6e82');
  grad.addColorStop(0.62, '#4f8c9c');
  grad.addColorStop(0.80, '#3a344c');
  grad.addColorStop(1.00, '#221f2e');
  g.fillStyle = grad; g.fillRect(0, 0, 512, 256);
  // Subtle dark architectural mullions & studio softbox banks in upper dome so tilted
  // gold coins roll smoothly across authentic warm/cool studio contrast bands!
  for (let i = 0; i < 6; i++) {
    const x = i * (512 / 6);
    g.fillStyle = i % 2 ? 'rgba(255,244,218,0.45)' : 'rgba(220,245,255,0.40)';
    g.fillRect(x + 12, 12, 56, 48);
    g.fillStyle = 'rgba(22,26,38,0.22)';
    g.fillRect(x, 0, 10, 140);
  }
  const domeTex = new THREE.CanvasTexture(domeCanvas);
  domeTex.colorSpace = THREE.SRGBColorSpace;
  domeTex.mapping = THREE.EquirectangularReflectionMapping;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(40, 24, 16),
    new THREE.MeshBasicMaterial({ map: domeTex, side: THREE.BackSide }),
  );
  env.add(dome);

  const softCard = (w: number, h: number, color: string, intensity: number, x: number, y: number, z: number, rx = 0, ry = 0) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }),
    );
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0);
    env.add(m);
  };
  softCard(36, 10, '#fff0d0', 1.48, 0, 15, 3, Math.PI / 2, 0);
  softCard(26, 6, '#ffffff', 1.25, -10, 14, 10, Math.PI / 2.2, 0);
  softCard(26, 6, '#fff0cc', 1.25, 10, 14, 10, Math.PI / 2.2, 0);
  softCard(28, 7, '#d9f6ff', 1.15, 0, 8, -16, 0, 0);
  softCard(10, 22, '#e8d7bc', 0.92, -18, 6, 3, 0, Math.PI / 2);
  softCard(10, 22, '#c8d6e6', 0.92, 18, 6, 3, 0, -Math.PI / 2);
  softCard(34, 10, '#d8e3df', 0.55, 0, 1.5, 18, 0, Math.PI);

  const rt = pmrem.fromScene(env, 0.068);
  domeTex.dispose();
  env.traverse(obj => {
    if (obj instanceof THREE.Mesh) { obj.geometry.dispose(); (obj.material as THREE.Material).dispose(); }
  });
  pmrem.dispose();
  return rt;
}

// Anodized matte obsidian carbon playfield with etched cyan/violet micro-grid.
function makeDeckMaps() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#050811'); bg.addColorStop(0.5, '#0b1120'); bg.addColorStop(1, '#060a14');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 512);
  // Subtle geometric precision grid + faint keycap corner ticks.
  g.strokeStyle = 'rgba(125, 249, 255, 0.11)'; g.lineWidth = 1;
  const step = 64;
  for (let i = 0; i <= 512; i += step) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
  }
  g.strokeStyle = 'rgba(182, 132, 255, 0.14)'; g.lineWidth = 1.5;
  for (let y = 8; y < 512; y += step) {
    for (let x = 8; x < 512; x += step) {
      g.beginPath(); g.roundRect(x, y, step - 16, step - 16, 8); g.stroke();
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.anisotropy = 4;

  const rc = document.createElement('canvas'); rc.width = 256; rc.height = 256;
  const rg = rc.getContext('2d')!;
  rg.fillStyle = '#5c5c5c'; rg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 2) {
    const v = 72 + ((i * 29) % 28);
    rg.fillStyle = `rgb(${v},${v},${v})`; rg.fillRect(0, i, 256, 1);
  }
  const rough = new THREE.CanvasTexture(rc);
  rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
  rough.repeat.set(2, 2);
  return { map, rough };
}

function makeBrushedBump() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#7c7c7c'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i++) {
    const v = 108 + ((i * 53) % 38);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(0, i, 256, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Atlas layout inside a single 512x512 canvas per KeyboardRage coin bucket (1 draw call per bucket!):
// - Upper 448x448 centered box (x=32..480, y=0..448): crisp procedural KR token padded in rim metal
// - Bottom strip (x=0..512, y=448..512): crisp milled/reeded metallic coin edge!
const ATLAS_SIZE = 512;
const FACE_BOX = 448;
const FACE_R_UV = 0.415;
const EDGE_Y0 = 448;
const EDGE_H = 64;

function buildCoinAtlas(kind: 'brass' | 'jade' | 'ruby' | 'koi') {
  const albedoC = document.createElement('canvas');
  albedoC.width = albedoC.height = ATLAS_SIZE;
  const g = albedoC.getContext('2d')!;

  const isSilverRim = true;
  g.fillStyle = '#bccad8';
  g.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
  drawKrCoinFace(g, ATLAS_SIZE * 0.5, FACE_BOX * 0.5, FACE_BOX * 0.468, kind);

  // Paint crisp milled/reeded rim into bottom strip.
  const reeds = 72;
  for (let x = 0; x < ATLAS_SIZE; x++) {
    const wave = 0.5 + 0.5 * Math.sin((x / ATLAS_SIZE) * reeds * Math.PI * 2);
    if (isSilverRim) {
      const v = Math.round(168 + wave * 64);
      g.fillStyle = `rgb(${v - 8},${v},${v + 12})`;
    } else {
      const rv = Math.round(168 + wave * 68);
      const gv = Math.round(122 + wave * 56);
      const bv = Math.round(40 + wave * 28);
      g.fillStyle = `rgb(${rv},${gv},${bv})`;
    }
    g.fillRect(x, EDGE_Y0, 1, EDGE_H);
  }
  const edgeShade = g.createLinearGradient(0, EDGE_Y0, 0, ATLAS_SIZE);
  edgeShade.addColorStop(0, isSilverRim ? 'rgba(30,44,62,0.34)' : 'rgba(92,56,14,0.35)');
  edgeShade.addColorStop(0.22, 'rgba(255,255,255,0.14)');
  edgeShade.addColorStop(0.78, 'rgba(255,255,255,0.10)');
  edgeShade.addColorStop(1, isSilverRim ? 'rgba(24,36,52,0.38)' : 'rgba(84,48,10,0.38)');
  g.fillStyle = edgeShade;
  g.fillRect(0, EDGE_Y0, ATLAS_SIZE, EDGE_H);

  // Bake exact stamped heightmap -> separable Gaussian soften -> Sobel tangent normal map + cavity AO!
  const hC = document.createElement('canvas'); hC.width = hC.height = ATLAS_SIZE;
  const hg = hC.getContext('2d')!;
  hg.fillStyle = '#686868'; hg.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
  drawKrCoinHeight(hg, ATLAS_SIZE * 0.5, FACE_BOX * 0.5, FACE_BOX * 0.468, kind);
  const rawH = hg.getImageData(0, 0, ATLAS_SIZE, EDGE_Y0).data;
  const w = ATLAS_SIZE, hh = EDGE_Y0;
  const src = new Float32Array(w * hh);
  for (let i = 0; i < w * hh; i++) src[i] = rawH[i * 4] / 255;

  // Separable [1,2,1]/4 soften turns razor pixels into smooth minted die chamfers (zero mip shimmer!).
  const tmpH = new Float32Array(w * hh);
  const hMap = new Float32Array(w * hh);
  for (let y = 0; y < hh; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const l = src[row + (x > 0 ? x - 1 : x)];
      const m = src[row + x];
      const r = src[row + (x < w - 1 ? x + 1 : x)];
      tmpH[row + x] = (l + m * 2 + r) * 0.25;
    }
  }
  for (let y = 0; y < hh; y++) {
    const y0 = (y > 0 ? y - 1 : y) * w, y1 = y * w, y2 = (y < hh - 1 ? y + 1 : y) * w;
    for (let x = 0; x < w; x++) {
      hMap[y1 + x] = (tmpH[y0 + x] + tmpH[y1 + x] * 2 + tmpH[y2 + x]) * 0.25;
    }
  }

  // Apply subtle baked crevice cavity AO directly into albedo (zero extra UV2/shader pass!).
  const aImg = g.getImageData(0, 0, w, hh);
  const ad = aImg.data;
  const roughC = document.createElement('canvas'); roughC.width = roughC.height = ATLAS_SIZE;
  const metalC = document.createElement('canvas'); metalC.width = metalC.height = ATLAS_SIZE;
  const normC = document.createElement('canvas'); normC.width = normC.height = ATLAS_SIZE;
  const rg = roughC.getContext('2d')!;
  const mg = metalC.getContext('2d')!;
  const ng = normC.getContext('2d')!;
  const rImg = rg.createImageData(ATLAS_SIZE, ATLAS_SIZE);
  const mImg = mg.createImageData(ATLAS_SIZE, ATLAS_SIZE);
  const nImg = ng.createImageData(ATLAS_SIZE, ATLAS_SIZE);
  const rd = rImg.data, md = mImg.data, nd = nImg.data;

  const sobelStrength = kind === 'jade' || kind === 'ruby' ? 2.1 : 2.8;
  for (let y = 0; y < ATLAS_SIZE; y++) {
    for (let x = 0; x < ATLAS_SIZE; x++) {
      const o = (y * ATLAS_SIZE + x) * 4;
      if (y >= EDGE_Y0) {
        const wave = 0.5 + 0.5 * Math.sin((x / ATLAS_SIZE) * reeds * Math.PI * 2);
        const rv = Math.round((0.26 + (1 - wave) * 0.14) * 255);
        const mv = Math.round(0.89 * 255);
        rd[o] = rd[o + 1] = rd[o + 2] = rv; rd[o + 3] = 255;
        md[o] = md[o + 1] = md[o + 2] = mv; md[o + 3] = 255;
        const slope = Math.cos((x / ATLAS_SIZE) * reeds * Math.PI * 2) * 0.46;
        const nx = Math.max(-1, Math.min(1, slope));
        const nz = Math.sqrt(Math.max(0.01, 1 - nx * nx));
        nd[o] = Math.round((nx * 0.5 + 0.5) * 255);
        nd[o + 1] = 128;
        nd[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        nd[o + 3] = 255;
        continue;
      }
      const xm = x > 0 ? x - 1 : x, xp = x < w - 1 ? x + 1 : x;
      const ym = y > 0 ? y - 1 : y, yp = y < hh - 1 ? y + 1 : y;
      const tl = hMap[ym * w + xm], tc = hMap[ym * w + x], tr = hMap[ym * w + xp];
      const ml = hMap[y * w + xm], mc = hMap[y * w + x], mr = hMap[y * w + xp];
      const bl = hMap[yp * w + xm], bc = hMap[yp * w + x], br = hMap[yp * w + xp];

      // True Sobel tangent-space normal.
      const gx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * sobelStrength;
      const gy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * sobelStrength;
      const invLen = 1 / Math.sqrt(gx * gx + gy * gy + 1);
      const nx = -gx * invLen, ny = gy * invLen, nz = invLen;
      nd[o] = Math.round((nx * 0.5 + 0.5) * 255);
      nd[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nd[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nd[o + 3] = 255;

      // Subtle crevice AO around stamped letter edges & rim groove.
      const localAvg = (tl + tc + tr + ml + mr + bl + bc + br) * 0.125;
      const cavity = Math.max(0.76, Math.min(1.04, 1 - (localAvg - mc) * 1.45));
      ad[o] = Math.min(255, Math.round(ad[o] * cavity));
      ad[o + 1] = Math.min(255, Math.round(ad[o + 1] * cavity));
      ad[o + 2] = Math.min(255, Math.round(ad[o + 2] * cavity));

      // All silver PBR response: polished raised crests (~0.20-0.24) vs satin brushed silver field (~0.36-0.41)!
      const rad = Math.hypot((x - ATLAS_SIZE * 0.5) / (FACE_BOX * 0.468), (y - FACE_BOX * 0.5) / (FACE_BOX * 0.468));
      let rough = 0.38 - mc * 0.17, metal = 0.90;
      if (kind === 'koi') {
        rough = rad < 0.78 ? 0.24 - mc * 0.04 : 0.22;
        metal = 0.92;
      } else {
        rough = Math.max(0.20, Math.min(0.41, 0.41 - mc * 0.20));
        metal = 0.90;
      }
      const rv = Math.round(rough * 255);
      const mv = Math.round(metal * 255);
      rd[o] = rd[o + 1] = rd[o + 2] = rv; rd[o + 3] = 255;
      md[o] = md[o + 1] = md[o + 2] = mv; md[o + 3] = 255;
    }
  }
  g.putImageData(aImg, 0, 0);
  rg.putImageData(rImg, 0, 0);
  mg.putImageData(mImg, 0, 0);
  ng.putImageData(nImg, 0, 0);

  const setup = (c: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };
  return {
    map: setup(albedoC, true),
    roughnessMap: setup(roughC, false),
    metalnessMap: setup(metalC, false),
    normalMap: setup(normC, false),
  };
}

// High-detail 32-facet coined cylinder with a REAL physical recessed stamped inner field
// + raised outer collar rim + crisp 45° chamfer bevels + dedicated radial milled side band!
// (PhysX keeps 12-facet convex hulls -> 0 ms physics cost!)
function buildCoinGeometry() {
  const N = 32;
  const h = JP_THICK * 0.5;
  const b = JP_MEDAL.bevel;
  const r = JP_RADIUS;
  const ri = r - b;
  const hy = h - b;
  const rCollar = r * 0.81;
  const rField = r * 0.77;
  const hField = h - 0.0052;
  const uvCx = 0.5;
  const uvCy = 1 - (FACE_BOX * 0.5) / ATLAS_SIZE;
  const vEdgeTop = EDGE_H / ATLAS_SIZE - 0.008;
  const vEdgeBot = 0.008;
  const invSqrt2 = Math.SQRT1_2;

  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  const pushVert = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) => {
    const k = pos.length / 3;
    pos.push(x, y, z); norm.push(nx, ny, nz); uv.push(u, v);
    return k;
  };
  const faceUV = (x: number, z: number): [number, number] => [
    uvCx + (x / r) * FACE_R_UV,
    uvCy + (z / r) * FACE_R_UV,
  ];
  const cosT: number[] = [], sinT: number[] = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    cosT.push(Math.cos(a)); sinT.push(Math.sin(a));
  }

  // 1a. Top recessed flat field (0 -> rField at +hField).
  const topCenter = pushVert(0, hField, 0, 0, 1, 0, uvCx, uvCy);
  const topField: number[] = [];
  for (let i = 0; i <= N; i++) {
    const x = rField * cosT[i], z = rField * sinT[i];
    const [u, v] = faceUV(x, z);
    topField.push(pushVert(x, hField, z, 0, 1, 0, u, v));
  }
  for (let i = 0; i < N; i++) idx.push(topCenter, topField[i + 1], topField[i]);

  // 1b. Top inner collar step (catches crisp angled highlight around the stamped field!).
  const tcIn: number[] = [], tcOut: number[] = [];
  for (let i = 0; i <= N; i++) {
    const c = cosT[i], s = sinT[i];
    const nx = -c * invSqrt2, ny = invSqrt2, nz = -s * invSqrt2;
    const [uA, vA] = faceUV(rCollar * c, rCollar * s);
    const [uB, vB] = faceUV(rField * c, rField * s);
    tcOut.push(pushVert(rCollar * c, h, rCollar * s, nx, ny, nz, uA, vA));
    tcIn.push(pushVert(rField * c, hField, rField * s, nx, ny, nz, uB, vB));
  }
  for (let i = 0; i < N; i++) {
    idx.push(tcOut[i], tcIn[i + 1], tcOut[i + 1], tcOut[i], tcIn[i], tcIn[i + 1]);
  }

  // 1c. Top raised outer flat collar rim (rCollar -> ri at +h).
  const trIn: number[] = [], trOut: number[] = [];
  for (let i = 0; i <= N; i++) {
    const c = cosT[i], s = sinT[i];
    const [uA, vA] = faceUV(rCollar * c, rCollar * s);
    const [uB, vB] = faceUV(ri * c, ri * s);
    trIn.push(pushVert(rCollar * c, h, rCollar * s, 0, 1, 0, uA, vA));
    trOut.push(pushVert(ri * c, h, ri * s, 0, 1, 0, uB, vB));
  }
  for (let i = 0; i < N; i++) {
    idx.push(trIn[i], trOut[i + 1], trOut[i], trIn[i], trIn[i + 1], trOut[i + 1]);
  }

  // 2a. Bottom recessed flat field (0 -> rField at -hField).
  const botCenter = pushVert(0, -hField, 0, 0, -1, 0, uvCx, uvCy);
  const botField: number[] = [];
  for (let i = 0; i <= N; i++) {
    const x = rField * cosT[i], z = rField * sinT[i];
    const [u, v] = faceUV(x, z);
    botField.push(pushVert(x, -hField, z, 0, -1, 0, u, v));
  }
  for (let i = 0; i < N; i++) idx.push(botCenter, botField[i], botField[i + 1]);

  // 2b. Bottom raised outer flat collar rim (rCollar -> ri at -h).
  const brIn: number[] = [], brOut: number[] = [];
  for (let i = 0; i <= N; i++) {
    const c = cosT[i], s = sinT[i];
    const [uA, vA] = faceUV(rCollar * c, rCollar * s);
    const [uB, vB] = faceUV(ri * c, ri * s);
    brIn.push(pushVert(rCollar * c, -h, rCollar * s, 0, -1, 0, uA, vA));
    brOut.push(pushVert(ri * c, -h, ri * s, 0, -1, 0, uB, vB));
  }
  for (let i = 0; i < N; i++) {
    idx.push(brIn[i], brOut[i], brOut[i + 1], brIn[i], brOut[i + 1], brIn[i + 1]);
  }

  // 2c. Bottom inner collar step.
  const bcIn: number[] = [], bcOut: number[] = [];
  for (let i = 0; i <= N; i++) {
    const c = cosT[i], s = sinT[i];
    const nx = -c * invSqrt2, ny = -invSqrt2, nz = -s * invSqrt2;
    const [uA, vA] = faceUV(rCollar * c, rCollar * s);
    const [uB, vB] = faceUV(rField * c, rField * s);
    bcOut.push(pushVert(rCollar * c, -h, rCollar * s, nx, ny, nz, uA, vA));
    bcIn.push(pushVert(rField * c, -hField, rField * s, nx, ny, nz, uB, vB));
  }
  for (let i = 0; i < N; i++) {
    idx.push(bcOut[i], bcOut[i + 1], bcIn[i + 1], bcOut[i], bcIn[i + 1], bcIn[i]);
  }

  // 3. Top outer chamfer bevel ring (non-degenerate UV range).
  const vBevelTopA = vEdgeTop;
  const vBevelTopB = vEdgeTop - 0.014;
  const vBevelBotA = vEdgeBot + 0.014;
  const vBevelBotB = vEdgeBot;
  const tbA: number[] = [], tbB: number[] = [];
  for (let i = 0; i <= N; i++) {
    const c = cosT[i], s = sinT[i];
    const nx = c * invSqrt2, ny = invSqrt2, nz = s * invSqrt2;
    const u = i / N;
    tbA.push(pushVert(ri * c, h, ri * s, nx, ny, nz, u, vBevelTopA));
    tbB.push(pushVert(r * c, hy, r * s, nx, ny, nz, u, vBevelTopB));
  }
  for (let i = 0; i < N; i++) {
    idx.push(tbA[i], tbA[i + 1], tbB[i + 1], tbA[i], tbB[i + 1], tbB[i]);
  }

  // 4. Vertical milled side rim (pure radial normal, wraps reeding seamlessly).
  const sT: number[] = [], sB: number[] = [];
  for (let i = 0; i <= N; i++) {
    const c = cosT[i], s = sinT[i];
    const u = i / N;
    sT.push(pushVert(r * c, hy, r * s, c, 0, s, u, vBevelTopB));
    sB.push(pushVert(r * c, -hy, r * s, c, 0, s, u, vBevelBotA));
  }
  for (let i = 0; i < N; i++) {
    idx.push(sT[i], sT[i + 1], sB[i + 1], sT[i], sB[i + 1], sB[i]);
  }

  // 5. Bottom outer chamfer bevel ring.
  const bbA: number[] = [], bbB: number[] = [];
  for (let i = 0; i <= N; i++) {
    const c = cosT[i], s = sinT[i];
    const nx = c * invSqrt2, ny = -invSqrt2, nz = s * invSqrt2;
    const u = i / N;
    bbA.push(pushVert(r * c, -hy, r * s, nx, ny, nz, u, vBevelBotA));
    bbB.push(pushVert(ri * c, -h, ri * s, nx, ny, nz, u, vBevelBotB));
  }
  for (let i = 0; i < N; i++) {
    idx.push(bbA[i], bbA[i + 1], bbB[i + 1], bbA[i], bbB[i + 1], bbB[i]);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

type Spark = {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; maxLife: number;
  size: number; color: THREE.Color;
};

const MAX_SPARKS = 140;
const MAX_PER_BUCKET = 2600;
const COL_WIN_A = new THREE.Color('#d9b97e');
const COL_WIN_B = new THREE.Color('#efe7d8');
const COL_CHUTE_A = new THREE.Color('#e6c990');
const COL_CHUTE_B = new THREE.Color('#cfd8e2');
const COL_HOPPER_A = new THREE.Color('#5ea383');
const COL_HOPPER_B = new THREE.Color('#8bc4a8');
const COL_BULB_WIN_A = new THREE.Color('#e6c47e');
const COL_BULB_WIN_B = new THREE.Color('#fff7e6');
const COL_BULB_IDLE_A = new THREE.Color('#d2c2a3');
const COL_BULB_IDLE_B = new THREE.Color('#9db1c4');

export class JackpotStage {
  readonly scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.5, 160);
  private envRT: THREE.WebGLRenderTarget;
  private bgMesh: THREE.Mesh;
  private bgMat: THREE.MeshBasicMaterial;
  private bgWide: THREE.Texture;
  private bgTall: THREE.Texture;
  private upperDeck: THREE.Group;
  private leftGate: THREE.Mesh;
  private rightGate: THREE.Mesh;
  private hopperGlowMat: THREE.MeshBasicMaterial;
  private chuteGlowMat: THREE.MeshBasicMaterial;
  private slotLight: THREE.PointLight;
  private hopperLight: THREE.PointLight;
  private coinGeo: THREE.BufferGeometry;
  private coinMeshes: THREE.InstancedMesh[] = [];
  private coinMats: THREE.MeshStandardMaterial[] = [];
  private bulbMesh: THREE.InstancedMesh;
  private bulbPositions: THREE.Vector3[] = [];
  private sparkMesh: THREE.InstancedMesh;
  private sparks: Spark[] = [];
  private hatchRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private baseCam = new THREE.Vector3(0, 17, 30);
  private shake = 0;
  private dummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();
  private tmpQuat = new THREE.Quaternion();
  private tmpPos = new THREE.Vector3();
  private tmpScale = new THREE.Vector3(1, 1, 1);
  private tmpMat = new THREE.Matrix4();
  private time = 0;
  private disposables: { dispose(): void }[] = [];

  constructor(renderer: THREE.WebGLRenderer) {
    this.envRT = buildArcadeEnv(renderer);
    this.scene.environment = this.envRT.texture;
    this.disposables.push(this.envRT);

    // Pure KeyboardRage obsidian cyber-void stage backdrop (zero fish!).
    this.bgWide = new THREE.CanvasTexture(krBackdropCanvas(false));
    this.bgWide.colorSpace = THREE.SRGBColorSpace;
    this.bgWide.needsUpdate = true;
    this.bgTall = new THREE.CanvasTexture(krBackdropCanvas(true));
    this.bgTall.colorSpace = THREE.SRGBColorSpace;
    this.bgTall.needsUpdate = true;
    this.bgMat = new THREE.MeshBasicMaterial({ map: this.bgWide, depthWrite: false, depthTest: false, toneMapped: false });
    this.bgMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.bgMat);
    this.bgMesh.renderOrder = -100;
    this.scene.add(this.bgMesh);
    this.disposables.push(this.bgWide, this.bgTall, this.bgMat, this.bgMesh.geometry);

    // Balanced KeyboardRage studio lighting: crisp neutral key + cool cyan/violet rim + warm gold fills.
    const hemi = new THREE.HemisphereLight('#dceeff', '#463352', 1.18);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight('#fff5e6', 1.85);
    key.position.set(-9.5, 22, 13.5);
    key.target.position.set(0, 0.3, 6.2);
    this.scene.add(key.target);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 6;
    key.shadow.camera.far = 44;
    key.shadow.camera.left = -10.8; key.shadow.camera.right = 10.8;
    key.shadow.camera.top = 8.4; key.shadow.camera.bottom = -8.4;
    key.shadow.bias = -0.0007;
    key.shadow.normalBias = 0.022;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight('#d4c5ae', 0.65);
    rim.position.set(11, 9, -12);
    this.scene.add(rim);

    this.slotLight = new THREE.PointLight('#fff0d9', 9.5, 36, 1.35);
    this.slotLight.position.set(0, 9.6, 2.4);
    this.scene.add(this.slotLight);

    for (const s of [-1, 1]) {
      const stripFill = new THREE.PointLight(s < 0 ? '#f0dcc0' : '#c9d6e4', 5.0, 22, 1.5);
      stripFill.position.set(s * 9.6, 4.4, 8.6);
      this.scene.add(stripFill);
    }

    this.hopperLight = new THREE.PointLight('#79ba9b', 10, 14, 1.6);
    this.hopperLight.position.set(0, 0.3, JP_LOWER_EDGE + 0.45);
    this.scene.add(this.hopperLight);

    for (const s of [-1, 1]) {
      const redLight = new THREE.PointLight('#ba6669', 3.4, 7.5, 1.8);
      redLight.position.set(s * (JP_HALF_W - 0.6), 0.15, JP_LOWER_EDGE - 0.4);
      this.scene.add(redLight);
    }

    // Shared anodized carbon & brushed titanium PBR materials.
    const deckMaps = makeDeckMaps();
    const metalBump = makeBrushedBump();
    const deckMat = new THREE.MeshStandardMaterial({
      map: deckMaps.map, roughnessMap: deckMaps.rough, metalness: 0.56, roughness: 0.32,
    });
    const lacquerMat = new THREE.MeshPhysicalMaterial({
      color: '#111624', roughness: 0.30, metalness: 0.72,
      clearcoat: 0.65, clearcoatRoughness: 0.18, bumpMap: metalBump, bumpScale: 0.015,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#c9d6e8', metalness: 0.92, roughness: 0.24,
    });
    const darkBrassMat = new THREE.MeshStandardMaterial({
      color: '#394459', metalness: 0.85, roughness: 0.30,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#dce4ec', transparent: true, opacity: 0.10, roughness: 0.06, metalness: 0.10,
      depthWrite: false,
    });
    this.hopperGlowMat = new THREE.MeshBasicMaterial({ color: '#6cb393', toneMapped: false });
    this.chuteGlowMat = new THREE.MeshBasicMaterial({ color: '#d8cfc0', toneMapped: false });
    this.disposables.push(deckMaps.map, deckMaps.rough, metalBump, deckMat, lacquerMat, brassMat, darkBrassMat, glassMat, this.hopperGlowMat, this.chuteGlowMat);

    // 1. Fixed LOWER playfield deck (top surface EXACTLY at y = 0.000).
    const lowerMesh = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH, 0.72, JP_LOWER_EDGE), deckMat);
    lowerMesh.position.set(0, -0.36, JP_LOWER_EDGE / 2);
    lowerMesh.receiveShadow = true;
    this.scene.add(lowerMesh);

    // Sleek brass front lip accent trimming the edge of the lower deck.
    const lipTrim = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH + 0.1, 0.16, 0.14), brassMat);
    lipTrim.position.set(0, -0.07, JP_LOWER_EDGE + 0.02);
    this.scene.add(lipTrim);

    // Physical sloped brushed-titanium retaining lip ("butée") synced 1:1 with PhysX JP_BUMPER!
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH, JP_BUMPER.hy * 2, JP_BUMPER.hz * 2), brassMat);
    frontBumper.position.set(0, JP_BUMPER.y, JP_BUMPER.z);
    frontBumper.rotation.x = -JP_BUMPER.tilt;
    frontBumper.castShadow = true;
    frontBumper.receiveShadow = true;
    this.scene.add(frontBumper);
    const bumperEdge = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH + 0.04, 0.024, 0.045), this.hopperGlowMat);
    bumperEdge.position.set(0, JP_BUMPER.y + JP_BUMPER.hy * Math.cos(JP_BUMPER.tilt) + JP_BUMPER.hz * Math.sin(JP_BUMPER.tilt), JP_LOWER_EDGE + 0.01);
    this.scene.add(bumperEdge);

    // 2. Front FUNNEL Apron: generous central glowing JADE hopper + sleek compact dark-ruby corner slots!
    const apronH = 1.65, apronZ = JP_LOWER_EDGE + 0.75;
    const wellBack = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH + 1.8, apronH + 0.8, 0.4), lacquerMat);
    wellBack.position.set(0, -apronH - 0.1, apronZ + 0.65);
    this.scene.add(wellBack);

    const centerHopper = new THREE.Mesh(
      new THREE.BoxGeometry(JP_WIDTH * 0.64, apronH, 0.18),
      new THREE.MeshStandardMaterial({ color: '#06332c', emissive: '#0c5244', emissiveIntensity: 0.7, roughness: 0.25, metalness: 0.4 }),
    );
    centerHopper.position.set(0, -apronH * 0.52, apronZ + 0.22);
    this.scene.add(centerHopper);

    const jadeStrip = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH * 0.62, 0.14, 0.12), this.hopperGlowMat);
    jadeStrip.position.set(0, -0.22, apronZ - 0.12);
    this.scene.add(jadeStrip);

    // Sleek compact hot-crimson corner house drains matching KeyboardRage --danger (#ff4d6d).
    for (const s of [-1, 1]) {
      const pocket = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, apronH, 0.18),
        new THREE.MeshStandardMaterial({ color: '#2b0915', emissive: '#591128', emissiveIntensity: 0.6, roughness: 0.30, metalness: 0.35 }),
      );
      pocket.position.set(s * (JP_HALF_W - 1.55), -apronH * 0.52, apronZ + 0.22);
      this.scene.add(pocket);
      const trough = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.35, JP_LOWER_EDGE - JP_SIDE_OPEN_Z + 0.5),
        new THREE.MeshStandardMaterial({ color: '#1f0710', emissive: '#470e21', emissiveIntensity: 0.4, roughness: 0.35 }),
      );
      trough.position.set(s * (JP_HALF_W + 0.52), -0.45, (JP_SIDE_OPEN_Z + JP_LOWER_EDGE) * 0.5);
      this.scene.add(trough);
    }

    // Wooden front apron fascia framing the hopper below the lip.
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH + 2.4, 1.35, 1.0), lacquerMat);
    fascia.position.set(0, -apronH - 0.55, apronZ + 0.62);
    this.scene.add(fascia);
    const fasciaTrim = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH + 2.5, 0.16, 1.08), brassMat);
    fasciaTrim.position.set(0, -apronH + 0.08, apronZ + 0.62);
    this.scene.add(fasciaTrim);

    // 3. REAL Evolutive Brass Funnel Deflector Gates at front corners (synced with PhysX!).
    const gateGeo = new THREE.BoxGeometry(2.2, 0.64, 0.28);
    this.leftGate = new THREE.Mesh(gateGeo, brassMat);
    this.rightGate = new THREE.Mesh(gateGeo, brassMat);
    this.leftGate.castShadow = this.rightGate.castShadow = true;
    this.leftGate.receiveShadow = this.rightGate.receiveShadow = true;
    this.scene.add(this.leftGate, this.rightGate);

    // 4. Elevated Moving UPPER DECK — top surface matches PhysX JP_UPPER_Y=1.280 EXACTLY (0mm gap/clipping!).
    this.upperDeck = new THREE.Group();
    const upperTop = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH - 0.1, JP_UPPER_Y - 0.08, JP_SHELF_LEN), lacquerMat);
    upperTop.position.set(0, (JP_UPPER_Y - 0.08) * 0.5 + 0.02, -0.34 - JP_SHELF_LEN * 0.5);
    upperTop.castShadow = upperTop.receiveShadow = true;
    this.upperDeck.add(upperTop);

    const upperPlaySurface = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH - 0.1, 0.06, JP_SHELF_LEN), deckMat);
    upperPlaySurface.position.set(0, JP_UPPER_Y - 0.03, -0.34 - JP_SHELF_LEN * 0.5);
    upperPlaySurface.receiveShadow = true;
    this.upperDeck.add(upperPlaySurface);

    const upperPushFill = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH - 0.1, 1.00, 0.36), lacquerMat);
    upperPushFill.position.set(0, 0.52, -0.18);
    upperPushFill.castShadow = upperPushFill.receiveShadow = true;
    this.upperDeck.add(upperPushFill);

    // Real 35-deg chamfered front lip matching PhysX lipBevelId flush (0mm seam!).
    const upperLip = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH - 0.08, 0.08, 0.44), brassMat);
    upperLip.position.set(0, 1.119, -0.180);
    upperLip.rotation.x = 0.61;
    upperLip.castShadow = true;
    this.upperDeck.add(upperLip);

    const pusherRail = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH - 0.08, 0.22, 0.12), brassMat);
    pusherRail.position.set(0, 0.13, -0.04);
    this.upperDeck.add(pusherRail);
    this.scene.add(this.upperDeck);

    // 5. Rear Headboard Wall + Glowing Brass Slot Payout Chute Mouth!
    const headboard = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH + 2.1, 4.4, 0.9), lacquerMat);
    headboard.position.set(0, JP_UPPER_Y + 1.8, -0.5);
    headboard.receiveShadow = true;
    this.scene.add(headboard);

    // Wide top payout chute matching the full 13.0-unit vertical drop corridor (+ angled titanium lip).
    const chuteFrame = new THREE.Mesh(new THREE.BoxGeometry(15.2, 1.35, 0.56), brassMat);
    chuteFrame.position.set(0, JP_UPPER_Y + 2.15, 0.06);
    this.scene.add(chuteFrame);

    const chuteOpening = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.92, 0.44), this.chuteGlowMat);
    chuteOpening.position.set(0, JP_UPPER_Y + 2.12, 0.14);
    this.scene.add(chuteOpening);

    const chuteLip = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.10, 0.72), darkBrassMat);
    chuteLip.position.set(0, JP_UPPER_Y + 1.62, 0.34);
    chuteLip.rotation.x = 0.28;
    this.scene.add(chuteLip);

    // 6. Side Lacquered Rails + Translucent Glass Guard Walls!
    for (const s of [-1, 1]) {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.15, JP_LOWER_EDGE + 1.6), lacquerMat);
      sideRail.position.set(s * (JP_HALF_W + 1.35), 0.1, JP_LOWER_EDGE * 0.5);
      sideRail.castShadow = sideRail.receiveShadow = true;
      this.scene.add(sideRail);

      const railCap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, JP_LOWER_EDGE + 1.65), brassMat);
      railCap.position.set(s * (JP_HALF_W + 1.05), 0.72, JP_LOWER_EDGE * 0.5);
      this.scene.add(railCap);

      const rearWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, JP_SIDE_OPEN_Z + 0.5), glassMat);
      rearWall.position.set(s * (JP_HALF_W + 0.14), JP_UPPER_Y + 1.1, JP_SIDE_OPEN_Z * 0.5);
      this.scene.add(rearWall);

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.34, 3.8, 0.34), darkBrassMat);
      post.position.set(s * (JP_HALF_W + 0.14), JP_UPPER_Y + 1.1, JP_SIDE_OPEN_Z + 0.15);
      post.castShadow = true;
      this.scene.add(post);

      // Marquee bulbs along left/right brass rail caps.
      for (let i = 0; i < 11; i++) {
        this.bulbPositions.push(new THREE.Vector3(s * (JP_HALF_W + 1.05), 0.85, 0.9 + i * 1.12));
      }
    }
    // Bulbs along the upper pusher deck brass front lip & payout chute crown.
    for (let i = -5; i <= 5; i++) {
      this.bulbPositions.push(new THREE.Vector3(i * 1.02, JP_UPPER_Y + 2.95, 0.32));
    }

    const bulbGeo = new THREE.SphereGeometry(0.11, 10, 8);
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    this.bulbMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, this.bulbPositions.length);
    this.bulbMesh.frustumCulled = false;
    this.scene.add(this.bulbMesh);
    this.disposables.push(bulbGeo, bulbMat);

    // 7. Real PBR Instanced KeyboardRage Token Buckets with Sobel relief, enamel clearcoat,
    //    and per-coin patina + pile-depth AO via instanceColor!
    this.coinGeo = buildCoinGeometry();
    this.disposables.push(this.coinGeo);
    const defs: ('brass' | 'jade' | 'ruby' | 'koi')[] = ['brass', 'jade', 'ruby', 'koi'];
    for (const kind of defs) {
      const maps = buildCoinAtlas(kind);
      this.disposables.push(maps.map, maps.roughnessMap, maps.metalnessMap, maps.normalMap);
      const mat = kind === 'brass'
        ? new THREE.MeshStandardMaterial({
            map: maps.map,
            roughnessMap: maps.roughnessMap,
            metalnessMap: maps.metalnessMap,
            normalMap: maps.normalMap,
            normalScale: new THREE.Vector2(0.85, 0.85),
            metalness: 1.0,
            roughness: 1.0,
            envMapIntensity: 1.15,
          })
        : new THREE.MeshPhysicalMaterial({
            map: maps.map,
            roughnessMap: maps.roughnessMap,
            metalnessMap: maps.metalnessMap,
            normalMap: maps.normalMap,
            normalScale: new THREE.Vector2(0.70, 0.70),
            metalness: 1.0,
            roughness: 1.0,
            clearcoat: 0.78,
            clearcoatRoughness: 0.14,
            envMapIntensity: 1.18,
          });
      const mesh = new THREE.InstancedMesh(this.coinGeo, mat, MAX_PER_BUCKET);
      mesh.count = 0;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.coinMats.push(mat);
      this.coinMeshes.push(mesh);
      this.scene.add(mesh);
      this.disposables.push(mat);
    }

    // 8. GPU-Instanced Celebration Sparks (additive golden/emerald diamond glints).
    const sparkGeo = new THREE.OctahedronGeometry(0.16, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
    this.sparkMesh.count = 0;
    this.sparkMesh.frustumCulled = false;
    this.scene.add(this.sparkMesh);
    this.disposables.push(sparkGeo, sparkMat);

    // Glowing octagonal floor hatch ring that flares open when a new T-O-W-E-R rises from below!
    const hatchGeo = new THREE.RingGeometry(1.08, 1.56, 8);
    hatchGeo.rotateX(-Math.PI / 2);
    hatchGeo.rotateY(Math.PI / 8);
    const hatchMat = new THREE.MeshBasicMaterial({
      color: '#e6c27a', transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    });
    this.hatchRing = new THREE.Mesh(hatchGeo, hatchMat);
    this.hatchRing.position.set(0, 0.012, JP_MEGA_CENTER_Z);
    this.hatchRing.visible = false;
    this.scene.add(this.hatchRing);
    this.disposables.push(hatchGeo, hatchMat);
  }

  private emitSpark(x: number, y: number, z: number, colorHex: string, count: number, spread = 2.6, up = 4.2) {
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= MAX_SPARKS) this.sparks.shift();
      this.sparks.push({
        x, y, z,
        vx: (Math.random() - 0.5) * spread * 2,
        vy: up * (0.4 + Math.random() * 0.8),
        vz: (Math.random() - 0.35) * spread * 1.4,
        life: 0,
        maxLife: 0.30 + Math.random() * 0.30,
        size: 0.34 + Math.random() * 0.44,
        color: new THREE.Color(colorHex),
      });
    }
  }

  resize(frame: Frame) {
    const aspect = frame.w / Math.max(1, frame.h);
    this.camera.aspect = aspect;
    // Frame the ENTIRE two-deck pusher (rear payout chute, full upper moving shelf,
    // waterfall drop cliff, lower deck + towers, and glowing jade funnel) BELOW y ≈ 41%!
    if (aspect < 0.9) {
      this.camera.fov = 52;
      this.baseCam.set(0, 31, 41);
      this.camera.position.copy(this.baseCam);
      this.camera.lookAt(0, 1.5, -1);
      this.bgMat.map = this.bgTall;
    } else {
      this.camera.fov = 46;
      this.baseCam.set(0, 17, 30);
      this.camera.position.copy(this.baseCam);
      this.camera.lookAt(0, 1, 0);
      this.bgMat.map = this.bgWide;
    }
    this.camera.updateProjectionMatrix();
    // Place full-bleed background quad far behind the cabinet in camera space.
    const dist = 70;
    const hVis = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5)) * dist;
    const wVis = hVis * aspect;
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    this.bgMesh.position.copy(this.camera.position).addScaledVector(dir, dist);
    this.bgMesh.quaternion.copy(this.camera.quaternion);
    this.bgMesh.scale.set(wVis * 1.05, hVis * 1.05, 1);
  }

  sync(dt: number, table: JackpotTable, slots: JackpotSlots, reduced: boolean, onEvent?: (ev: CoinEvent) => void) {
    if (!reduced) this.time += dt;
    this.upperDeck.position.z = table.upperFace;

    // Sync real angled funnel corner brass gates to PhysX state.
    const progress = table.gateProgress;
    const angle = 0.52 + progress * 0.12;
    const xInset = JP_HALF_W - 0.85 - progress * 0.72;
    const zCenter = JP_LOWER_EDGE - 0.95;
    this.leftGate.position.set(-xInset, 0.32, zCenter);
    this.leftGate.rotation.y = -angle;
    this.rightGate.position.set(xInset, 0.32, zCenter);
    this.rightGate.rotation.y = angle;

    // Dynamic lighting: emerald/gold floodlight ONLY during win celebration, calm amber otherwise!
    const win = slots.winFlash;
    const pulse = reduced ? 1 : (0.65 + 0.35 * Math.sin(this.time * 16));
    if (win > 0.02) {
      this.slotLight.color.copy(COL_WIN_A).lerp(COL_WIN_B, 0.45 + 0.4 * pulse);
      this.slotLight.intensity = 9 + win * 12 * pulse;
      this.chuteGlowMat.color.copy(COL_CHUTE_A).lerp(COL_CHUTE_B, 0.5 * pulse);
      this.hopperLight.intensity = 13 + win * 9;
    } else {
      this.slotLight.color.setHex(0xfff0d9);
      this.slotLight.intensity = 9.5;
      this.chuteGlowMat.color.setHex(0xd8cfc0);
      this.hopperLight.intensity = 10 + progress * 4.5;
    }
    this.hopperGlowMat.color.copy(COL_HOPPER_A).lerp(COL_HOPPER_B, progress * 0.65 + win * 0.4);

    // Update animated marquee LEDs (alternating cyan/violet when idle, electric mint on win).
    for (let i = 0; i < this.bulbPositions.length; i++) {
      this.dummy.position.copy(this.bulbPositions[i]);
      const wave = reduced ? 1 : Math.sin(this.time * (win > 0.05 ? 18 : 3.2) - i * 0.7);
      const s = win > 0.05 ? (wave > 0 ? 1.35 : 0.95) : (wave > 0.2 ? 1.08 : 0.86);
      this.dummy.scale.setScalar(s);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.bulbMesh.setMatrixAt(i, this.dummy.matrix);
      this.bulbMesh.setColorAt(i, win > 0.05
        ? (wave > 0 ? COL_BULB_WIN_A : COL_BULB_WIN_B)
        : (i % 2 === 0 ? COL_BULB_IDLE_A : COL_BULB_IDLE_B));
    }
    this.bulbMesh.instanceMatrix.needsUpdate = true;
    if (this.bulbMesh.instanceColor) this.bulbMesh.instanceColor.needsUpdate = true;

    // Drain physical coin events into sparkling 3D particles & throttled coin SFX.
    while (table.events.length) {
      const ev = table.events.pop()!;
      onEvent?.(ev);
      if (reduced) continue;
      if (ev.kind === 'tower') {
        this.emitSpark(ev.x, ev.y, ev.z, '#f7f1e3', 10, 3.2, 4.4);
        this.emitSpark(ev.x, ev.y, ev.z, '#e0b972', 6, 3.8, 3.6);
        this.shake = Math.min(0.28, this.shake + 0.12);
      } else if (ev.kind === 'towerCrack') {
        this.emitSpark(ev.x, ev.y, ev.z, '#e8d2a6', 5, 2.2, 2.4);
        this.shake = Math.min(0.18, this.shake + 0.035);
      } else if (ev.kind === 'chute') { if (Math.random() < 0.45) this.emitSpark(ev.x, ev.y, ev.z, ev.value >= 25 ? '#fff2d6' : '#c9d6e4', 1, 1.4, 2.0); }
      else if (ev.kind === 'win') this.emitSpark(ev.x, 0.2, ev.z, ev.value >= 25 ? '#f5e2ba' : '#8fd0b0', ev.value >= 25 ? 4 : 1, 1.6, 3.2);
      else if (ev.kind === 'drop' && Math.random() < 0.30) this.emitSpark(ev.x, ev.y, ev.z, '#dfe8f0', 1, 1.0, 1.8);
    }

    // Subtle damped arcade camera thump while the hollow centerpiece tower collapses!
    if (this.shake > 0.002 && !reduced) {
      this.shake = Math.max(0, this.shake - dt * 1.4);
      const s = this.shake;
      this.camera.position.set(
        this.baseCam.x + Math.sin(this.time * 73) * s,
        this.baseCam.y + Math.cos(this.time * 61) * s * 0.65,
        this.baseCam.z,
      );
    } else if (this.camera.position.distanceToSquared(this.baseCam) > 1e-6) {
      this.camera.position.copy(this.baseCam);
    }

    // Glowing floor hatch opens cleanly underneath the rising centerpiece coin tower!
    if (table.isMegaRising) {
      const p = table.megaRiseProgress;
      this.hatchRing.visible = true;
      this.hatchRing.material.opacity = Math.sin(p * Math.PI) * 0.90;
      const sc = 0.88 + 0.16 * Math.sin(p * Math.PI);
      this.hatchRing.scale.set(sc, 1, sc);
    } else if (this.hatchRing.visible) {
      this.hatchRing.visible = false;
    }

    // Populate the 4 PBR InstancedMesh coin buckets with per-coin patina + pile-depth AO!
    const counts = [0, 0, 0, 0];
    const disks = table.disks;
    for (let i = 0; i < disks.length; i++) {
      const c = disks[i];
      // Hide underground tower coins cleanly below y = 0 so the tower emerges out of the hatch!
      if (c.tower === JP_MEGA_TOWER_ID && c.y < -JP_THICK * 0.45) continue;
      const bucket = c.value >= 25 ? 3 : c.value >= 5 ? 2 : c.value >= 3 ? 1 : 0;
      const idx = counts[bucket]++;
      this.tmpPos.set(c.x, c.y, c.z);
      this.tmpQuat.set(c.qx, c.qy, c.qz, c.qw);
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      const mesh = this.coinMeshes[bucket];
      mesh.setMatrixAt(idx, this.tmpMat);

      // Cheap fake pile ambient occlusion: deeper buried coins darken subtly, crest coins shine brighter!
      const relY = c.y > JP_UPPER_Y - 0.15 ? c.y - JP_UPPER_Y : c.y;
      const ao = 0.80 + 0.24 * Math.min(1, Math.max(0, relY / 0.26));
      // Deterministic per-coin patina/wear hash (breaks the CGI clone look!).
      const h1 = (((Math.imul(c.id, 2654435761) >>> 0) % 1000) / 1000) - 0.5;
      const h2 = (((Math.imul(c.id ^ 0x9e3779b9, 1597334677) >>> 0) % 1000) / 1000) - 0.5;
      if (bucket === 0) {
        // Cool brushed sterling silver <-> mirror platinum <-> softly weathered gunmetal silver.
        this.tmpColor.setRGB(
          ao * (0.96 + h1 * 0.08),
          ao * (0.98 + h1 * 0.08 + h2 * 0.02),
          ao * (1.02 + h2 * 0.07),
        );
      } else {
        const v = ao * (1.00 + h1 * 0.07);
        this.tmpColor.setRGB(v, v, v);
      }
      mesh.setColorAt(idx, this.tmpColor);
    }
    for (let b = 0; b < 4; b++) {
      const mesh = this.coinMeshes[b];
      mesh.count = counts[b];
      if (counts[b] > 0) {
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, counts[b] * 16);
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) {
          mesh.instanceColor.clearUpdateRanges();
          mesh.instanceColor.addUpdateRange(0, counts[b] * 3);
          mesh.instanceColor.needsUpdate = true;
        }
      }
    }

    // Update celebration sparks.
    let sc = 0;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        this.sparks[i] = this.sparks[this.sparks.length - 1];
        this.sparks.pop();
        continue;
      }
      sp.vy -= 11.5 * dt;
      sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.z += sp.vz * dt;
      const fade = 1 - sp.life / sp.maxLife;
      this.dummy.position.set(sp.x, sp.y, sp.z);
      this.dummy.rotation.set(sp.life * 6, sp.life * 8, 0);
      this.dummy.scale.setScalar(sp.size * fade);
      this.dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(sc, this.dummy.matrix);
      this.sparkMesh.setColorAt(sc, sp.color);
      sc++;
    }
    this.sparkMesh.count = sc;
    if (sc > 0) {
      this.sparkMesh.instanceMatrix.clearUpdateRanges();
      this.sparkMesh.instanceMatrix.addUpdateRange(0, sc * 16);
      this.sparkMesh.instanceMatrix.needsUpdate = true;
      if (this.sparkMesh.instanceColor) {
        this.sparkMesh.instanceColor.clearUpdateRanges();
        this.sparkMesh.instanceColor.addUpdateRange(0, sc * 3);
        this.sparkMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  // Helper for QA / layout checks: project a 3D world point to viewport pixel coordinates.
  projectPoint(x: number, y: number, z: number, width: number, height: number) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * width, y: (-v.y * 0.5 + 0.5) * height };
  }

  render(renderer: THREE.WebGLRenderer) {
    const prevShadow = renderer.shadowMap.enabled;
    const prevType = renderer.shadowMap.type;
    const prevTone = renderer.toneMapping;
    const prevExp = renderer.toneMappingExposure;

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.render(this.scene, this.camera);

    renderer.toneMapping = prevTone;
    renderer.toneMappingExposure = prevExp;
    renderer.shadowMap.enabled = prevShadow;
    renderer.shadowMap.type = prevType;
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
  }
}
