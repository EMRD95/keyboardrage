import * as THREE from 'three';
import { slotSheet } from './koi-festival-art.js';
import { gradient, letters, light, type Frame, type Pen } from './koi-art.js';
import { Panel } from './koi-panel.js';
import { JACKPOT_STRIPS, JACKPOT_TIERS, jackpotStake, type JackpotSlots, type JackpotState } from './jackpot.js';
import { TRIAL, type KoiRun } from './koi-engine.js';

const GOLD = ['#6e310c', '#efb143', '#fff4ba', '#be721d', '#632c0a', '#ffd26b', '#7e4214'];
const LACQUER = ['#1f0708', '#6e140b', '#c93314', '#580b0d', '#220508'];

// Computes the grand wide slot backglass occupying the upper ~40% of the screen so the
// ENTIRE two-deck 3D coin pusher (rear chute, upper moving shelf, waterfall drop, lower deck,
// and glowing jade funnel) stays 100% unobstructed below it!
export function jackpotLayout(l: Frame) {
  const { w, h, cx, narrow } = l;
  const top = narrow ? h * 0.045 : h * 0.008;
  const marqueeH = narrow ? Math.min(36, h * 0.042) : Math.min(34, h * 0.038);
  const marqueeY = narrow ? h * 0.39 : h * 0.415;
  const bottom = marqueeY - 3;
  const cabH = Math.max(120, bottom - top);
  const maxW = narrow ? w * 0.95 : Math.min(w * 0.66, cabH * 2.48, 880);
  const cabW = Math.max(240, maxW);
  const winX = cabW * 0.05;
  const winW = cabW - winX * 2;
  const winTop = top + (narrow ? cabH * 0.065 : Math.min(20, cabH * 0.068));
  const winBottom = bottom - (narrow ? cabH * 0.055 : Math.min(16, cabH * 0.058));
  const winH = Math.max(80, winBottom - winTop);
  const plaqueW = narrow ? 0 : Math.max(0, Math.min(144, (cx - cabW * 0.5) - Math.max(24, w * 0.025)));
  const plaqueH = Math.min(cabH * 0.72, 224);
  const plaqueY = top + cabH * 0.58;
  return { cx, top, bottom, cabW, cabH, winX, winW, winTop, winBottom, winH, plaqueW, plaqueH, plaqueY, marqueeY, marqueeH, narrow };
}
type SlotRect = ReturnType<typeof jackpotLayout>;

function drawCabinet(c: Pen, r: SlotRect) {
  const { cabW: w, cabH: h, winX, winW, narrow } = r;
  const winTop = r.winTop - r.top;
  const winH = r.winH;
  const rad = Math.min(22, w * 0.045);
  // Subtle ambient shadow behind cabinet frame so it sits solidly over the lake.
  c.save();
  c.shadowColor = '#000c';
  c.shadowBlur = Math.min(34, h * 0.09);
  c.shadowOffsetY = 8;
  c.fillStyle = gradient(c, 0, 0, w, h, GOLD);
  c.beginPath();
  c.roundRect(4, 4, w - 8, h - 8, rad);
  c.fill();
  c.restore();

  // Lacquered crimson outer body + inner brushed brass bezel.
  c.fillStyle = gradient(c, 0, 0, w, h, LACQUER);
  c.beginPath();
  c.roundRect(9, 9, w - 18, h - 18, Math.max(8, rad - 4));
  c.fill();

  // Slim brushed-brass crown arch tucked cleanly above the reel aperture without fighting top words.
  if (!narrow && winTop > 44) {
    const crownW = Math.min(w * 0.22, 138);
    const crownH = 22;
    const crownY = 8;
    c.fillStyle = gradient(c, 0, crownY, 0, crownY + crownH, GOLD);
    c.beginPath();
    c.roundRect(w / 2 - crownW / 2, crownY, crownW, crownH, crownH * 0.48);
    c.fill();
    c.fillStyle = gradient(c, 0, crownY + 2, 0, crownY + crownH - 2, LACQUER);
    c.beginPath();
    c.roundRect(w / 2 - crownW / 2 + 2.5, crownY + 2.5, crownW - 5, crownH - 5, crownH * 0.42);
    c.fill();
    letters(c, '777', w / 2, crownY + crownH * 0.53, crownH * 0.66, '#ffe9a4', 900, 2);
  }

  // Beveled brass aperture around the three drums.
  c.fillStyle = gradient(c, 0, winTop - 6, 0, winTop + winH + 6, GOLD);
  c.beginPath();
  c.roundRect(winX - 6, winTop - 6, winW + 12, winH + 12, 12);
  c.fill();
  c.fillStyle = '#030d14';
  c.beginPath();
  c.roundRect(winX - 1, winTop - 1, winW + 2, winH + 2, 8);
  c.fill();

  // Vertical warm brass marquee bulbs lining both crimson side pillars.
  const bulbR = Math.max(2.8, Math.min(5, winX * 0.16));
  const count = narrow ? 5 : 6;
  for (const bx of [winX * 0.48, w - winX * 0.48]) {
    for (let i = 0; i < count; i++) {
      const by = winTop + (winH * (i + 0.5)) / count;
      c.fillStyle = '#2d1108';
      c.beginPath(); c.arc(bx, by, bulbR * 1.35, 0, Math.PI * 2); c.fill();
      light(c, bx, by, bulbR * 3.0, '#ffb83cb8', '#ff7b0000');
      const g = c.createRadialGradient(bx - bulbR * 0.25, by - bulbR * 0.25, bulbR * 0.1, bx, by, bulbR);
      g.addColorStop(0, '#fffdf0'); g.addColorStop(0.55, '#ffe68e'); g.addColorStop(1, '#e87e0c');
      c.fillStyle = g;
      c.beginPath(); c.arc(bx, by, bulbR, 0, Math.PI * 2); c.fill();
    }
  }
}

