import * as THREE from 'three';
import { gradient, letters, light, type Frame, type Pen } from './koi-art.js';
import { Panel } from './koi-panel.js';
import { JACKPOT_STRIPS, JACKPOT_TIERS, jackpotStake, towerNotch, towerNotchCrossing, type JackpotSlots, type JackpotState } from './jackpot.js';
import { TRIAL, type KoiRun } from './koi-engine.js';
import { slotSheet } from './koi-festival-art.js';
import { krFlyingCoinCanvas } from './jackpot-art.js';

const CHROME = ['#3d444e', '#b6bcc5', '#eceae4', '#868f9c', '#2b3038', '#cfd4db', '#4c5460'];
const CHASSIS = ['#0e0f12', '#17191f', '#1f2229', '#14161b', '#0a0b0e'];
const NEON_RIM = ['#cbb087', '#dce2e8', '#8d9fb3'];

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
  c.fillStyle = gradient(c, 0, 0, w, h, NEON_RIM);
  c.beginPath();
  c.roundRect(4, 4, w - 8, h - 8, rad);
  c.fill();
  c.restore();

  // Matte obsidian carbon body with subtle glassmorphic sheen.
  c.fillStyle = gradient(c, 0, 0, 0, h, CHASSIS);
  c.beginPath();
  c.roundRect(7, 7, w - 14, h - 14, Math.max(8, rad - 3));
  c.fill();

  // Sleek titanium crown badge above the reel aperture.
  if (!narrow && winTop > 44) {
    const crownW = Math.min(w * 0.24, 152);
    const crownH = 21;
    const crownY = 8;
    c.fillStyle = gradient(c, w / 2 - crownW / 2, crownY, w / 2 + crownW / 2, crownY, NEON_RIM);
    c.beginPath();
    c.roundRect(w / 2 - crownW / 2, crownY, crownW, crownH, crownH * 0.48);
    c.fill();
    c.fillStyle = '#070b14';
    c.beginPath();
    c.roundRect(w / 2 - crownW / 2 + 2, crownY + 2, crownW - 4, crownH - 4, crownH * 0.42);
    c.fill();
    letters(c, 'KEYBOARDRAGE', w / 2, crownY + crownH * 0.54, crownH * 0.46, '#e8f9ff', 800, 2);
  }

  // Brushed chrome inner aperture framing the three drums.
  c.fillStyle = gradient(c, 0, winTop - 4, 0, winTop + winH + 4, CHROME);
  c.beginPath();
  c.roundRect(winX - 4, winTop - 4, winW + 8, winH + 8, 12);
  c.fill();
  c.fillStyle = '#04070f';
  c.beginPath();
  c.roundRect(winX - 1, winTop - 1, winW + 2, winH + 2, 8);
  c.fill();

  // Subtle top coin-entry chutes (one over each reel column) feeding the pegboard.
  for (let i = 0; i < 3; i++) {
    const sx = winX + winW * ((i + 0.5) / 3);
    const sw = Math.min(48, winW * 0.085);
    c.fillStyle = 'rgba(218,195,152,0.34)';
    c.beginPath();
    c.roundRect(sx - sw * 0.5, winTop - 3, sw, 5, 2.5);
    c.fill();
  }

  // Subtle alternating warm champagne / cool steel LED nodes on both pillars.
  const bulbR = Math.max(2.6, Math.min(4.2, winX * 0.14));
  const count = narrow ? 5 : 6;
  for (const bx of [winX * 0.48, w - winX * 0.48]) {
    for (let i = 0; i < count; i++) {
      const by = winTop + (winH * (i + 0.5)) / count;
      const warm = i % 2 === 0;
      light(c, bx, by, bulbR * 2.8, warm ? '#e6c58b66' : '#a8c0d466', '#00000000');
      c.fillStyle = warm ? '#f4e8d2' : '#dfe8f0';
      c.beginPath(); c.arc(bx, by, bulbR, 0, Math.PI * 2); c.fill();
    }
  }
}

function drawStakePlaque(c: Pen, w: number, h: number, wpm: number, mult: number, progressMs: number, boost: number, dirty: boolean, activeMult: number, busy: boolean) {
  const turboOn = !dirty && boost > 1.15;
  c.fillStyle = gradient(c, 0, 0, w, h, turboOn ? ['#80c4a2', '#e0bc7a', '#9ab6cc'] : ['rgba(203,176,135,0.48)', 'rgba(232,226,216,0.20)', 'rgba(144,178,204,0.42)']);
  c.beginPath(); c.roundRect(0, 0, w, h, 14); c.fill();
  c.fillStyle = gradient(c, 0, 0, 0, h, ['#121419', '#191c23', '#0e1014']);
  c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, 12); c.fill();

  const cx = w / 2;
  const shownMult = busy ? activeMult : mult;
  if (busy || turboOn) light(c, cx, h * 0.25, w * 0.44, turboOn ? '#7bc09e33' : '#e0bc7a33', '#00000000');
  letters(c, '×' + shownMult, cx, h * 0.26, Math.min(w * 0.38, h * 0.19), busy || turboOn ? '#8ad1ae' : '#e3b96e', 900);
  letters(c, `${wpm}`, cx, h * 0.45, Math.min(w * 0.24, h * 0.11), '#9ec0d9', 800);
  letters(c, 'WPM', cx, h * 0.54, Math.min(w * 0.12, h * 0.055), '#9aa1ae', 700, 1);

  const bw = w * 0.72, bh = Math.max(8, h * 0.055), bx = cx - bw / 2, by = h * 0.65;
  c.fillStyle = '#1b1f27';
  c.beginPath(); c.roundRect(bx, by, bw, bh, bh / 2); c.fill();
  const pct = dirty ? 0 : Math.min(1, Math.max(0, progressMs / TRIAL));
  if (pct > 0) {
    c.fillStyle = gradient(c, bx, 0, bx + bw, 0, turboOn ? ['#7fc4a2', '#e0bc7a', '#f0d89e'] : ['#8fb6d1', '#c9a97e', '#7bc09e']);
    c.beginPath(); c.roundRect(bx, by, bw * pct, bh, bh / 2); c.fill();
  }
  c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 1;
  for (let i = 1; i < 6; i++) {
    const nx = bx + (bw * i) / 6;
    c.beginPath(); c.moveTo(nx, by + 1); c.lineTo(nx, by + bh - 1); c.stroke();
  }
  const barLabel = turboOn ? `⚡ ${boost.toFixed(1)}× · ${(progressMs / 1000).toFixed(1)}s` : `${(progressMs / 1000).toFixed(1)}s / 15s`;
  letters(c, barLabel, cx, h * 0.78, Math.min(w * 0.125, h * 0.056), dirty ? '#cf6d72' : turboOn ? '#8ad1ae' : '#f0ece4', 700);
  letters(c, '61%', cx, h * 0.89, Math.min(w * 0.13, h * 0.058), '#84c4a4', 800);
}

