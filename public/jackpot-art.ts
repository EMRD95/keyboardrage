import { letters, type Pen } from './koi-art.js';
import type { KoiRun } from './koi-engine.js';

// Authentic KeyboardRage visual identity — obsidian carbon, brushed titanium,
// electric cyan (#7df9ff), ultraviolet (#b684ff), mint (#4dffb5), hot crimson (#ff4d6d),
// and sleek minted sterling silver coins for maximum contrast on the dark playfield.

export const KR_CYAN = '#7df9ff';
export const KR_VIOLET = '#b684ff';
export const KR_MINT = '#4dffb5';
export const KR_DANGER = '#ff4d6d';
export const KR_GOLD = '#ffd478';

function roundedKey(c: Pen, x: number, y: number, w: number, h: number, r: number, top: string, bot: string, rim: string) {
  // Subtle outer ambient glow + beveled mechanical keycap silhouette.
  c.save();
  c.fillStyle = rim;
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
  const face = c.createLinearGradient(x, y + 4, x, y + h - 8);
  face.addColorStop(0, top);
  face.addColorStop(1, bot);
  c.fillStyle = face;
  c.beginPath(); c.roundRect(x + 5, y + 4, w - 10, h - 13, Math.max(4, r - 4)); c.fill();
  // Crisp inner keycap highlight edge.
  c.strokeStyle = 'rgba(255,255,255,0.28)';
  c.lineWidth = 2;
  c.beginPath(); c.roundRect(x + 6, y + 5, w - 12, h - 15, Math.max(4, r - 5)); c.stroke();
  c.restore();
}