function drawStakePlaque(c: Pen, w: number, h: number, wpm: number, mult: number, elapsed: number, dirty: boolean, activeMult: number, busy: boolean) {
  c.fillStyle = gradient(c, 0, 0, w, h, GOLD);
  c.beginPath(); c.roundRect(0, 0, w, h, 14); c.fill();
  c.fillStyle = gradient(c, 0, 0, 0, h, ['#041520', '#0a2934', '#04141d']);
  c.beginPath(); c.roundRect(3, 3, w - 6, h - 6, 11); c.fill();

  const cx = w / 2;
  // Compact top icon: flame/multiplier badge.
  const shownMult = busy ? activeMult : mult;
  if (busy) light(c, cx, h * 0.25, w * 0.44, '#ffbe3955', '#ff920000');
  letters(c, '×' + shownMult, cx, h * 0.26, Math.min(w * 0.38, h * 0.19), busy ? '#fff3a8' : '#ffd26b', 900);
  letters(c, `${wpm}`, cx, h * 0.45, Math.min(w * 0.24, h * 0.11), '#8ff4ea', 800);
  letters(c, 'WPM', cx, h * 0.54, Math.min(w * 0.12, h * 0.055), '#7fb3b8', 700, 1);

  // 15-second clean streak bar with 2.5s notches.
  const bw = w * 0.72, bh = Math.max(8, h * 0.055), bx = cx - bw / 2, by = h * 0.65;
  c.fillStyle = '#07222c';
  c.beginPath(); c.roundRect(bx, by, bw, bh, bh / 2); c.fill();
  const pct = dirty ? 0 : Math.min(1, Math.max(0, elapsed / TRIAL));
  if (pct > 0) {
    c.fillStyle = gradient(c, bx, 0, bx + bw, 0, ['#38d9cf', '#ffcf58', '#ff6438']);
    c.beginPath(); c.roundRect(bx, by, bw * pct, bh, bh / 2); c.fill();
  }
  c.strokeStyle = '#ffd98566'; c.lineWidth = 1;
  for (let i = 1; i < 6; i++) {
    const nx = bx + (bw * i) / 6;
    c.beginPath(); c.moveTo(nx, by + 1); c.lineTo(nx, by + bh - 1); c.stroke();
  }
  letters(c, `${(elapsed / 1000).toFixed(1)}s / 15s`, cx, h * 0.78, Math.min(w * 0.13, h * 0.058), dirty ? '#ff8e70' : '#ffefc8', 700);
  letters(c, '1/3', cx, h * 0.89, Math.min(w * 0.13, h * 0.058), '#8bece0', 800);
}

