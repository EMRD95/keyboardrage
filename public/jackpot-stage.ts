import * as THREE from 'three';
import type { Art, Frame } from './koi-art.js';
import {
  JP_HALF_W, JP_LOWER_EDGE, JP_MEDAL, JP_RADIUS, JP_SHELF_LEN,
  JP_SIDE_OPEN_Z, JP_THICK, JP_UPPER_Y, JP_WIDTH,
  type JackpotTable,
} from './jackpot-table.js';
import type { JackpotSlots } from './jackpot.js';

// Build a smooth, warm, continuous arcade cabinet HDR environment dome once at init.
// Avoiding harsh pitch-black gaps between thin ultra-bright cards completely eliminates
// dark-to-white reflection strobing on hundreds of moving satin-gold coins.
function buildArcadeEnv(renderer: THREE.WebGLRenderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const env = new THREE.Scene();

  // Continuous warm-gold interior cabinet dome (no black voids anywhere!).
  const domeCanvas = document.createElement('canvas');
  domeCanvas.width = 512; domeCanvas.height = 256;
  const g = domeCanvas.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.00, '#fff0c8'); // luminous warm canopy ceiling
  grad.addColorStop(0.22, '#c89b62'); // brushed warm brass upper trim
  grad.addColorStop(0.45, '#7c5335'); // warm lacquered wood walls
  grad.addColorStop(0.56, '#436e72'); // subtle koi-lake teal horizon bounce
  grad.addColorStop(0.75, '#4b2a19'); // warm mahogany bounce floor
  grad.addColorStop(1.00, '#2e180d');
  g.fillStyle = grad; g.fillRect(0, 0, 512, 256);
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
  // Broad soft overhead marquee glow (gentle intensity so coins gleam without clipping white!).
  softCard(36, 12, '#fff0c9', 1.45, 0, 15, 3, Math.PI / 2, 0);
  softCard(32, 8, '#ffda98', 1.15, 0, 13, 14, Math.PI / 2.4, 0);
  // Wide warm slot cabinet bounce behind the upper deck.
  softCard(28, 7, '#ffebc2', 1.20, 0, 8, -16, 0, 0);
  // Soft warm amber side reflections.
  softCard(10, 22, '#ff9c5a', 0.95, -18, 6, 3, 0, Math.PI / 2);
  softCard(10, 22, '#ffaa64', 0.95, 18, 6, 3, 0, -Math.PI / 2);
  // Gentle teal horizon bounce matching the lower glowing jade hopper.
  softCard(34, 10, '#58c9c2', 0.72, 0, 1.5, 18, 0, Math.PI);

  // Higher PMREM blur keeps reflections silky smooth across tilted coin faces.
  const rt = pmrem.fromScene(env, 0.075);
  domeTex.dispose();
  env.traverse(obj => {
    if (obj instanceof THREE.Mesh) { obj.geometry.dispose(); (obj.material as THREE.Material).dispose(); }
  });
  pmrem.dispose();
  return rt;
}

function makeDeckMaps() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#07222c'); bg.addColorStop(0.5, '#0e424e'); bg.addColorStop(1, '#07242c');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = '#d4aa6248'; g.lineWidth = 2;
  for (let row = 0; row < 12; row++) {
    const y = row * 48;
    for (let col = -1; col < 10; col++) {
      const x = col * 64 + (row % 2) * 32;
      for (let k = 1; k <= 3; k++) {
        g.beginPath(); g.arc(x, y, k * 10, Math.PI, Math.PI * 2); g.stroke();
      }
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 1.4);
  map.anisotropy = 4;

  const rc = document.createElement('canvas'); rc.width = 256; rc.height = 256;
  const rg = rc.getContext('2d')!;
  rg.fillStyle = '#4f4f4f'; rg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 2) {
    const v = 58 + ((i * 37) % 36);
    rg.fillStyle = `rgb(${v},${v},${v})`; rg.fillRect(0, i, 256, 1);
  }
  const rough = new THREE.CanvasTexture(rc);
  rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
  rough.repeat.set(2, 2);
  return { map, rough };
}

function makeWoodBump() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#707070'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 180; i++) {
    const y = (i * 19) % 256;
    g.strokeStyle = i % 2 ? '#8f8f8f44' : '#3a3a3a44';
    g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(0, y);
    g.bezierCurveTo(85, y + Math.sin(i) * 4, 170, y - Math.cos(i) * 4, 256, y);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Atlas layout inside a single 512x512 canvas per coin bucket (1 draw call per bucket!):