function drawPayPlaque(c: Pen, w: number, h: number, sheet: HTMLCanvasElement, mult: number) {
  c.fillStyle = gradient(c, 0, 0, w, h, ['rgba(144,178,204,0.44)', 'rgba(232,226,216,0.20)', 'rgba(203,176,135,0.48)']);
  c.beginPath(); c.roundRect(0, 0, w, h, 14); c.fill();
  c.fillStyle = gradient(c, 0, 0, 0, h, ['#121419', '#191c23', '#0e1014']);
  c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, 12); c.fill();

  const rows: [number, string, string][] = [
    [0, `${150 * mult}`, '#e3b96e'],
    [1, `${45 * mult}`, '#84c4a4'],
    [5, `${30 * mult}`, '#9ec0d9'],
    [3, `${22 * mult}`, '#e6e2da'],
    [4, `${16 * mult}`, '#cbb087'],
    [2, `${10 * mult}`, '#d1787d'],
  ];
  const padY = h * 0.075;
  const rowH = (h - padY * 2 - h * 0.14) / rows.length;
  rows.forEach(([sym, val, col], idx) => {
    const ry = padY + idx * rowH + rowH * 0.5;
    const icon = Math.min(rowH * 0.78, w * 0.25);
    c.drawImage(sheet, sym * 128, 0, 128, 128, w * 0.12, ry - icon / 2, icon, icon);
    letters(c, '×3', w * 0.12 + icon + w * 0.09, ry, Math.min(rowH * 0.42, w * 0.12), '#9aa8c0', 700);
    c.textAlign = 'right';
    c.fillStyle = col;
    c.font = `800 ${Math.min(rowH * 0.56, w * 0.165)}px Inter, sans-serif`;
    c.textBaseline = 'middle';
    c.fillText(val, w * 0.9, ry);
  });
  const py = h - h * 0.11;
  c.strokeStyle = 'rgba(255,255,255,0.14)'; c.lineWidth = 1;
  c.beginPath(); c.moveTo(w * 0.1, py - h * 0.065); c.lineTo(w * 0.9, py - h * 0.065); c.stroke();
  c.textAlign = 'center';
  letters(c, `2× → ${4 * mult}+`, w / 2, py, Math.min(w * 0.15, h * 0.068), '#f8f8f2', 800);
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

// Shared smoked-glass transmission. The reels dim RGB; translucent coin decals let
// the existing backglass show through by applying the same transmission to alpha.
const REEL_GLASS = `
float reelGlass(float x, float match, float flash) {
  float scrim = (1.0 - smoothstep(0.05, 0.45, abs(x - 0.5))) * (1.0 - flash * match * 0.55);
  return 1.0 - 0.26 * scrim;
}
`;