function drawPayPlaque(c: Pen, w: number, h: number, sheet: HTMLCanvasElement, mult: number) {
  c.fillStyle = gradient(c, 0, 0, w, h, GOLD);
  c.beginPath(); c.roundRect(0, 0, w, h, 14); c.fill();
  c.fillStyle = gradient(c, 0, 0, 0, h, ['#041520', '#0a2934', '#04141d']);
  c.beginPath(); c.roundRect(3, 3, w - 6, h - 6, 11); c.fill();

  const rows: [number, string, string][] = [
    [0, `${120 * mult}`, '#ffe688'],
    [1, `${30 * mult}`, '#8df5a0'],
    [5, `${20 * mult}`, '#88ecff'],
    [3, `${14 * mult}`, '#ffde99'],
    [4, `${10 * mult}`, '#ffd366'],
    [2, `${6 * mult}`, '#ff9f94'],
  ];
  const padY = h * 0.075;
  const rowH = (h - padY * 2 - h * 0.14) / rows.length;
  rows.forEach(([sym, val, col], idx) => {
    const ry = padY + idx * rowH + rowH * 0.5;
    const icon = Math.min(rowH * 0.78, w * 0.25);
    c.drawImage(sheet, sym * 128, 0, 128, 128, w * 0.12, ry - icon / 2, icon, icon);
    letters(c, '×3', w * 0.12 + icon + w * 0.09, ry, Math.min(rowH * 0.42, w * 0.12), '#9bc2c7', 700);
    c.textAlign = 'right';
    c.fillStyle = col;
    c.font = `800 ${Math.min(rowH * 0.56, w * 0.165)}px Inter, sans-serif`;
    c.textBaseline = 'middle';
    c.fillText(val, w * 0.9, ry);
  });
  // Pair row at bottom.
  const py = h - h * 0.11;
  c.strokeStyle = '#ffcf7444'; c.lineWidth = 1;
  c.beginPath(); c.moveTo(w * 0.1, py - h * 0.065); c.lineTo(w * 0.9, py - h * 0.065); c.stroke();
  c.textAlign = 'center';
  letters(c, `2× → ${3 * mult}+`, w / 2, py, Math.min(w * 0.15, h * 0.068), '#ffe9b8', 800);
}