// Bespoke 768x128 6-symbol sprite sheet matching IDs:
// 0=Neon 7, 1=Mint Keycap Crown, 2=Rage KR Key, 3=Titanium BAR, 4=Volt Bolt, 5=Cyber Diamond
export function krSlotSheet(): HTMLCanvasElement {
  const sheet = document.createElement('canvas');
  sheet.width = 768; sheet.height = 128;
  const g = sheet.getContext('2d')!;

  const drawAt = (idx: number, fn: (c: Pen) => void) => {
    g.save();
    g.translate(idx * 128, 0);
    fn(g);
    g.restore();
  };

  // 0: Legendary Neon 7 (rarest x120) — glowing crimson-gold 7 inside beveled dark keycap.
  drawAt(0, c => {
    const glow = c.createRadialGradient(64, 64, 12, 64, 64, 58);
    glow.addColorStop(0, 'rgba(255, 77, 109, 0.45)');
    glow.addColorStop(0.6, 'rgba(255, 212, 120, 0.14)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = glow; c.fillRect(0, 0, 128, 128);
    roundedKey(c, 16, 16, 96, 96, 18, '#1a1220', '#090912', '#ffcf6b');
    const ng = c.createLinearGradient(36, 26, 86, 98);
    ng.addColorStop(0, '#fff2c2');
    ng.addColorStop(0.35, '#ff7357');
    ng.addColorStop(1, '#ff2e63');
    c.font = '900 72px Inter, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 4; c.strokeStyle = '#ffd97a';
    c.strokeText('7', 64, 65);
    c.fillStyle = ng;
    c.fillText('7', 64, 65);
  });

  // 1: Mint Crown Keycap (x30) — iconic #4dffb5 glowing keycap.
  drawAt(1, c => {
    const glow = c.createRadialGradient(64, 64, 10, 64, 64, 56);
    glow.addColorStop(0, 'rgba(77, 255, 181, 0.38)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = glow; c.fillRect(0, 0, 128, 128);
    roundedKey(c, 16, 18, 96, 92, 18, '#103429', '#061a16', '#4dffb5');
    c.fillStyle = '#6bffc8';
    c.strokeStyle = '#e6fff5'; c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(36, 78); c.lineTo(32, 46); c.lineTo(50, 60);
    c.lineTo(64, 38); c.lineTo(78, 60); c.lineTo(96, 46);
    c.lineTo(92, 78); c.closePath();
    c.fill(); c.stroke();
    c.fillStyle = '#4dffb5';
    c.fillRect(36, 82, 56, 7);
  });

  // 2: Rage Key [KR] (x6, common) — crisp hot coral-crimson #ff4d6d keycap.
  drawAt(2, c => {
    const glow = c.createRadialGradient(64, 64, 10, 64, 64, 54);
    glow.addColorStop(0, 'rgba(255, 77, 109, 0.36)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = glow; c.fillRect(0, 0, 128, 128);
    roundedKey(c, 18, 20, 92, 88, 16, '#ff5c7a', '#a8183a', '#3f0818');
    c.font = '900 40px Inter, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#fff5f7';
    c.fillText('KR', 64, 63);
  });

  // 3: Brushed Titanium BAR Spacebar (x14).
  drawAt(3, c => {
    const glow = c.createRadialGradient(64, 64, 10, 64, 64, 54);
    glow.addColorStop(0, 'rgba(205, 224, 245, 0.25)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = glow; c.fillRect(0, 0, 128, 128);
    roundedKey(c, 8, 34, 112, 60, 13, '#334057', '#131926', '#cbd8ea');
    c.font = '900 32px Inter, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#f8f8f2';
    c.fillText('BAR', 64, 62);
    c.fillStyle = KR_CYAN;
    c.fillRect(42, 78, 44, 3);
  });

  // 4: Ultraviolet Volt Bolt (x10) — sharp #b684ff electric lightning emblem.
  drawAt(4, c => {
    const glow = c.createRadialGradient(64, 64, 10, 64, 64, 56);
    glow.addColorStop(0, 'rgba(182, 132, 255, 0.42)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = glow; c.fillRect(0, 0, 128, 128);
    roundedKey(c, 22, 18, 84, 92, 18, '#23163b', '#0d0919', '#b684ff');
    const bg = c.createLinearGradient(52, 26, 76, 100);
    bg.addColorStop(0, '#f4ebff');
    bg.addColorStop(0.45, '#c79bff');
    bg.addColorStop(1, '#7c4dff');
    c.fillStyle = bg;
    c.beginPath();
    c.moveTo(72, 26); c.lineTo(42, 68); c.lineTo(62, 68);
    c.lineTo(54, 100); c.lineTo(88, 56); c.lineTo(68, 56);
    c.closePath();
    c.fill();
  });

  // 5: Cyber Diamond (x20) — electric cyan #7df9ff faceted gem.
  drawAt(5, c => {
    const glow = c.createRadialGradient(64, 64, 8, 64, 64, 56);
    glow.addColorStop(0, 'rgba(125, 249, 255, 0.42)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = glow; c.fillRect(0, 0, 128, 128);
    c.strokeStyle = '#e8ffff'; c.lineWidth = 2.5;
    c.fillStyle = '#0ea5c6';
    c.beginPath(); c.moveTo(38, 30); c.lineTo(90, 30); c.lineTo(108, 54); c.lineTo(64, 104); c.lineTo(20, 54); c.closePath();
    c.fill(); c.stroke();
    c.fillStyle = '#b3fcff';
    c.beginPath(); c.moveTo(38, 30); c.lineTo(90, 30); c.lineTo(76, 54); c.lineTo(52, 54); c.closePath(); c.fill();
    c.fillStyle = '#7df9ff';
    c.beginPath(); c.moveTo(52, 54); c.lineTo(76, 54); c.lineTo(64, 104); c.closePath(); c.fill();
    c.fillStyle = '#38d2ef';
    c.beginPath(); c.moveTo(20, 54); c.lineTo(52, 54); c.lineTo(64, 104); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(76, 54); c.lineTo(108, 54); c.lineTo(64, 104); c.closePath(); c.fill();
  });

  return sheet;
}

// Render a crisp square coin face for KeyboardRage sterling-silver tokens (all silver palette!).
export function drawKrCoinFace(g: Pen, cx: number, cy: number, radius: number, kind: 'brass' | 'jade' | 'ruby' | 'koi') {
  g.save();
  g.translate(cx, cy);

  // Outer minted sterling silver rim ring (all 4 denominations share pure silver rims!).
  const rimGrad = g.createLinearGradient(-radius, -radius, radius, radius);
  if (kind === 'koi') {
    rimGrad.addColorStop(0, '#f8fbff'); rimGrad.addColorStop(0.5, '#a2b0c2'); rimGrad.addColorStop(1, '#e7eff8');
  } else {
    rimGrad.addColorStop(0, '#f4f8fd'); rimGrad.addColorStop(0.5, '#9aa8b8'); rimGrad.addColorStop(1, '#dce5ef');
  }
  g.fillStyle = rimGrad;
  g.beginPath(); g.arc(0, 0, radius, 0, Math.PI * 2); g.fill();

  // Inner pressed bead ring & fine brushed rim recess.
  g.strokeStyle = 'rgba(18, 24, 34, 0.36)';
  g.lineWidth = radius * 0.04;
  g.beginPath(); g.arc(0, 0, radius * 0.86, 0, Math.PI * 2); g.stroke();

  const innerR = radius * 0.78;
  const field = g.createRadialGradient(-innerR * 0.25, -innerR * 0.25, innerR * 0.08, 0, 0, innerR);
  if (kind === 'brass') {
    // Classic bright brushed sterling silver (1x).
    field.addColorStop(0, '#eef4fa'); field.addColorStop(0.65, '#c2cdd9'); field.addColorStop(1, '#8d99a8');
  } else if (kind === 'jade') {
    // Frosted mirror platinum (3x).
    field.addColorStop(0, '#f9fcff'); field.addColorStop(0.6, '#d0dae6'); field.addColorStop(1, '#98a6b6');
  } else if (kind === 'ruby') {
    // Brushed pewter / satin titanium silver (5x).
    field.addColorStop(0, '#dfe6ef'); field.addColorStop(0.6, '#a5b2c2'); field.addColorStop(1, '#707d8e');
  } else {
    // Dark rhodium smoked silver crown token (25x).
    field.addColorStop(0, '#8d99a8'); field.addColorStop(0.65, '#4d5866'); field.addColorStop(1, '#2b333e');
  }
  g.fillStyle = field;
  g.beginPath(); g.arc(0, 0, innerR, 0, Math.PI * 2); g.fill();

  // Subtle fine brushed metal patina lines inside the field (breaks sterile flat look!).
  let s = kind === 'brass' ? 41 : kind === 'jade' ? 97 : kind === 'ruby' ? 163 : 229;
  const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  g.save();
  g.beginPath(); g.arc(0, 0, innerR * 0.98, 0, Math.PI * 2); g.clip();
  g.lineWidth = Math.max(1, radius * 0.008);
  for (let i = 0; i < 42; i++) {
    const yy = (rand() * 2 - 1) * innerR;
    const ang = -0.35 + (rand() - 0.5) * 0.14;
    g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.08)' : 'rgba(18,24,34,0.075)';
    g.beginPath();
    g.moveTo(-innerR, yy - Math.sin(ang) * innerR);
    g.lineTo(innerR, yy + Math.sin(ang) * innerR);
    g.stroke();
  }
  g.restore();

  // Tiny perimeter milled collar ticks.
  const ticks = 32;
  g.strokeStyle = kind === 'koi' ? 'rgba(24,32,44,0.48)' : 'rgba(24,32,44,0.36)';
  g.lineWidth = radius * 0.022;
  for (let i = 0; i < ticks; i++) {
    const a = (i / ticks) * Math.PI * 2;
    g.beginPath();
    g.moveTo(Math.cos(a) * radius * 0.88, Math.sin(a) * radius * 0.88);
    g.lineTo(Math.cos(a) * radius * 0.96, Math.sin(a) * radius * 0.96);
    g.stroke();
  }

  // Center stamped KeyboardRage mechanical keycap outline + crisp icon (all silver/chrome!).
  const ks = innerR * 1.18;
  g.lineWidth = radius * 0.05;
  if (kind === 'brass') {
    g.strokeStyle = '#536172';
    g.beginPath(); g.roundRect(-ks * 0.5, -ks * 0.46, ks, ks * 0.92, ks * 0.18); g.stroke();
    g.fillStyle = '#3d4856';
    g.font = `900 ${Math.round(innerR * 0.62)}px Inter, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('KR', 0, radius * 0.02);
  } else if (kind === 'jade') {
    g.fillStyle = '#485566';
    g.beginPath(); g.roundRect(-ks * 0.48, -ks * 0.44, ks * 0.96, ks * 0.88, ks * 0.18); g.fill();
    g.fillStyle = '#eef4fc';
    g.font = `900 ${Math.round(innerR * 0.56)}px Inter, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('3', 0, radius * 0.02);
  } else if (kind === 'ruby') {
    g.fillStyle = '#f2f7fc';
    g.beginPath();
    const s0 = innerR * 0.72;
    g.moveTo(s0 * 0.16, -s0 * 0.78); g.lineTo(-s0 * 0.42, s0 * 0.08); g.lineTo(-s0 * 0.02, s0 * 0.08);
    g.lineTo(-s0 * 0.18, s0 * 0.78); g.lineTo(s0 * 0.44, -s0 * 0.12); g.lineTo(s0 * 0.04, -s0 * 0.12);
    g.closePath(); g.fill();
  } else {
    g.strokeStyle = '#e8f1fa';
    g.lineWidth = radius * 0.065;
    g.beginPath(); g.roundRect(-ks * 0.5, -ks * 0.46, ks, ks * 0.92, ks * 0.18); g.stroke();
    g.fillStyle = '#f4f8fd';
    g.font = `900 ${Math.round(innerR * 0.62)}px Inter, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('KR', 0, radius * 0.03);
  }

  g.restore();
}

// Matching grayscale heightmap for true Sobel-baked stamped 3D coin relief + cavity AO + micro-roughness.
export function drawKrCoinHeight(g: Pen, cx: number, cy: number, radius: number, kind: 'brass' | 'jade' | 'ruby' | 'koi') {
  g.save();
  g.translate(cx, cy);

  // Mid-height base.
  g.fillStyle = '#686868';
  g.beginPath(); g.arc(0, 0, radius * 1.05, 0, Math.PI * 2); g.fill();

  // Raised outer minted collar lip.
  g.fillStyle = '#dadada';
  g.beginPath(); g.arc(0, 0, radius, 0, Math.PI * 2); g.fill();

  // Recessed coin field.
  const innerR = radius * 0.78;
  g.fillStyle = '#646464';
  g.beginPath(); g.arc(0, 0, innerR, 0, Math.PI * 2); g.fill();

  // Crisp inner groove separating rim & field.
  g.strokeStyle = '#383838';
  g.lineWidth = radius * 0.045;
  g.beginPath(); g.arc(0, 0, radius * 0.80, 0, Math.PI * 2); g.stroke();

  // Raised perimeter collar ticks (32 minted knurls).
  g.strokeStyle = '#f8f8f8';
  g.lineWidth = radius * 0.028;
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    g.beginPath();
    g.moveTo(Math.cos(a) * radius * 0.87, Math.sin(a) * radius * 0.87);
    g.lineTo(Math.cos(a) * radius * 0.96, Math.sin(a) * radius * 0.96);
    g.stroke();
  }

  // Fine radial/linear brushed micro-grain + subtle wear scratches (very low amplitude = zero flicker!).
  let s = kind === 'brass' ? 77 : kind === 'jade' ? 131 : kind === 'ruby' ? 197 : 251;
  const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  g.save();
  g.beginPath(); g.arc(0, 0, innerR * 0.96, 0, Math.PI * 2); g.clip();
  g.lineWidth = Math.max(1, radius * 0.008);
  for (let i = 0; i < 38; i++) {
    const yy = (rand() * 2 - 1) * innerR;
    g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
    g.beginPath(); g.moveTo(-innerR, yy); g.lineTo(innerR, yy + (rand() - 0.5) * 10); g.stroke();
  }
  g.restore();

  // Raised stamped emblem matching the albedo artwork pixel-for-pixel!
  const ks = innerR * 1.18;
  if (kind === 'brass' || kind === 'koi') {
    g.strokeStyle = '#ececec';
    g.lineWidth = radius * 0.056;
    g.beginPath(); g.roundRect(-ks * 0.5, -ks * 0.46, ks, ks * 0.92, ks * 0.18); g.stroke();
    g.fillStyle = '#fafafa';
    g.font = `900 ${Math.round(innerR * 0.62)}px Inter, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('KR', 0, radius * (kind === 'koi' ? 0.03 : 0.02));
  } else if (kind === 'jade') {
    // Slightly raised keycap inlay inside enamel.
    g.fillStyle = '#929292';
    g.beginPath(); g.roundRect(-ks * 0.48, -ks * 0.44, ks * 0.96, ks * 0.88, ks * 0.18); g.fill();
    g.fillStyle = '#e0e0e0';
    g.font = `900 ${Math.round(innerR * 0.56)}px Inter, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('3', 0, radius * 0.02);
  } else {
    g.fillStyle = '#f2f2f2';
    g.beginPath();
    const s0 = innerR * 0.72;
    g.moveTo(s0 * 0.16, -s0 * 0.78); g.lineTo(-s0 * 0.42, s0 * 0.08); g.lineTo(-s0 * 0.02, s0 * 0.08);
    g.lineTo(-s0 * 0.18, s0 * 0.78); g.lineTo(s0 * 0.44, -s0 * 0.12); g.lineTo(s0 * 0.04, -s0 * 0.12);
    g.closePath(); g.fill();
  }

  g.restore();
}

export function krFlyingCoinCanvas(_tier: 'common' | 'silver' | 'gold'): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = 96; c.height = 96;
  const g = c.getContext('2d')!;
  drawKrCoinFace(g, 48, 48, 45, 'brass');
  return c;
}

// Sleek KeyboardRage obsidian void background with cyan/violet ambient nebula & horizon grid.
export function krBackdropCanvas(tall: boolean): HTMLCanvasElement {
  const w = tall ? 720 : 1280;
  const h = tall ? 1280 : 720;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!;

  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#020308');
  bg.addColorStop(0.42, '#060912');
  bg.addColorStop(1, '#020205');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);

  // Signature KeyboardRage cyan & ultraviolet atmospheric glows flanking the cabinet.
  const cyanGlow = g.createRadialGradient(w * 0.14, h * 0.36, 10, w * 0.14, h * 0.36, w * 0.44);
  cyanGlow.addColorStop(0, 'rgba(125, 249, 255, 0.20)');
  cyanGlow.addColorStop(0.55, 'rgba(125, 249, 255, 0.05)');
  cyanGlow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = cyanGlow; g.fillRect(0, 0, w, h);

  const violetGlow = g.createRadialGradient(w * 0.86, h * 0.32, 10, w * 0.86, h * 0.32, w * 0.46);
  violetGlow.addColorStop(0, 'rgba(182, 132, 255, 0.20)');
  violetGlow.addColorStop(0.55, 'rgba(182, 132, 255, 0.05)');
  violetGlow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = violetGlow; g.fillRect(0, 0, w, h);

  const lowGlow = g.createRadialGradient(w * 0.5, h * 0.88, 20, w * 0.5, h * 0.88, w * 0.55);
  lowGlow.addColorStop(0, 'rgba(77, 255, 181, 0.10)');
  lowGlow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = lowGlow; g.fillRect(0, 0, w, h);

  // Subtle geometric perspective horizon grid behind the machine (pure KeyboardRage synth-arcade!).
  const hz = h * 0.46;
  g.save();
  g.strokeStyle = 'rgba(125, 249, 255, 0.075)';
  g.lineWidth = 1;
  for (let i = -14; i <= 14; i++) {
    g.beginPath();
    g.moveTo(w * 0.5 + i * (w * 0.032), hz);
    g.lineTo(w * 0.5 + i * (w * 0.16), h);
    g.stroke();
  }
  for (let j = 0; j < 14; j++) {
    const t = (j / 14) ** 2.1;
    const y = hz + t * (h - hz);
    g.strokeStyle = `rgba(${j % 2 ? '182,132,255' : '125,249,255'}, ${(0.03 + 0.06 * t).toFixed(3)})`;
    g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
  }
  // Subtle crisp top diagnostic hairline dot grid.
  g.fillStyle = 'rgba(255,255,255,0.065)';
  const step = tall ? 44 : 52;
  for (let y = 26; y < hz; y += step) {
    for (let x = 26; x < w; x += step) {
      g.fillRect(x, y, 2, 2);
    }
  }
  // Soft glowing ambient particles.
  let s = tall ? 719 : 313;
  const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 65; i++) {
    const px = rand() * w, py = rand() * h * 0.92;
    const r = 1 + rand() * 2.2;
    g.fillStyle = i % 3 === 0 ? 'rgba(125,249,255,0.28)' : i % 3 === 1 ? 'rgba(182,132,255,0.24)' : 'rgba(255,255,255,0.16)';
    g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.fill();
  }
  g.restore();

  return c;
}

// Sleek KeyboardRage bottom console plate (glassmorphic obsidian + cyan/violet hairline border).
export function krConsolePlate(c: Pen, w: number, h: number, r: KoiRun) {
  const m = w / 2;
  const chamf = h * 0.28;
  const shape = (pad: number) => {
    const u = m - pad, a = pad, b = h - pad;
    c.beginPath();
    c.moveTo(m - u + chamf, a);
    c.lineTo(m + u - chamf, a);
    c.lineTo(m + u, h * 0.5);
    c.lineTo(m + u - chamf, b);
    c.lineTo(m - u + chamf, b);
    c.lineTo(m - u, h * 0.5);
    c.closePath();
  };
  const border = c.createLinearGradient(0, 0, w, 0);
  border.addColorStop(0, 'rgba(125,249,255,0.55)');
  border.addColorStop(0.5, 'rgba(255,255,255,0.32)');
  border.addColorStop(1, 'rgba(182,132,255,0.55)');
  c.fillStyle = border; shape(1); c.fill();
  const fill = c.createLinearGradient(0, 0, 0, h);
  fill.addColorStop(0, 'rgba(12, 16, 26, 0.94)');
  fill.addColorStop(1, 'rgba(5, 7, 13, 0.96)');
  c.fillStyle = fill; shape(3); c.fill();

  const font = Math.min(h, w * 0.166);
  for (const sgn of [-1, 1]) {
    const x = m + w * 0.165 * sgn;
    c.strokeStyle = 'rgba(255,255,255,0.14)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(x, h * 0.2); c.lineTo(x, h * 0.8); c.stroke();
  }
  const labels = ['WORDS', 'STREAK', 'BANK'];
  const vals = [r.words, r.streak, r.treasure];
  const cols = ['#f8f8f2', KR_CYAN, KR_GOLD];
  for (let i = 0; i < 3; i++) {
    const x = m + (i - 1) * 0.30 * w;
    letters(c, labels[i], x, h * 0.27, Math.max(8, font * 0.16), '#93a0b8', 700, 1);
    letters(c, vals[i].toLocaleString('en-US'), x, h * 0.65, (vals[i] > 9999 ? 0.31 : 0.44) * font, cols[i], 800);
  }
}

// Sleek KeyboardRage focus word bar (clean dark glass pill + cyan chevron + tiny gold KR coin).
export function krGuide(c: Pen, w: number, h: number, r: KoiRun) {
  const accent = r.dirty ? KR_DANGER : KR_CYAN;
  c.save();
  c.translate(h * 0.56, h * 0.5);
  c.fillStyle = accent;
  c.beginPath();
  c.moveTo(-0.14 * h, -0.15 * h);
  c.lineTo(0.08 * h, 0);
  c.lineTo(-0.14 * h, 0.15 * h);
  c.lineTo(-0.07 * h, 0);
  c.closePath();
  c.fill();
  c.restore();
  if (!r.dirty) {
    const u = w - 1.11 * h, d = h * 0.32;
    drawKrCoinFace(c, u, h * 0.5, d * 0.48, 'brass');
    const col = r.tier === 'gold' ? KR_GOLD : r.tier === 'silver' ? KR_CYAN : '#e8f0f9';
    letters(c, '×' + r.value(r.tier), u + h * 0.44, h * 0.5, h * 0.30, col, 800);
  } else {
    letters(c, r.warning > 0 && r.lastCost ? '−' + r.lastCost : '↺', w - 0.81 * h, 0.5 * h, h * 0.40, accent, 800);
  }
}