const REEL_FRAG = `
${REEL_GLASS}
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

  // Vertical brushed chrome dividers between reels.
  if (col > 0 && lx < 0.032 || col < 2 && lx > 0.968) {
    float g = smoothstep(0.0, 0.016, col > 0 ? lx : 1.0 - lx);
    vec3 steel = mix(vec3(0.20, 0.26, 0.36), vec3(0.68, 0.80, 0.95), 0.5 + 0.35 * sin(ly * 3.14159));
    gl_FragColor = vec4(steel * (0.65 + 0.35 * g), 1.0);
    return;
  }

  float lxMin = col > 0 ? 0.032 : 0.0;
  float lxMax = col < 2 ? 0.968 : 1.0;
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

  // Deep obsidian-carbon drum enamel keeps falling KeyboardRage words crisp and readable.
  vec3 drumBase = mix(vec3(0.014, 0.020, 0.040), vec3(0.036, 0.052, 0.095), pow(curve, 1.4));
  float seam = 1.0 - smoothstep(0.0, 0.032, min(cellV, 1.0 - cellV));
  drumBase = mix(drumBase, vec3(0.42, 0.62, 0.85), seam * 0.25);

  // Payline band highlight behind the center row (subtle slate idle, warm sage/champagne win).
  float centerBand = smoothstep(0.34, 0.25, abs(ly - 0.5));
  float pulse = uReduced > 0.5 ? 1.0 : (0.72 + 0.28 * sin(uTime * 11.0));
  drumBase += mix(vec3(0.035, 0.038, 0.044), vec3(0.14, 0.28, 0.21) * pulse + vec3(0.22, 0.18, 0.12) * uFlash, matched) * centerBand;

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

  // Payline border frame across the center row (warm muted brass hairline, sage pulse on win).
  float boxY = abs(ly - 0.5);
  float lineH = step(0.172, boxY) * step(boxY, 0.184);
  float lineColorMix = matched > 0.5 && uFlash > 0.02 ? 1.0 : 0.0;
  vec3 frameCol = mix(vec3(0.76, 0.68, 0.52) * 0.34, vec3(0.50, 0.78, 0.63) * pulse, lineColorMix);
  colOut = mix(colOut, frameCol, lineH * (lineColorMix > 0.5 ? 0.90 : 0.48));

  // Soft dark reading veil in center-horizontal band so white/teal/gold words pop clearly.
  colOut *= reelGlass(vUv.x, matched, uFlash);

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
  label.textContent = 'KeyboardRage · Jackpot';

  const summary = document.createElement('small');
  summary.textContent = 'Two-deck carbon pusher + evolutive cyan funnel. Every clean word drops 1 KR token (cost −2, free at 0). Only 15s error-free streaks spin the reels (61% wins · 9% jackpots · 777 = 1/64). Higher WPM = bigger stake & jackpot.';
  book.append(summary);

  const table = document.createElement('table');
  table.innerHTML = '<thead><tr><th>WPM</th><th>Mise</th><th>Pair</th><th>3×7</th></tr></thead><tbody>' +
    JACKPOT_TIERS.map(t => `<tr><td>${t.minWpm ? t.minWpm + '+' : '<30'}</td><td>${t.label}</td><td>${4 * t.mult}+</td><td>${150 * t.mult}</td></tr>`).join('') +
    '</tbody>';
  book.append(table);

  const icons = document.createElement('div');
  icons.className = 'jackpot-icons';
  const rows: [number, string][] = [
    [0, '777 · 150× + 4 KR + 2 towers'],
    [1, 'Clover · 45× + 3 KR + tower'],
    [5, 'Diamond · 30× + 2 KR'],
    [3, 'BAR · 22× + KR + tower'],
    [4, 'Bell · 16× + 12 drops'],
    [2, 'Cherry · 10× + 8 drops'],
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

type Peg = {
  x: number;
  y: number;
  row: number;
  flash: number;
};

type FlyingCoin = {
  x: number; y: number;
  vx: number; vy: number;
  age: number;
  tier: 'common' | 'silver' | 'gold';
  value: number;
  isJackpot: boolean;
  px: number; py: number;
  outlet?: { x: number; z: number; vx: number; slot: number };
  notch?: number;
  notchHit?: number;
};

const MAX_PEGS = 64;
const MAX_BOARD_COINS = 320;
const MAX_JACKPOT_BOARD_COINS = 240;
const PEG_COL_IDLE = new THREE.Color('#1d242c');
const PEG_COL_HIT = new THREE.Color('#d4c4a6');
const PEG_COL_GOLD = new THREE.Color('#c9ab73');
const COIN_TINT_WORD = new THREE.Color('#ffffff');
const COIN_TINT_JP = new THREE.Color('#e2ecf7');
const COIN_TINT_CROWN = new THREE.Color('#8e9cb0');
const TRAIL_WORD_GOLD = new THREE.Color('#e3b96e');
const TRAIL_WORD_BLUE = new THREE.Color('#95bad4');
const TRAIL_WORD_BASE = new THREE.Color('#d6dce3');
const TRAIL_JP = new THREE.Color('#cbd5df');

function makePegTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d')!;
  // Machined recessed collar + domed brushed chrome arcade pin head!
  const outer = g.createRadialGradient(32, 32, 16, 32, 32, 31);
  outer.addColorStop(0, '#0a1220');
  outer.addColorStop(0.55, '#1b2638');
  outer.addColorStop(0.85, '#7e93ad');
  outer.addColorStop(1, 'rgba(120,145,175,0)');
  g.fillStyle = outer;
  g.beginPath(); g.arc(32, 32, 31, 0, Math.PI * 2); g.fill();

  const dome = g.createRadialGradient(25, 23, 2, 32, 32, 21);
  dome.addColorStop(0, '#ffffff');
  dome.addColorStop(0.32, '#d5e4f5');
  dome.addColorStop(0.72, '#697e99');
  dome.addColorStop(1, '#263142');
  g.fillStyle = dome;
  g.beginPath(); g.arc(32, 32, 21, 0, Math.PI * 2); g.fill();

  g.strokeStyle = 'rgba(255,255,255,0.45)';
  g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(22, 22); g.lineTo(29, 29); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePegRingTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d')!;
  const ring = g.createRadialGradient(32, 32, 10, 32, 32, 31);
  ring.addColorStop(0, 'rgba(220,206,180,0)');
  ring.addColorStop(0.45, 'rgba(220,206,180,0.52)');
  ring.addColorStop(0.75, 'rgba(196,170,126,0.16)');
  ring.addColorStop(1, 'rgba(220,206,180,0)');
  g.fillStyle = ring;
  g.beginPath(); g.arc(32, 32, 31, 0, Math.PI * 2); g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFlyingCoinTex(tier: 'common' | 'silver' | 'gold') {
  const tex = new THREE.CanvasTexture(krFlyingCoinCanvas(tier));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const TOWER_LETTERS = ['T', 'O', 'W', 'E', 'R'];
const NOTCH_BOTTOM_INSET = 2;
const notchDepth = (radius: number) => 2 * radius + 8;

function drawTowerBar(
  c: Pen, w: number, h: number,
  locks: readonly boolean[], chaserIdx: number, cooling: boolean,
  lockFlash: readonly number[], completeFlash: number, coinR: number,
) {
  c.clearRect(0, 0, w, h);
  for (let i = 0; i < 5; i++) {
    const { center: x, halfWidth } = towerNotch(i, w, coinR);
    const locked = locks[i];
    const lit = i === chaserIdx;
    const fl = lockFlash[i];

    // Two open rails below each letter. No fill or joining bar behind falling words.
    const y = h - notchDepth(coinR);
    const ready = lit && !cooling && !locked;
    c.beginPath();
    c.moveTo(x - halfWidth, y);
    c.lineTo(x - halfWidth, h);
    c.moveTo(x + halfWidth, y);
    c.lineTo(x + halfWidth, h);
    c.strokeStyle = '#080b12e8';
    c.lineWidth = 3.4;
    c.stroke();
    c.strokeStyle = locked ? '#92ecc3' : ready ? '#ffe4aa' : '#8c959e';
    c.lineWidth = locked || ready ? 1.9 : 1.1;
    c.stroke();

    // A settled green letter + check stay visible after the active target advances.
    const fg = locked ? '#a6f5ce' : completeFlash > .12 || ready ? '#ffe4aa' : '#c1c6cb';
    c.save();
    c.shadowColor = '#040609';
    c.shadowBlur = 3;
    letters(c, TOWER_LETTERS[i], x, (y + h) * .5, Math.min(14, coinR * 1.36), fg, 900);
    if (locked) {
      c.lineWidth = 1.5 + fl * .35;
      c.strokeStyle = fg;
      c.beginPath();
      const markX = x + halfWidth + 4;
      const markY = h - 5;
      c.moveTo(markX, markY - 1);
      c.lineTo(markX + 3, markY + 2);
      c.lineTo(markX + 8, markY - 4);
      c.stroke();
    }
    c.restore();
  }
}

export class JackpotCabinet {
  readonly sheet: HTMLCanvasElement;
  private tex: THREE.CanvasTexture;
  private cabinetPanel: Panel;
  private towerPanel: Panel;
  private stakePanel: Panel;
  private payPanel: Panel;
  private chaserIdx = 0;
  private chaserClock = 0;
  private lockCooldown = 0;
  private shimmerT = 0;
  private lockFlash = [0, 0, 0, 0, 0];
  private completeFlash = 0;
  private lastTowerStamp = '';
  private pegs: Peg[] = [];
  private pegR = 5;
  private coinR = 11;
  private pegTex: THREE.CanvasTexture;
  private pegRingTex: THREE.CanvasTexture;
  private pegMesh: THREE.InstancedMesh;
  private pegGlowMesh: THREE.InstancedMesh;
  private coinMesh: THREE.InstancedMesh;
  private coinTrailMesh: THREE.InstancedMesh;
  private tmpMat = new THREE.Matrix4();
  private tmpPos = new THREE.Vector3();
  private tmpScale = new THREE.Vector3(1, 1, 1);
  private tmpQuat = new THREE.Quaternion();
  private tmpZAxis = new THREE.Vector3(0, 0, 1);
  private tmpColor = new THREE.Color();
  private flying: FlyingCoin[] = [];
  private jackpotOnBoard = 0;
  private coinTex: THREE.CanvasTexture;
  private trailGeo = new THREE.PlaneGeometry(1, 1);
  private stepAccum = 0;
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
  private glassSpan = { value: new THREE.Vector2(0, 1) };
  private lastStakeStamp = '';
  private lastPayMult = -1;
  private res = 1;

  constructor(private group: THREE.Group) {
    this.sheet = slotSheet();
    this.tex = new THREE.CanvasTexture(this.sheet);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.generateMipmaps = true;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.tex.anisotropy = 4;
    this.coinTex = makeFlyingCoinTex('common');

    this.cabinetPanel = new Panel(group, -86, 'jackpot-cabinet');
    this.towerPanel = new Panel(group, -82.6, 'tower-gates');
    this.stakePanel = new Panel(group, -84, 'jackpot-stake');
    this.payPanel = new Panel(group, -84, 'jackpot-pay');

    // Machined chrome Pachinko/Plinko pegs mounted on the front glass of the slot cabinet
    // (renderOrder -84/-83/-82/-81: crisp over reels (-85), cleanly BEHIND falling words (10)!).
    this.pegTex = makePegTex();
    this.pegRingTex = makePegRingTex();
    const pegGlowMat = new THREE.MeshBasicMaterial({
      map: this.pegRingTex, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.pegGlowMesh = new THREE.InstancedMesh(this.trailGeo, pegGlowMat, MAX_PEGS);
    this.pegGlowMesh.renderOrder = -84;
    this.pegGlowMesh.count = 0;
    this.pegGlowMesh.frustumCulled = false;

    const pegMat = new THREE.MeshBasicMaterial({
      map: this.pegTex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.pegMesh = new THREE.InstancedMesh(this.trailGeo, pegMat, MAX_PEGS);
    this.pegMesh.renderOrder = -83;
    this.pegMesh.count = 0;
    this.pegMesh.frustumCulled = false;

    // GPU-instanced pegboard coins & additive trails (2 draw calls total for up to 320 coins!).
    const coinTrailMat = new THREE.MeshBasicMaterial({
      color: '#ffffff', transparent: true, opacity: 0.28,
      blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.coinTrailMesh = new THREE.InstancedMesh(this.trailGeo, coinTrailMat, MAX_BOARD_COINS);
    this.coinTrailMesh.renderOrder = -82;
    this.coinTrailMesh.count = 0;
    this.coinTrailMesh.frustumCulled = false;

    const coinMat = new THREE.MeshBasicMaterial({
      map: this.coinTex, transparent: true, opacity: 0.92,
      depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.coinMesh = new THREE.InstancedMesh(this.trailGeo, coinMat, MAX_BOARD_COINS);
    this.coinMesh.renderOrder = -81;
    this.coinMesh.count = 0;
    this.coinMesh.frustumCulled = false;
    group.add(this.pegGlowMesh, this.pegMesh, this.coinTrailMesh, this.coinMesh);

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
    for (const mat of [coinMat, coinTrailMat]) {
      mat.onBeforeCompile = shader => {
        shader.uniforms.uGlassSpan = this.glassSpan;
        shader.uniforms.uMatch = this.uniforms.uMatch;
        shader.uniforms.uFlash = this.uniforms.uFlash;
        shader.vertexShader = `uniform vec2 uGlassSpan; varying float vGlassX;