// Single-draw-call GPU shader for all three huge curved 3D slot drums,
// motion blur smear, winning payline glow, chasing perimeter LEDs, and
// a subtle dark reading scrim so falling typing words remain razor sharp.
const REEL_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const REEL_FRAG = `
uniform sampler2D uSheet;
uniform float uStrips[36];
uniform vec3 uPos;
uniform vec3 uVel;
uniform vec3 uMatch;
uniform vec3 uStopped;
uniform float uFlash;
uniform float uTime;
uniform float uAspect;
uniform float uReduced;
varying vec2 vUv;

float stripAt(int col, float idx) {
  float wrapped = mod(floor(idx + 0.5), 12.0);
  if (wrapped < 0.0) wrapped += 12.0;
  int k = int(wrapped + 0.5);
  float sym = 0.0;
  for (int i = 0; i < 12; i++) {
    if (i == k) {
      if (col == 0) sym = uStrips[i];
      else if (col == 1) sym = uStrips[12 + i];
      else sym = uStrips[24 + i];
    }
  }
  return sym;
}

void main() {
  // Split window into 3 drums with brushed brass dividers between them.
  float x3 = vUv.x * 3.0;
  int col = x3 < 1.0 ? 0 : (x3 < 2.0 ? 1 : 2);
  float lx = fract(x3);
  float ly = vUv.y;

  // Vertical brass separators between reels.
  if (col > 0 && lx < 0.036 || col < 2 && lx > 0.964) {
    float g = smoothstep(0.0, 0.018, col > 0 ? lx : 1.0 - lx);
    vec3 brass = mix(vec3(0.32, 0.15, 0.04), vec3(1.0, 0.85, 0.45), 0.55 + 0.35 * sin(ly * 3.14159));
    gl_FragColor = vec4(brass * (0.65 + 0.35 * g), 1.0);
    return;
  }

  float lxMin = col > 0 ? 0.036 : 0.0;
  float lxMax = col < 2 ? 0.964 : 1.0;
  float innerX = (lx - lxMin) / (lxMax - lxMin);
  float pos = col == 0 ? uPos.x : (col == 1 ? uPos.y : uPos.z);
  float vel = col == 0 ? uVel.x : (col == 1 ? uVel.y : uVel.z);
  float matched = col == 0 ? uMatch.x : (col == 1 ? uMatch.y : uMatch.z);
  float isStopped = col == 0 ? uStopped.x : (col == 1 ? uStopped.y : uStopped.z);

  // Cylindrical 3D projection: shows ~2.4 bold large emblems vertically across the sleek backglass.
  float theta = (ly - 0.5) * 1.42;
  float curve = cos(theta);
  float rowOffset = sin(theta) * 1.45;
  float reelCoord = pos + rowOffset;
  float cellIdx = floor(reelCoord + 0.5);
  float cellV = reelCoord - cellIdx + 0.5;
  float sym = stripAt(col, cellIdx);

  // Deep obsidian-jade drum enamel keeps falling typing words highly readable.
  vec3 drumBase = mix(vec3(0.016, 0.048, 0.072), vec3(0.045, 0.115, 0.150), pow(curve, 1.4));
  // Subtle alternating enamel ribbing between stops.
  float seam = 1.0 - smoothstep(0.0, 0.035, min(cellV, 1.0 - cellV));
  drumBase = mix(drumBase, vec3(0.38, 0.25, 0.08), seam * 0.45);

  // Payline band highlight behind the center row (where matches score).
  float centerBand = smoothstep(0.34, 0.25, abs(ly - 0.5));
  float pulse = uReduced > 0.5 ? 1.0 : (0.72 + 0.28 * sin(uTime * 11.0));
  drumBase += mix(vec3(0.08, 0.055, 0.02), vec3(0.18, 0.42, 0.34) * pulse + vec3(0.28, 0.19, 0.04) * uFlash, matched) * centerBand;

  // Exact center-row Jacobian so symbols remain 1:1 round across wide backglass & tall mobile reels.
  float cellW = (uAspect / 3.0) * (lxMax - lxMin);
  float cellH = 1.0 / (1.42 * 1.45);
  float symRatio = cellW / cellH;
  vec2 symUv = vec2((innerX - 0.5) * max(1.0, symRatio) + 0.5, (cellV - 0.5) * max(1.0, 1.0 / symRatio) + 0.5);
  float blur = uReduced > 0.5 ? 0.0 : clamp(vel * 0.035, 0.0, 1.0);

  vec3 colOut = drumBase;
  if (symUv.x >= 0.0 && symUv.x <= 1.0 && symUv.y >= 0.0 && symUv.y <= 1.0) {
    vec2 uvNorm = (symUv - 0.02) / 0.96;
    if (uvNorm.x >= 0.0 && uvNorm.x <= 1.0 && uvNorm.y >= 0.0 && uvNorm.y <= 1.0) {
      float u0 = (sym + uvNorm.x) / 6.0;
      float v0 = uvNorm.y;
      vec4 t = texture2D(uSheet, vec2(u0, v0));
      if (blur > 0.05) {
        float sv = blur * 0.14;
        vec4 t1 = texture2D(uSheet, vec2(u0, clamp(v0 + sv, 0.02, 0.98)));
        vec4 t2 = texture2D(uSheet, vec2(u0, clamp(v0 - sv, 0.02, 0.98)));
        t = mix(t, (t + t1 + t2) / 3.0, min(0.82, blur));
      }
      // Keep symbols rich and luminous while staying softly behind the white/teal/gold words.
      float brightness = mix(0.66, 1.05, centerBand * (0.5 + 0.5 * matched)) + uFlash * matched * 0.30;
      colOut = mix(colOut, t.rgb * brightness * (0.58 + 0.42 * curve), t.a);
    }
  }

  // Subtle curved specular glass sheen + dark edge vignette around each drum.
  float sideShade = smoothstep(0.0, 0.09, innerX) * smoothstep(1.0, 0.91, innerX);
  float topBotShade = smoothstep(0.0, 0.20, ly) * smoothstep(1.0, 0.80, ly);
  colOut *= 0.42 + 0.58 * sideShade * (0.35 + 0.65 * topBotShade);
  colOut += vec3(0.08, 0.11, 0.12) * pow(max(0.0, 1.0 - abs(ly - 0.72) * 4.5), 2.5) * sideShade * 0.45;

  // Payline border frame across the center row (calm gold normally, emerald/gold pulse ONLY while celebrating).
  float boxY = abs(ly - 0.5);
  float lineH = step(0.172, boxY) * step(boxY, 0.184);
  float lineColorMix = matched > 0.5 && uFlash > 0.02 ? 1.0 : 0.0;
  vec3 frameCol = mix(vec3(0.92, 0.68, 0.28) * 0.42, vec3(0.22, 1.0, 0.82) * pulse, lineColorMix);
  colOut = mix(colOut, frameCol, lineH * (lineColorMix > 0.5 ? 0.95 : 0.55));

  // Soft dark reading veil in center-horizontal band so white/teal/gold words pop clearly.
  float scrim = smoothstep(0.45, 0.05, abs(vUv.x - 0.5)) * (1.0 - uFlash * matched * 0.55);
  colOut *= 1.0 - 0.26 * scrim;

  // Tiny stopped LED indicator bar at the very bottom of each drum.
  float led = step(ly, 0.024) * smoothstep(0.28, 0.34, innerX) * smoothstep(0.72, 0.66, innerX);
  colOut = mix(colOut, mix(vec3(0.2, 0.08, 0.04), vec3(0.25, 1.0, 0.78), isStopped), led);

  gl_FragColor = vec4(colOut, 1.0);
}
`;