// - Upper 448x448 centered box (x=32..480, y=0..448): circular coin face padded with solid gold (NO black bleed!)
// - Bottom strip (x=0..512, y=448..512): crisp milled/reeded gold coin edge!
const ATLAS_SIZE = 512;
const FACE_BOX = 448;
const FACE_X0 = (ATLAS_SIZE - FACE_BOX) * 0.5;
const FACE_R_UV = 0.415; // crop safely inside the circular gold rim so zero black corner pixels ever sample
const EDGE_Y0 = 448;
const EDGE_H = 64;

function buildCoinAtlas(
  base: HTMLImageElement,
  kind: 'brass' | 'jade' | 'ruby' | 'koi',
) {
  const albedoC = document.createElement('canvas');
  albedoC.width = albedoC.height = ATLAS_SIZE;
  const g = albedoC.getContext('2d')!;

  // Solid warm minted gold fill everywhere outside the coin artwork (eliminates black rim halos!).
  const goldRim = kind === 'koi' ? '#d49d39' : '#c98e2d';
  g.fillStyle = goldRim;
  g.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

  // Draw coin face into upper centered square, gently clipping inside the outer dark corner margin.
  g.save();
  g.beginPath();
  g.arc(ATLAS_SIZE * 0.5, FACE_BOX * 0.5, FACE_BOX * 0.485, 0, Math.PI * 2);
  g.clip();
  g.drawImage(base, FACE_X0, 0, FACE_BOX, FACE_BOX);
  g.restore();

  // Process face pixels: remove dark outer fringes, softly tame baked white streaks so real PBR
  // lighting drives reflections cleanly, and tint jade/ruby cloisonne centers inside a gleaming gold rim.
  const tint: [number, number, number] | null =
    kind === 'jade' ? [0.10, 0.72, 0.64] :
    kind === 'ruby' ? [0.78, 0.16, 0.12] : null;

  const img = g.getImageData(FACE_X0, 0, FACE_BOX, FACE_BOX);
  const d = img.data;
  const cx = FACE_BOX * 0.5, cy = FACE_BOX * 0.5;
  for (let y = 0; y < FACE_BOX; y++) {
    for (let x = 0; x < FACE_BOX; x++) {
      const idx = (y * FACE_BOX + x) * 4;
      const rad = Math.hypot((x - cx) / cx, (y - cy) / cy);
      let r = d[idx], gr = d[idx + 1], b = d[idx + 2];
      // Replace any residual dark border pixels near edge with warm minted gold.
      if (rad > 0.92 || (rad > 0.85 && r + gr + b < 110)) {
        d[idx] = 205; d[idx + 1] = 148; d[idx + 2] = 52;
        continue;
      }
      if (kind !== 'koi') {
        // Compress overly bright baked diagonal white glare into luminous satin gold (stops double-glare!).
        const mx = Math.max(r, gr, b);
        if (mx > 218) {
          const pull = (mx - 218) * 0.55;
          r = Math.min(242, r - pull * 0.45);
          gr = Math.min(212, gr - pull * 0.75);
          b = Math.min(138, b - pull * 1.35);
        }
        if (tint && rad < 0.78) {
          const lum = (r * 0.34 + gr * 0.52 + b * 0.14) / 255;
          const sheen = Math.max(0, (lum - 0.68) * 0.45);
          const mix = rad < 0.71 ? 1 : (0.78 - rad) / 0.07;
          const tr = Math.min(238, (tint[0] * (0.28 + lum * 0.82) + sheen * 0.85) * 255);
          const tg = Math.min(238, (tint[1] * (0.28 + lum * 0.82) + sheen * 0.82) * 255);
          const tb = Math.min(238, (tint[2] * (0.28 + lum * 0.82) + sheen * 0.72) * 255);
          r = r * (1 - mix) + tr * mix;
          gr = gr * (1 - mix) + tg * mix;
          b = b * (1 - mix) + tb * mix;
        }
      }
      d[idx] = r; d[idx + 1] = gr; d[idx + 2] = b;
    }
  }
  g.putImageData(img, FACE_X0, 0);

  // Paint crisp milled/reeded gold coin rim into bottom strip (y = 448..512).
  const reeds = 72;
  for (let x = 0; x < ATLAS_SIZE; x++) {
    const wave = 0.5 + 0.5 * Math.sin((x / ATLAS_SIZE) * reeds * Math.PI * 2);
    const rv = Math.round(168 + wave * 68);
    const gv = Math.round(122 + wave * 56);
    const bv = Math.round(40 + wave * 28);
    g.fillStyle = `rgb(${rv},${gv},${bv})`;
    g.fillRect(x, EDGE_Y0, 1, EDGE_H);
  }
  // Subtle top/bottom bevel darkening framing the milled edge.
  const edgeShade = g.createLinearGradient(0, EDGE_Y0, 0, ATLAS_SIZE);
  edgeShade.addColorStop(0, 'rgba(92,56,14,0.35)');
  edgeShade.addColorStop(0.22, 'rgba(255,232,165,0.12)');
  edgeShade.addColorStop(0.78, 'rgba(255,232,165,0.08)');
  edgeShade.addColorStop(1, 'rgba(84,48,10,0.38)');
  g.fillStyle = edgeShade;
  g.fillRect(0, EDGE_Y0, ATLAS_SIZE, EDGE_H);

  // Build paired linear Roughness (G) & Metalness (B) maps so gold rims gleam smoothly
  // while enamel centers stay rich and ZERO mirror-strobe occurs on moving coins.
  const roughC = document.createElement('canvas'); roughC.width = roughC.height = ATLAS_SIZE;
  const metalC = document.createElement('canvas'); metalC.width = metalC.height = ATLAS_SIZE;
  const rg = roughC.getContext('2d')!;
  const mg = metalC.getContext('2d')!;
  const rImg = rg.createImageData(ATLAS_SIZE, ATLAS_SIZE);
  const mImg = mg.createImageData(ATLAS_SIZE, ATLAS_SIZE);
  const rd = rImg.data, md = mImg.data;
  for (let y = 0; y < ATLAS_SIZE; y++) {
    for (let x = 0; x < ATLAS_SIZE; x++) {
      const o = (y * ATLAS_SIZE + x) * 4;
      if (y >= EDGE_Y0) {
        const wave = 0.5 + 0.5 * Math.sin((x / ATLAS_SIZE) * reeds * Math.PI * 2);
        const rv = Math.round((0.30 + (1 - wave) * 0.14) * 255);
        const mv = Math.round(0.86 * 255);
        rd[o] = rd[o + 1] = rd[o + 2] = rv; rd[o + 3] = 255;
        md[o] = md[o + 1] = md[o + 2] = mv; md[o + 3] = 255;
        continue;
      }
      const rad = Math.hypot((x - ATLAS_SIZE * 0.5) / (FACE_BOX * 0.5), (y - FACE_BOX * 0.5) / (FACE_BOX * 0.5));
      let rough = 0.34, metal = 0.85;
      if (kind === 'koi') {
        if (rad < 0.82) { rough = 0.25; metal = 0.08; } // glossy glazed koi enamel
        else { rough = 0.29; metal = 0.88; }            // gleaming gold bezel
      } else if (kind === 'jade' || kind === 'ruby') {
        if (rad < 0.72) { rough = 0.28; metal = 0.22; } // rich cloisonne jewel enamel
        else { rough = 0.31; metal = 0.87; }            // gold outer coin rim
      } else {
        // Satin brass minted coin: raised rim slightly smoother than recessed field (NO harsh mirror!).
        rough = rad > 0.76 ? 0.30 : 0.39;
        metal = 0.84;
      }
      const rv = Math.round(rough * 255);
      const mv = Math.round(metal * 255);
      rd[o] = rd[o + 1] = rd[o + 2] = rv; rd[o + 3] = 255;
      md[o] = md[o + 1] = md[o + 2] = mv; md[o + 3] = 255;
    }
  }
  rg.putImageData(rImg, 0, 0);
  mg.putImageData(mImg, 0, 0);

  // Build clean, mip-friendly procedural normal map (no noisy raw dFdx/dFdy bump shimmer,
  // and NO ghost sakura petals on Koi medallions!).
  const normC = document.createElement('canvas'); normC.width = normC.height = ATLAS_SIZE;
  const ng = normC.getContext('2d')!;
  const nImg = ng.createImageData(ATLAS_SIZE, ATLAS_SIZE);
  const nd = nImg.data;
  for (let y = 0; y < ATLAS_SIZE; y++) {
    for (let x = 0; x < ATLAS_SIZE; x++) {
      const o = (y * ATLAS_SIZE + x) * 4;
      if (y >= EDGE_Y0) {
        // Vertical milled reeding normals along the rim strip.
        const slope = Math.cos((x / ATLAS_SIZE) * reeds * Math.PI * 2) * 0.42;
        const nx = Math.max(-1, Math.min(1, slope));
        const nz = Math.sqrt(Math.max(0.01, 1 - nx * nx));
        nd[o] = Math.round((nx * 0.5 + 0.5) * 255);
        nd[o + 1] = 128;
        nd[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        nd[o + 3] = 255;
        continue;
      }
      const dx = (x - ATLAS_SIZE * 0.5) / (FACE_BOX * 0.5);
      const dy = (y - FACE_BOX * 0.5) / (FACE_BOX * 0.5);
      const rad = Math.hypot(dx, dy);
      let nx = 0, ny = 0;
      if (rad > 0.001) {
        // Smooth raised coined rim profile (inner step around 0.78..0.84 for stamped look).
        const rimSlope =
          (Math.exp(-(((rad - 0.80) / 0.032) ** 2)) * 0.36) -
          (Math.exp(-(((rad - 0.89) / 0.032) ** 2)) * 0.28);
        // Gentle concentric pressed ring detail (no harsh high-frequency flicker!).
        const fieldRing = kind !== 'koi' && rad > 0.18 && rad < 0.74
          ? Math.sin((rad - 0.18) * 18) * 0.035 : 0;
        const s = rimSlope + fieldRing;
        nx = (dx / rad) * s;
        ny = (dy / rad) * s;
      }
      const nz = Math.sqrt(Math.max(0.1, 1 - nx * nx - ny * ny));
      nd[o] = Math.round((nx * 0.5 + 0.5) * 255);
      nd[o + 1] = Math.round((-ny * 0.5 + 0.5) * 255);
      nd[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nd[o + 3] = 255;
    }
  }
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

// Custom split-normal coined cylinder geometry:
// - Flat stamped top/bottom caps have pure (0, ±1, 0) normals (kills warped dome glare & shadow acne!)
// - Separate crisp 45-degree chamfer bevel rings catch authentic gold rim highlights
// - Separate radial milled side strip maps cleanly onto the dedicated gold reeded rim atlas band!
function buildCoinGeometry() {
  const N = JP_MEDAL.facets;
  const h = JP_THICK * 0.5;
  const b = JP_MEDAL.bevel;
  const r = JP_RADIUS;
  const ri = r - b;
  const hy = h - b;
  const uvCx = 0.5;
  const uvCy = 1 - (FACE_BOX * 0.5) / ATLAS_SIZE; // 0.5625 (canvas y down -> WebGL v up)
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

  // 1. Top flat cap (normal = 0, +1, 0).
  const topCenter = pushVert(0, h, 0, 0, 1, 0, uvCx, uvCy);
  const topRing: number[] = [];
  for (let i = 0; i <= N; i++) {
    const x = ri * cosT[i], z = ri * sinT[i];
    const [u, v] = faceUV(x, z);
    topRing.push(pushVert(x, h, z, 0, 1, 0, u, v));
  }
  for (let i = 0; i < N; i++) idx.push(topCenter, topRing[i + 1], topRing[i]);

  // 2. Bottom flat cap (normal = 0, -1, 0).
  const botCenter = pushVert(0, -h, 0, 0, -1, 0, uvCx, uvCy);
  const botRing: number[] = [];
  for (let i = 0; i <= N; i++) {
    const x = ri * cosT[i], z = ri * sinT[i];
    const [u, v] = faceUV(x, z);
    botRing.push(pushVert(x, -h, z, 0, -1, 0, u, v));
  }
  for (let i = 0; i < N; i++) idx.push(botCenter, botRing[i], botRing[i + 1]);

  // 3. Top chamfer bevel ring (crisp 45° outward-upward normal, non-degenerate UV range).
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

  // 4. Vertical milled side rim (pure radial normal, wraps gold reeding seamlessly).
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

  // 5. Bottom chamfer bevel ring (crisp 45° outward-downward normal, non-degenerate UV range).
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
const MAX_PER_BUCKET = 2100;
const COL_WIN_A = new THREE.Color('#55ffd9');
const COL_WIN_B = new THREE.Color('#ffe066');
const COL_CHUTE_A = new THREE.Color('#38ffcf');
const COL_CHUTE_B = new THREE.Color('#ffe470');
const COL_HOPPER_A = new THREE.Color('#14cda9');
const COL_HOPPER_B = new THREE.Color('#68ffe0');
const COL_BULB_WIN_A = new THREE.Color('#5affde');
const COL_BULB_WIN_B = new THREE.Color('#ffea80');
const COL_BULB_IDLE_A = new THREE.Color('#fff4b8');
const COL_BULB_IDLE_B = new THREE.Color('#d68328');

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
  private dummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();
  private tmpQuat = new THREE.Quaternion();
  private tmpPos = new THREE.Vector3();
  private tmpScale = new THREE.Vector3(1, 1, 1);
  private tmpMat = new THREE.Matrix4();
  private time = 0;
  private disposables: { dispose(): void }[] = [];

  constructor(renderer: THREE.WebGLRenderer, art: Art) {
    this.envRT = buildArcadeEnv(renderer);
    this.scene.environment = this.envRT.texture;
    this.disposables.push(this.envRT);

    // Full-screen twilight koi lake background painted into the 3D scene behind the cabinet.
    this.bgWide = new THREE.Texture(art.lake);
    this.bgWide.colorSpace = THREE.SRGBColorSpace;
    this.bgWide.needsUpdate = true;
    this.bgTall = new THREE.Texture(art.tall);
    this.bgTall.colorSpace = THREE.SRGBColorSpace;
    this.bgTall.needsUpdate = true;
    this.bgMat = new THREE.MeshBasicMaterial({ map: this.bgWide, depthWrite: false, depthTest: false, toneMapped: false });
    this.bgMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.bgMat);
    this.bgMesh.renderOrder = -100;
    this.scene.add(this.bgMesh);
    this.disposables.push(this.bgWide, this.bgTall, this.bgMat, this.bgMesh.geometry);

    // Balanced arcade cabinet lighting rig: warm hemisphere fill + sharp-but-gentle key shadow
    // + soft lateral brass strip fills + elevated slot bounce (no blinding dead-center hotspot!).
    const hemi = new THREE.HemisphereLight('#e8f1f8', '#7c4c26', 1.15);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight('#ffefd6', 1.85);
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

    const rim = new THREE.DirectionalLight('#64d4e0', 0.52);
    rim.position.set(11, 9, -12);
    this.scene.add(rim);

    // Elevated wide warm slot glow (replaces harsh low center sunball).
    this.slotLight = new THREE.PointLight('#ffd082', 9, 36, 1.35);
    this.slotLight.position.set(0, 9.6, 2.4);
    this.scene.add(this.slotLight);

    // Gentle warm cabinet rail bounce lights illuminating left & right stacks evenly.
    for (const s of [-1, 1]) {
      const stripFill = new THREE.PointLight('#ffd594', 5.5, 22, 1.5);
      stripFill.position.set(s * 9.6, 4.4, 8.6);
      this.scene.add(stripFill);
    }

    this.hopperLight = new THREE.PointLight('#1ce6bd', 13, 14, 1.6);
    this.hopperLight.position.set(0, 0.3, JP_LOWER_EDGE + 0.45);
    this.scene.add(this.hopperLight);

    for (const s of [-1, 1]) {
      const redLight = new THREE.PointLight('#d92c1e', 4.5, 7.5, 1.8);
      redLight.position.set(s * (JP_HALF_W - 0.6), 0.15, JP_LOWER_EDGE - 0.4);
      this.scene.add(redLight);
    }

    // Shared PBR materials for the cabinet hardware.
    const deckMaps = makeDeckMaps();
    const woodBump = makeWoodBump();
    const deckMat = new THREE.MeshStandardMaterial({
      map: deckMaps.map, roughnessMap: deckMaps.rough, metalness: 0.48, roughness: 0.30,
    });
    const lacquerMat = new THREE.MeshPhysicalMaterial({
      color: '#6b1109', roughness: 0.22, metalness: 0.18,
      clearcoat: 0.92, clearcoatRoughness: 0.14, bumpMap: woodBump, bumpScale: 0.03,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#f5be54', metalness: 0.96, roughness: 0.22,
    });
    const darkBrassMat = new THREE.MeshStandardMaterial({
      color: '#8f5920', metalness: 0.90, roughness: 0.32,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#9ee8ff', transparent: true, opacity: 0.14, roughness: 0.06, metalness: 0.08,
      depthWrite: false,
    });
    this.hopperGlowMat = new THREE.MeshBasicMaterial({ color: '#1ff0c4', toneMapped: false });
    this.chuteGlowMat = new THREE.MeshBasicMaterial({ color: '#ffb94d', toneMapped: false });
    this.disposables.push(deckMaps.map, deckMaps.rough, woodBump, deckMat, lacquerMat, brassMat, darkBrassMat, glassMat, this.hopperGlowMat, this.chuteGlowMat);

    // 1. Fixed LOWER playfield deck (top surface EXACTLY at y = 0.000).
    const lowerMesh = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH, 0.72, JP_LOWER_EDGE), deckMat);
    lowerMesh.position.set(0, -0.36, JP_LOWER_EDGE / 2);
    lowerMesh.receiveShadow = true;
    this.scene.add(lowerMesh);

    // Sleek brass front lip accent trimming the edge of the lower deck.
    const lipTrim = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH + 0.1, 0.16, 0.14), brassMat);
    lipTrim.position.set(0, -0.07, JP_LOWER_EDGE + 0.02);
    this.scene.add(lipTrim);

    // 2. Front FUNNEL Apron: generous central glowing JADE hopper + sleek compact dark-ruby corner slots!
    const apronH = 1.65, apronZ = JP_LOWER_EDGE + 0.75;
    const wellBack = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH + 1.8, apronH + 0.8, 0.4), lacquerMat);
    wellBack.position.set(0, -apronH - 0.1, apronZ + 0.65);
    this.scene.add(wellBack);

    const centerHopper = new THREE.Mesh(
      new THREE.BoxGeometry(JP_WIDTH * 0.64, apronH, 0.18),
      new THREE.MeshStandardMaterial({ color: '#05443d', emissive: '#05473e', emissiveIntensity: 0.65, roughness: 0.25, metalness: 0.35 }),
    );
    centerHopper.position.set(0, -apronH * 0.52, apronZ + 0.22);
    this.scene.add(centerHopper);

    const jadeStrip = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH * 0.62, 0.14, 0.12), this.hopperGlowMat);
    jadeStrip.position.set(0, -0.22, apronZ - 0.12);
    this.scene.add(jadeStrip);

    // Narrow moody ruby corner house drains flanking the hopper (much smaller than old 66% red bars!).
    for (const s of [-1, 1]) {
      const pocket = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, apronH, 0.18),
        new THREE.MeshStandardMaterial({ color: '#3b0b09', emissive: '#5a100c', emissiveIntensity: 0.55, roughness: 0.32, metalness: 0.25 }),
      );
      pocket.position.set(s * (JP_HALF_W - 1.55), -apronH * 0.52, apronZ + 0.22);
      this.scene.add(pocket);
      // Recessed outer side drain channel running beside the lower deck past z = JP_SIDE_OPEN_Z.
      const trough = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.35, JP_LOWER_EDGE - JP_SIDE_OPEN_Z + 0.5),
        new THREE.MeshStandardMaterial({ color: '#2b0907', emissive: '#4d0e0a', emissiveIntensity: 0.35, roughness: 0.35 }),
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
    upperTop.position.set(0, (JP_UPPER_Y - 0.08) * 0.5 + 0.02, -JP_SHELF_LEN * 0.5);
    upperTop.castShadow = upperTop.receiveShadow = true;
    this.upperDeck.add(upperTop);

    const upperPlaySurface = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH - 0.1, 0.06, JP_SHELF_LEN), deckMat);
    upperPlaySurface.position.set(0, JP_UPPER_Y - 0.03, -JP_SHELF_LEN * 0.5);
    upperPlaySurface.receiveShadow = true;
    this.upperDeck.add(upperPlaySurface);

    const upperLip = new THREE.Mesh(new THREE.BoxGeometry(JP_WIDTH - 0.08, 0.156, 0.22), brassMat);
    upperLip.position.set(0, JP_UPPER_Y - 0.084, 0.04);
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

    const chuteFrame = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.35, 0.52), brassMat);
    chuteFrame.position.set(0, JP_UPPER_Y + 2.15, 0.04);
    this.scene.add(chuteFrame);

    const chuteOpening = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.92, 0.42), this.chuteGlowMat);
    chuteOpening.position.set(0, JP_UPPER_Y + 2.12, 0.12);
    this.scene.add(chuteOpening);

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

    // 7. Real PBR Instanced Coin Buckets (Brass 1, Jade 3, Ruby 5, Koi 25) sharing 1 split-normal coined mesh!
    this.coinGeo = buildCoinGeometry();
    this.disposables.push(this.coinGeo);
    const defs: [HTMLImageElement, 'brass' | 'jade' | 'ruby' | 'koi'][] = [
      [art.sakura, 'brass'],
      [art.sakura, 'jade'],
      [art.sakura, 'ruby'],
      [art.prize, 'koi'],
    ];
    for (const [img, kind] of defs) {
      const maps = buildCoinAtlas(img, kind);
      this.disposables.push(maps.map, maps.roughnessMap, maps.metalnessMap, maps.normalMap);
      const mat = new THREE.MeshStandardMaterial({
        map: maps.map,
        roughnessMap: maps.roughnessMap,
        metalnessMap: maps.metalnessMap,
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(kind === 'koi' ? 0.22 : 0.34, kind === 'koi' ? 0.22 : 0.34),
        metalness: 1.0,
        roughness: 1.0,
        envMapIntensity: 1.05,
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
        maxLife: 0.38 + Math.random() * 0.42,
        size: 0.55 + Math.random() * 0.85,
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
      this.camera.position.set(0, 31, 41);
      this.camera.lookAt(0, 1.5, -1);
      this.bgMat.map = this.bgTall;
    } else {
      this.camera.fov = 46;
      this.camera.position.set(0, 17, 30);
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

  sync(dt: number, table: JackpotTable, slots: JackpotSlots, reduced: boolean) {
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
      this.slotLight.color.setHex(0xffd082);
      this.slotLight.intensity = 9;
      this.chuteGlowMat.color.setHex(0xffb94d);
      this.hopperLight.intensity = 13 + progress * 6;
    }
    this.hopperGlowMat.color.copy(COL_HOPPER_A).lerp(COL_HOPPER_B, progress * 0.65 + win * 0.4);

    // Update animated marquee bulbs (zero per-frame allocations).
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
        : (wave > 0.2 ? COL_BULB_IDLE_A : COL_BULB_IDLE_B));
    }
    this.bulbMesh.instanceMatrix.needsUpdate = true;
    if (this.bulbMesh.instanceColor) this.bulbMesh.instanceColor.needsUpdate = true;

    // Drain physical coin events into sparkling 3D particles.
    while (table.events.length) {
      const ev = table.events.pop()!;
      if (reduced) continue;
      if (ev.kind === 'chute') this.emitSpark(ev.x, ev.y, ev.z, ev.value >= 25 ? '#48ffe0' : '#ffd86b', 3, 2.2, 3.2);
      else if (ev.kind === 'win') this.emitSpark(ev.x, 0.2, ev.z, ev.value >= 25 ? '#48ffe0' : '#ffe878', ev.value >= 25 ? 12 : 4, 2.0, 4.5);
      else if (ev.kind === 'drop') this.emitSpark(ev.x, ev.y, ev.z, '#ffda78', 2, 1.3, 2.1);
    }

    // Populate the 4 PBR InstancedMesh coin buckets.
    const counts = [0, 0, 0, 0];
    const disks = table.disks;
    for (let i = 0; i < disks.length; i++) {
      const c = disks[i];
      const bucket = c.value >= 25 ? 3 : c.value >= 5 ? 2 : c.value >= 3 ? 1 : 0;
      const idx = counts[bucket]++;
      this.tmpPos.set(c.x, c.y, c.z);
      this.tmpQuat.set(c.qx, c.qy, c.qz, c.qw);
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.coinMeshes[bucket].setMatrixAt(idx, this.tmpMat);
    }
    for (let b = 0; b < 4; b++) {
      const mesh = this.coinMeshes[b];
      mesh.count = counts[b];
      if (counts[b] > 0) {
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, counts[b] * 16);
        mesh.instanceMatrix.needsUpdate = true;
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