${shader.vertexShader}`
          .replace('#include <project_vertex>', `#include <project_vertex>
            vGlassX = ((instanceMatrix * vec4(transformed, 1.0)).x - uGlassSpan.x) * uGlassSpan.y;`);
        shader.fragmentShader = `uniform vec3 uMatch; uniform float uFlash; varying float vGlassX;
          ${REEL_GLASS}
${shader.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
            float glassMatch = vGlassX < 1.0 / 3.0 ? uMatch.x : (vGlassX < 2.0 / 3.0 ? uMatch.y : uMatch.z);
            diffuseColor.a *= reelGlass(vGlassX, glassMatch, uFlash);`);
      };
    }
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
    this.glassSpan.value.set(r.cx - r.winW * .5, 1 / r.winW);
    this.buildPegs(r);
    this.lastStakeStamp = '';
    this.lastPayMult = -1;
    this.lastTowerStamp = '';
  }

  syncTowerBar(dt: number, locks: readonly boolean[], _towerActive: boolean, reduced: boolean) {
    const r = this.rect;
    if (!r) return;
    if (!reduced) this.shimmerT += dt;
    this.lockCooldown = Math.max(0, this.lockCooldown - dt);
    this.completeFlash = Math.max(0, this.completeFlash - dt * 1.4);
    let anyFlash = false;
    for (let i = 0; i < 5; i++) {
      if (this.lockFlash[i] > 0) {
        this.lockFlash[i] = Math.max(0, this.lockFlash[i] - dt * 2.5);
        anyFlash = true;
      }
    }
    this.chaserClock += dt;
    // Calm, steady diode cycle across ALL 5 letters (including already locked ones!).
    if (this.chaserClock >= 0.55) {
      this.chaserClock %= 0.55;
      this.chaserIdx = (this.chaserIdx + 1) % 5;
    }
    const barH = notchDepth(this.coinR) + 2;
    const mask = locks.reduce((acc, on, i) => acc | (on ? 1 << i : 0), 0);
    const cooling = this.lockCooldown > 0;
    const animKey = (anyFlash || this.completeFlash > 0.02 ? Math.floor(this.shimmerT * 20) : 0) * 2 + (cooling ? 1 : 0);
    const stamp = `${r.winW}:${barH}:${mask}:${this.chaserIdx}:${animKey}`;
    if (stamp !== this.lastTowerStamp) {
      this.lastTowerStamp = stamp;
      this.towerPanel.draw(r.winW, barH, this.res, (c, w, h) =>
        drawTowerBar(c, w, h, locks, this.chaserIdx, cooling, this.lockFlash, this.completeFlash, this.coinR));
      this.towerPanel.place(r.cx, r.winBottom - barH * 0.5 - NOTCH_BOTTOM_INSET, r.winW, barH);
    }
  }

  get activeChaserIdx() { return this.chaserIdx; }
  get canLockTowerLetter() { return this.lockCooldown <= 0; }
  setChaserIdxForTest(idx: number) { this.chaserIdx = ((idx % 5) + 5) % 5; this.chaserClock = 0; }
  notifyTowerGate(slot: number, res: 'ignored' | 'locked' | 'complete', _locks: readonly boolean[]) {
    if (res === 'locked') {
      this.lockFlash[slot] = 1.0;
      // Steady arcade pacing so a single jackpot earns ~1-2 letters instead of wiping the standing tower!
      this.lockCooldown = 3.8;
      this.lastTowerStamp = '';
    } else if (res === 'complete') {
      for (let i = 0; i < 5; i++) this.lockFlash[i] = 1.0;
      this.completeFlash = 0.9;
      this.lockCooldown = 8.5;
      this.lastTowerStamp = '';
    }
  }

  private buildPegs(r: SlotRect) {
    this.pegs.length = 0;
    const left = r.cx - r.winW * 0.5;
    const rows = 5;
    const cols = r.narrow ? 7 : 11;
    const rowFracs = [0.20, 0.365, 0.53, 0.695, 0.86];
    const marginX = r.narrow ? 0.10 : 0.08;
    const pitchX = (r.winW * (1 - marginX * 2)) / (cols - 1);
    this.pegR = Math.max(3.6, Math.min(5.2, Math.min(r.winW * 0.0068, r.winH * 0.0165)));
    this.coinR = Math.max(7.5, Math.min(11.6, Math.min(r.winW * 0.0148, r.winH * 0.036)));
    for (let row = 0; row < rows; row++) {
      const odd = row % 2 === 1;
      const count = odd ? cols - 1 : cols;
      const y = r.winTop + r.winH * rowFracs[row];
      if (row === rows - 1) {
        // Put the final row between the five pipe axes, not in their entrances.
        for (let i = 0; i <= 5; i++) {
          const fraction = Math.max(.035, Math.min(.965, i / 5));
          this.pegs.push({ x: left + r.winW * fraction, y, row, flash: 0 });
        }
        continue;
      }
      for (let i = 0; i < count; i++) {
        const x = left + r.winW * marginX + (i + (odd ? 0.5 : 0)) * pitchX;
        this.pegs.push({ x, y, row, flash: 0 });
      }
    }
    this.syncPegMeshes(0);
  }

  private syncPegMeshes(dt: number) {
    const n = Math.min(MAX_PEGS, this.pegs.length);
    for (let i = 0; i < n; i++) {
      const p = this.pegs[i];
      if (p.flash > 0) p.flash = Math.max(0, p.flash - dt * 3.4);
      const d = this.pegR * 2.55;
      this.tmpPos.set(p.x, -p.y, 0);
      this.tmpScale.set(d, d, 1);
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.pegMesh.setMatrixAt(i, this.tmpMat);

      const gd = this.pegR * (3.1 + p.flash * 2.8);
      this.tmpScale.set(gd, gd, 1);
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.pegGlowMesh.setMatrixAt(i, this.tmpMat);
      this.tmpColor.copy(PEG_COL_IDLE).lerp(p.row === 4 ? PEG_COL_GOLD : PEG_COL_HIT, p.flash);
      this.pegGlowMesh.setColorAt(i, this.tmpColor);
    }
    this.pegMesh.count = n;
    this.pegGlowMesh.count = n;
    this.pegMesh.instanceMatrix.needsUpdate = true;
    this.pegGlowMesh.instanceMatrix.needsUpdate = true;
    if (this.pegGlowMesh.instanceColor) this.pegGlowMesh.instanceColor.needsUpdate = true;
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
    const tenths = Math.floor(r.pace.progressMs / 100);
    const boostKey = Math.round(r.pace.boost * 10);
    const stakeStamp = `${liveWpm}:${stake.mult}:${tenths}:${boostKey}:${r.dirty}:${slots.busy}:${slots.lastMult}`;
    if (stakeStamp !== this.lastStakeStamp) {
      this.lastStakeStamp = stakeStamp;
      this.stakePanel.draw(rect.plaqueW, rect.plaqueH, this.res, (c, w, h) =>
        drawStakePlaque(c, w, h, liveWpm, stake.mult, r.pace.progressMs, r.pace.boost, r.dirty, slots.lastMult, slots.busy));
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

  // Drop a gleaming upright silver coin from the very TOP of the pegboard directly above
  // the word's horizontal X position so it bounces physically through all 5 peg rows!
  launchWordCoin(screenX: number, _screenY: number, tier: 'common' | 'silver' | 'gold') {
    const r = this.rect;
    if (!r || this.flying.length >= MAX_BOARD_COINS) return false;
    const left = r.cx - r.winW * 0.5;
    const right = left + r.winW;
    const pad = this.coinR + 8;
    const sx = Math.max(left + pad, Math.min(right - pad, screenX));
    const sy = r.winTop + this.coinR * 0.45;
    const vx = (Math.random() - 0.5) * 90;
    const vy = 45 + Math.random() * 40;
    this.flying.push({ x: sx, y: sy, vx, vy, age: 0, tier, value: 1, isJackpot: false, px: sx, py: sy });
    return true;
  }

  // Drop a real jackpot coin straight down from the top slot opening into the chrome pegboard!
  dropJackpotCoin(normX: number, value: number) {
    const r = this.rect;
    if (!r || this.jackpotOnBoard >= MAX_JACKPOT_BOARD_COINS || this.flying.length >= MAX_BOARD_COINS - 24) return false;
    const left = r.cx - r.winW * 0.5;
    const right = left + r.winW;
    const pad = this.coinR + 8;
    const sx = Math.max(left + pad, Math.min(right - pad, left + r.winW * (0.06 + Math.max(0, Math.min(1, normX)) * 0.88)));
    const sy = r.winTop + this.coinR * 0.45;
    const vx = (Math.random() - 0.5) * 115;
    const vy = 65 + Math.random() * 55;
    this.flying.push({ x: sx, y: sy, vx, vy, age: 0, tier: 'common', value, isJackpot: true, px: sx, py: sy });
    this.jackpotOnBoard++;
    return true;
  }

  updateFlying(
    dt: number,
    onLand: (wx: number, wz: number, tier: 'common' | 'silver' | 'gold', vxHint: number, isJackpot: boolean, value: number, slot: number) => boolean,
    onPegHit?: (row: number) => void,
  ) {
    const r = this.rect;
    if (!r) return;
    const left = r.cx - r.winW * 0.5;
    const right = left + r.winW;
    const coinR = this.coinR;
    const pegR = this.pegR;
    const sumR = coinR + pegR;
    const sumR2 = sumR * sumR;
    const notchBottom = r.winBottom - NOTCH_BOTTOM_INSET;
    const notchTop = notchBottom - notchDepth(coinR);
    const gravity = r.winH * 3.1;
    const fixedDt = 1 / 120;
    this.stepAccum = Math.min(fixedDt * 8, this.stepAccum + Math.min(0.05, dt));
    let hitPeg = -1;

    while (this.stepAccum >= fixedDt) {
      this.stepAccum -= fixedDt;
      const n = this.flying.length;
      for (let i = 0; i < n; i++) {
        const c = this.flying[i];
        if (c.outlet) continue;
        c.px = c.x; c.py = c.y;
        c.age += fixedDt;
        c.vy += gravity * fixedDt;
        c.vx *= 0.9985;
        c.x += c.vx * fixedDt;
        c.y += c.vy * fixedDt;

        // Bounce cleanly off left/right chrome cabinet rails.
        if (c.x < left + coinR) { c.x = left + coinR; c.vx = Math.abs(c.vx) * 0.54; }
        else if (c.x > right - coinR) { c.x = right - coinR; c.vx = -Math.abs(c.vx) * 0.54; }

        // Elastic circle-circle collision against every chrome peg on the wall!
        for (let j = 0; j < this.pegs.length; j++) {
          const p = this.pegs[j];
          const dx = c.x - p.x;
          const dy = c.y - p.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= sumR2 || d2 < 1e-6) continue;
          const d = Math.sqrt(d2);
          const nx = dx / d, ny = dy / d;
          c.x = p.x + nx * sumR;
          c.y = p.y + ny * sumR;
          const vn = c.vx * nx + c.vy * ny;
          if (vn < 0) {
            const e = 0.56;
            c.vx -= (1 + e) * vn * nx;
            c.vy -= (1 + e) * vn * ny;
            const tx = -ny, ty = nx;
            const vt = c.vx * tx + c.vy * ty;
            c.vx -= vt * 0.06 * tx;
            c.vy -= vt * 0.06 * ty;
            // Anti-stall nudge so a coin never balances straight atop a peg!
            if (Math.abs(nx) < 0.16 && Math.abs(c.vx) < 28 && ny < -0.5) {
              c.vx += (Math.random() < 0.5 ? -1 : 1) * (44 + Math.random() * 28);
            }
            if (Math.abs(vn) > 25) {
              p.flash = 1.0;
              hitPeg = p.row;
            }
          }
        }
      }

      // Sweep-and-prune X-sorted coin bumps (O(n log n) even with 240+ jackpot coins on the wall!).
      if (n > 1) {
        this.flying.sort((a, b) => a.x - b.x);
        const diam = coinR * 2, diam2 = diam * diam;
        for (let i = 0; i < n; i++) {
          const a = this.flying[i];
          for (let j = i + 1; j < n; j++) {
            const b = this.flying[j];
            const dx = b.x - a.x;
            if (dx >= diam) break;
            if (a.outlet || b.outlet) continue;
            const dy = b.y - a.y;
            const d2 = dx * dx + dy * dy;
            if (d2 >= diam2 || d2 < 1e-6) continue;
            const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
            const ov = (diam - d) * 0.5;
            a.x -= nx * ov; a.y -= ny * ov;
            b.x += nx * ov; b.y += ny * ov;
            const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
            const vn = rvx * nx + rvy * ny;
            if (vn < 0) {
              const imp = -0.80 * vn;
              a.vx -= imp * nx; a.vy -= imp * ny;
              b.vx += imp * nx; b.vy += imp * ny;
            }
          }
        }
      }
      for (const c of this.flying) {
        if (c.outlet || c.py >= notchBottom) continue;
        if (c.y < notchTop) {
          c.notch = -1;
          continue;
        }
        if (c.py < notchTop) {
          c.notch = towerNotchCrossing(c.px, c.py, c.x, c.y, notchTop, left, r.winW, coinR);
          c.notchHit = -1;
        }
        const slot = c.notch ?? -1;
        if (slot < 0) continue;
        // Only a disc that fit at the mouth starts between the rails. Resolve lateral
        // contact against the same walls drawn on the glass; never pull in a near miss.
        const { center, halfWidth } = towerNotch(slot, r.winW, coinR);
        const min = left + center - halfWidth + coinR;
        const max = left + center + halfWidth - coinR;
        if (c.x < min) { c.x = min; c.vx = Math.abs(c.vx) * .46; }
        else if (c.x > max) { c.x = max; c.vx = -Math.abs(c.vx) * .46; }
        if (c.y >= notchBottom && c.vy > 0) c.notchHit = slot === this.chaserIdx ? slot : -1;
      }
    }

    if (hitPeg >= 0) onPegHit?.(hitPeg);
    this.syncPegMeshes(dt);

    // Hand off exiting coins into real 3D PhysX on deck 1, then upload instanced transforms!
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i];
      if (!f.outlet && (f.y >= r.winBottom + coinR * 0.65 || f.age > 3.5)) {
        const u = Math.max(0, Math.min(1, (f.x - left) / r.winW));
        f.outlet = {
          x: (u - 0.5) * 15.6, z: 1.65 + (Math.random() - 0.5) * 0.55,
          vx: Math.max(-1.6, Math.min(1.6, f.vx * 0.004)),
          slot: f.notchHit ?? -1,
        };
        f.px = f.x;
        f.py = f.y = r.winBottom + coinR * 0.65;
      }
      if (f.outlet) {
        const { x, z, vx, slot } = f.outlet;
        if (!onLand(x, z, f.tier, vx, f.isJackpot, f.value, slot)) continue;
        if (f.isJackpot) this.jackpotOnBoard--;
        this.flying[i] = this.flying[this.flying.length - 1];
        this.flying.pop();
      }
    }

    const count = Math.min(MAX_BOARD_COINS, this.flying.length);
    const size = coinR * 2.05;
    for (let i = 0; i < count; i++) {
      const f = this.flying[i];
      // Strictly upright & face-on silver coin (no tilt or flip squash!).
      this.tmpPos.set(f.x, -f.y, 0);
      this.tmpScale.set(size, size, 1);
      this.tmpQuat.set(0, 0, 0, 1);
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.coinMesh.setMatrixAt(i, this.tmpMat);
      this.coinMesh.setColorAt(i, f.isJackpot ? (f.value >= 25 ? COIN_TINT_CROWN : COIN_TINT_JP) : COIN_TINT_WORD);

      const dx = f.x - f.px, dy = f.y - f.py;
      const len = Math.max(4, Math.min(26, Math.hypot(dx, dy) * 2.2));
      this.tmpPos.set(f.x - dx * 0.7, -(f.y - dy * 0.7), 0);
      this.tmpScale.set(size * 0.30, len, 1);
      this.tmpQuat.setFromAxisAngle(this.tmpZAxis, Math.atan2(-dy, dx) - Math.PI / 2);
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.coinTrailMesh.setMatrixAt(i, this.tmpMat);
      this.coinTrailMesh.setColorAt(
        i,
        f.isJackpot
          ? TRAIL_JP
          : f.tier === 'gold'
            ? TRAIL_WORD_GOLD
            : f.tier === 'silver'
              ? TRAIL_WORD_BLUE
              : TRAIL_WORD_BASE,
      );
    }
    this.coinMesh.count = count;
    this.coinTrailMesh.count = count;
    if (count > 0) {
      this.coinMesh.instanceMatrix.needsUpdate = true;
      this.coinTrailMesh.instanceMatrix.needsUpdate = true;
      if (this.coinMesh.instanceColor) this.coinMesh.instanceColor.needsUpdate = true;
      if (this.coinTrailMesh.instanceColor) this.coinTrailMesh.instanceColor.needsUpdate = true;
    }
  }

  get flyingCount() { return this.flying.length; }
  get jackpotFlyingCount() { return this.jackpotOnBoard; }
  get pegCount() { return this.pegs.length; }

  dispose() {
    this.flying.length = 0;
    this.jackpotOnBoard = 0;
    this.coinMesh.removeFromParent(); (this.coinMesh.material as THREE.Material).dispose();
    this.coinTrailMesh.removeFromParent(); (this.coinTrailMesh.material as THREE.Material).dispose();
    this.coinTex.dispose();
    this.pegMesh.removeFromParent(); (this.pegMesh.material as THREE.Material).dispose();
    this.pegGlowMesh.removeFromParent(); (this.pegGlowMesh.material as THREE.Material).dispose();
    this.pegTex.dispose(); this.pegRingTex.dispose();
    this.trailGeo.dispose();
    this.cabinetPanel.dispose();
    this.towerPanel.dispose();
    this.stakePanel.dispose();
    this.payPanel.dispose();
    this.reelMesh.geometry.dispose();
    this.reelMesh.material.dispose();
    this.tex.dispose();
  }
}

export function jackpotMarquee(c: Pen, w: number, h: number, r: KoiRun, slots: JackpotSlots) {
  c.fillStyle = slots.winFlash > 0.25 ? '#1c2621' : '#121418';
  c.strokeStyle = slots.winFlash > 0.25 ? '#84c4a4' : 'rgba(203,176,135,0.44)';
  c.lineWidth = 2;
  c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, h * 0.22); c.fill(); c.stroke();

  const liveWpm = r.pace.average || r.pace.wpm;
  const stake = jackpotStake(liveWpm);
  if (r.warning > 0) {
    letters(c, `−${r.lastCost || 0}`, w * 0.5, h * 0.52, h * 0.54, '#cf6d72', 900);
    return;
  }
  if (slots.busy && slots.result) {
    const win = slots.result !== 'NO MATCH';
    const rem = r.jackpot ? r.jackpot.showerQueue : 0;
    const text = win && rem > 0 ? `${slots.result} · ${rem.toLocaleString('en-US')}↓` : slots.result;
    letters(c, text, w * 0.5, h * 0.52, h * (win ? 0.46 : 0.4), win ? '#8cd1b0' : '#969da8', 900);
    return;
  }
  if (slots.busy) {
    letters(c, `×${slots.lastMult}`, w * 0.5, h * 0.52, h * 0.54, '#9ec0d9', 900);
    return;
  }
  if (r.receipt) {
    letters(c, r.receipt.text, w * 0.5, h * 0.52, Math.min(h * 0.36, w * 0.045), '#e3b96e', 800);
    return;
  }
  const secs = (r.pace.progressMs / 1000).toFixed(1);
  const boost = r.pace.boost;
  const pouring = r.jackpot?.showerQueue ?? 0;
  const label = boost > 1.15 ? `⚡ ${boost.toFixed(1)}× · ${secs}s` : `${secs}s / 15s`;
  letters(c, label, w * 0.28, h * 0.52, h * 0.39, boost > 1.15 ? '#8ad1ae' : '#f0ece4', 800);
  letters(c, `×${stake.mult}`, w * 0.56, h * 0.52, h * 0.5, '#e3b96e', 900);
  letters(c, pouring > 0 ? `${pouring.toLocaleString('en-US')}↓` : `${r.pending}`, w * 0.80, h * 0.52, h * 0.4, pouring > 0 ? '#8ad1ae' : '#9ec0d9', 800);
}