export function createJackpotGallery(sheet: HTMLCanvasElement, state: JackpotState, run: KoiRun) {
  const book = document.createElement('section');
  book.id = 'jackpot-panel';
  const audio = document.createElement('label');
  audio.className = 'lantern-slider';
  audio.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4Z M16 9q3 3 0 6m3-9q6 6 0 12"/></svg>`;
  const input = document.createElement('input');
  input.type = 'range'; input.min = '0'; input.max = '100'; input.step = '5';
  input.value = String(Math.round(state.sfx * 100));
  input.setAttribute('aria-label', 'Sound effects volume');
  const out = document.createElement('output'); out.textContent = input.value;
  input.oninput = () => { out.textContent = input.value; state.setSfx(Number(input.value) / 100); };
  audio.append(input, out);
  book.append(audio);

  const label = document.querySelector('#koi-rules label')!;
  const original = label.textContent;
  label.textContent = 'Koi Jackpot · Slots';

  const summary = document.createElement('small');
  summary.textContent = 'Two-deck pusher + evolutive brass funnel. Every clean word drops 1 coin (cost −2, free at 0). Only 15s error-free streaks spin the reels (~1 in 3 wins). Higher WPM = bigger stake & jackpot.';
  book.append(summary);

  const table = document.createElement('table');
  table.innerHTML = '<thead><tr><th>WPM</th><th>Mise</th><th>Pair</th><th>3×7</th></tr></thead><tbody>' +
    JACKPOT_TIERS.map(t => `<tr><td>${t.minWpm ? t.minWpm + '+' : '<30'}</td><td>${t.label}</td><td>${3 * t.mult}+</td><td>${120 * t.mult}</td></tr>`).join('') +
    '</tbody>';
  book.append(table);

  const icons = document.createElement('div');
  icons.className = 'jackpot-icons';
  const rows: [number, string][] = [
    [0, '777 · 120× + 3 Koi + 2 towers'],
    [1, 'Clover · 30× + 2 Koi + tower'],
    [5, 'Diamond · 20× + Koi'],
    [3, 'BAR · 14× + tower'],
    [4, 'Bell · 10× + 10 drops'],
    [2, 'Cherry · 6× + 6 drops'],
  ];
  for (const [id, text] of rows) {
    const row = document.createElement('div');
    const c = document.createElement('canvas'); c.width = c.height = 48;
    c.getContext('2d')!.drawImage(sheet, id * 128, 0, 128, 128, 0, 0, 48, 48);
    const span = document.createElement('span'); span.textContent = text;
    row.append(c, span); icons.append(row);
  }
  book.append(icons);

  const stats = document.createElement('small');
  stats.style.whiteSpace = 'pre-line';
  book.append(stats);

  label.after(book);
  let lastKey = '';
  function update() {
    const key = `${state.revision}:${state.spins}:${state.wins}:${run.treasure}`;
    if (key === lastKey) return;
    lastKey = key;
    const rate = state.spins ? Math.round((state.wins / state.spins) * 100) + '%' : '—';
    const head = `Spins: ${state.spins} · Wins: ${state.wins} (${rate}) · Won: ${state.totalBankWon}`;
    stats.textContent = state.history.length ? [head, ...state.history].join('\n') : head;
  }
  return { update, dispose() { book.remove(); label.textContent = original; } };
}

type FlyingCoin = {
  sx: number; sy: number;
  tx: number; ty: number;
  wx: number; wz: number;
  tier: 'common' | 'silver' | 'gold';
  t: number; dur: number;
  spin: number;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  trail: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
};

function makeFlyingCoinTex(base: HTMLImageElement, tier: 'common' | 'silver' | 'gold') {
  const c = document.createElement('canvas'); c.width = 96; c.height = 96;
  const g = c.getContext('2d')!;
  g.beginPath(); g.arc(48, 48, 44, 0, Math.PI * 2); g.clip();
  g.drawImage(base, 0, 0, 96, 96);
  if (tier !== 'common') {
    g.globalCompositeOperation = 'color';
    g.fillStyle = tier === 'gold' ? '#ff3c2e' : '#18edd8';
    g.fillRect(0, 0, 96, 96);
    g.globalCompositeOperation = 'source-over';
  }
  g.strokeStyle = '#ffdf7e'; g.lineWidth = 6;
  g.beginPath(); g.arc(48, 48, 41, 0, Math.PI * 2); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class JackpotCabinet {
  readonly sheet: HTMLCanvasElement;
  private tex: THREE.CanvasTexture;
  private cabinetPanel: Panel;
  private stakePanel: Panel;
  private payPanel: Panel;
  private flying: FlyingCoin[] = [];
  private flyingTex: Record<'common' | 'silver' | 'gold', THREE.CanvasTexture>;
  private trailGeo = new THREE.PlaneGeometry(1, 1);
  private reelMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private uniforms: {
    uSheet: { value: THREE.Texture };
    uStrips: { value: number[] };
    uPos: { value: THREE.Vector3 };
    uVel: { value: THREE.Vector3 };
    uMatch: { value: THREE.Vector3 };
    uStopped: { value: THREE.Vector3 };
    uFlash: { value: number };
    uTime: { value: number };
    uAspect: { value: number };
    uReduced: { value: number };
  };
  private rect?: SlotRect;
  private lastStakeStamp = '';
  private lastPayMult = -1;
  private res = 1;

  constructor(private group: THREE.Group, coinImage: HTMLImageElement) {
    this.sheet = slotSheet();
    this.tex = new THREE.CanvasTexture(this.sheet);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.generateMipmaps = true;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.tex.anisotropy = 4;
    this.flyingTex = {
      common: makeFlyingCoinTex(coinImage, 'common'),
      silver: makeFlyingCoinTex(coinImage, 'silver'),
      gold: makeFlyingCoinTex(coinImage, 'gold'),
    };

    this.cabinetPanel = new Panel(group, -86, 'jackpot-cabinet');
    this.stakePanel = new Panel(group, -84, 'jackpot-stake');
    this.payPanel = new Panel(group, -84, 'jackpot-pay');

    const flatStrips: number[] = [];
    for (const strip of JACKPOT_STRIPS) flatStrips.push(...strip);
    this.uniforms = {
      uSheet: { value: this.tex },
      uStrips: { value: flatStrips },
      uPos: { value: new THREE.Vector3(0, 7, 2) },
      uVel: { value: new THREE.Vector3(0, 0, 0) },
      uMatch: { value: new THREE.Vector3(0, 0, 0) },
      uStopped: { value: new THREE.Vector3(1, 1, 1) },
      uFlash: { value: 0 },
      uTime: { value: 0 },
      uAspect: { value: 2 },
      uReduced: { value: 0 },
    };
    // transparent: true keeps the reels in the same Three.js render queue as Panel
    // so renderOrder=-85 strictly draws in front of jackpot-cabinet (-86) and behind words (10).
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: REEL_VERT,
      fragmentShader: REEL_FRAG,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    });
    this.reelMesh = new THREE.Mesh(new THREE.PlaneGeometry(), mat);
    this.reelMesh.name = 'jackpot-reels';
    this.reelMesh.renderOrder = -85;
    this.reelMesh.frustumCulled = false;
    group.add(this.reelMesh);
  }

  resize(frame: Frame, resolution: number) {
    this.res = Math.min(2, resolution);
    const r = this.rect = jackpotLayout(frame);
    this.cabinetPanel.draw(r.cabW, r.cabH, this.res, c => drawCabinet(c, r));
    this.cabinetPanel.place(r.cx, r.top + r.cabH * 0.5, r.cabW, r.cabH);
    this.reelMesh.position.set(r.cx, -(r.winTop + r.winH * 0.5), 0);
    this.reelMesh.scale.set(r.winW, r.winH, 1);
    this.uniforms.uAspect.value = r.winW / r.winH;
    this.lastStakeStamp = '';
    this.lastPayMult = -1;
  }

  sync(dt: number, slots: JackpotSlots, r: KoiRun, reduced: boolean) {
    const rect = this.rect;
    if (!rect) return;
    const u = this.uniforms;
    u.uPos.value.set(slots.position[0], slots.position[1], slots.position[2]);
    u.uVel.value.set(slots.velocity[0], slots.velocity[1], slots.velocity[2]);
    u.uMatch.value.set(slots.match[0] ? 1 : 0, slots.match[1] ? 1 : 0, slots.match[2] ? 1 : 0);
    u.uStopped.value.set(slots.stopped > 0 ? 1 : 0, slots.stopped > 1 ? 1 : 0, slots.stopped > 2 ? 1 : 0);
    u.uFlash.value = slots.winFlash;
    u.uReduced.value = reduced ? 1 : 0;
    if (!reduced) u.uTime.value = (u.uTime.value + dt) % 628.318;

    if (rect.plaqueW < 76) {
      this.stakePanel.place(0, 0, 0, 0);
      this.payPanel.place(0, 0, 0, 0);
      return;
    }

    const liveWpm = r.pace.average || r.pace.wpm;
    const stake = jackpotStake(liveWpm);
    const tenths = Math.floor(r.pace.elapsed / 100);
    const stakeStamp = `${liveWpm}:${stake.mult}:${tenths}:${r.dirty}:${slots.busy}:${slots.lastMult}`;
    if (stakeStamp !== this.lastStakeStamp) {
      this.lastStakeStamp = stakeStamp;
      this.stakePanel.draw(rect.plaqueW, rect.plaqueH, this.res, (c, w, h) =>
        drawStakePlaque(c, w, h, liveWpm, stake.mult, r.pace.elapsed, r.dirty, slots.lastMult, slots.busy));
      this.stakePanel.place(rect.cx - rect.cabW * 0.5 - rect.plaqueW * 0.5 - 12, rect.plaqueY, rect.plaqueW, rect.plaqueH);
    }

    const payMult = slots.busy ? slots.lastMult : stake.mult;
    if (payMult !== this.lastPayMult) {
      this.lastPayMult = payMult;
      this.payPanel.draw(rect.plaqueW, rect.plaqueH, this.res, (c, w, h) =>
        drawPayPlaque(c, w, h, this.sheet, payMult));
      this.payPanel.place(rect.cx + rect.cabW * 0.5 + rect.plaqueW * 0.5 + 12, rect.plaqueY, rect.plaqueW, rect.plaqueH);
    }
  }

  // Launch a gleaming spinning coin straight OUT of the typed word across the slot machine
  // down to the exact projected landing spot on the elevated 3D upper deck!
  launchWordCoin(sx: number, sy: number, tx: number, ty: number, wx: number, wz: number, tier: 'common' | 'silver' | 'gold') {
    if (this.flying.length >= 12) return;
    const mat = new THREE.MeshBasicMaterial({ map: this.flyingTex[tier], transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(this.trailGeo, mat);
    mesh.renderOrder = 22;
    const trailMat = new THREE.MeshBasicMaterial({
      color: tier === 'gold' ? '#ff7c52' : tier === 'silver' ? '#63fff0' : '#ffe278',
      transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false,
    });
    const trail = new THREE.Mesh(this.trailGeo, trailMat);
    trail.renderOrder = 21;
    this.group.add(trail, mesh);
    this.flying.push({ sx, sy, tx, ty, wx, wz, tier, t: 0, dur: 0.28, spin: 0, mesh, trail });
  }

  updateFlying(dt: number, onLand: (wx: number, wz: number, tier: 'common' | 'silver' | 'gold') => void) {
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i];
      f.t += dt;
      const u = Math.min(1, f.t / f.dur);
      // Slight upward pop then gravity plunge directly onto the deck!
      const x = f.sx + (f.tx - f.sx) * u;
      const easeY = u * u;
      const hop = -Math.sin(u * Math.PI) * 24;
      const y = f.sy + (f.ty - f.sy) * easeY + hop;
      const size = 34 - u * 14;
      const flip = 0.28 + 0.72 * Math.abs(Math.cos(u * Math.PI * 3.5));
      f.mesh.position.set(x, -y, 0);
      f.mesh.scale.set(size * flip, size, 1);
      f.mesh.rotation.z = u * 2.2;
      // Glowing streak trailing above the plunging coin.
      const prevU = Math.max(0, u - 0.16);
      const px = f.sx + (f.tx - f.sx) * prevU;
      const py = f.sy + (f.ty - f.sy) * (prevU * prevU) - Math.sin(prevU * Math.PI) * 24;
      const len = Math.max(6, Math.hypot(x - px, y - py));
      f.trail.position.set((x + px) * 0.5, -(y + py) * 0.5, 0);
      f.trail.scale.set(size * 0.36, len, 1);
      f.trail.rotation.z = Math.atan2(-(y - py), x - px) - Math.PI / 2;
      f.trail.material.opacity = 0.55 * (1 - u * 0.5);
      if (u >= 1) {
        onLand(f.wx, f.wz, f.tier);
        f.mesh.removeFromParent(); f.mesh.material.dispose();
        f.trail.removeFromParent(); f.trail.material.dispose();
        this.flying.splice(i, 1);
      }
    }
  }

  get flyingCount() { return this.flying.length; }

  dispose() {
    for (const f of this.flying) {
      f.mesh.removeFromParent(); f.mesh.material.dispose();
      f.trail.removeFromParent(); f.trail.material.dispose();
    }
    this.flying.length = 0;
    this.flyingTex.common.dispose(); this.flyingTex.silver.dispose(); this.flyingTex.gold.dispose();
    this.trailGeo.dispose();
    this.cabinetPanel.dispose();
    this.stakePanel.dispose();
    this.payPanel.dispose();
    this.reelMesh.geometry.dispose();
    this.reelMesh.material.dispose();
    this.tex.dispose();
  }
}

export function jackpotMarquee(c: Pen, w: number, h: number, r: KoiRun, slots: JackpotSlots) {
  c.fillStyle = slots.winFlash > 0.25 ? '#103e3a' : '#061923';
  c.strokeStyle = slots.winFlash > 0.25 ? '#48ffde' : '#e6b25b';
  c.lineWidth = 2;
  c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, h * 0.22); c.fill(); c.stroke();

  const liveWpm = r.pace.average || r.pace.wpm;
  const stake = jackpotStake(liveWpm);
  if (r.warning > 0) {
    letters(c, `−${r.lastCost || 0}`, w * 0.5, h * 0.52, h * 0.54, '#ff9d7a', 900);
    return;
  }
  if (slots.busy && slots.result) {
    const win = slots.result !== 'NO MATCH';
    letters(c, slots.result, w * 0.5, h * 0.52, h * (win ? 0.5 : 0.4), win ? '#fff09d' : '#96b4ba', 900);
    return;
  }
  if (slots.busy) {
    letters(c, `×${slots.lastMult}`, w * 0.5, h * 0.52, h * 0.54, '#ffe9a4', 900);
    return;
  }
  if (r.receipt) {
    letters(c, r.receipt.text, w * 0.5, h * 0.52, Math.min(h * 0.36, w * 0.045), '#ffe9a4', 800);
    return;
  }
  const secs = (r.pace.elapsed / 1000).toFixed(1);
  letters(c, `${secs}s / 15s`, w * 0.26, h * 0.52, h * 0.4, '#e6f7f5', 800);
  letters(c, `×${stake.mult}`, w * 0.54, h * 0.52, h * 0.5, '#ffd46b', 900);
  letters(c, `${r.pending}`, w * 0.8, h * 0.52, h * 0.4, '#92f3e6', 800);
}
