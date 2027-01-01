import type { KoiRun } from './koi-engine.js';
import type { PhysXPusherWorld } from './pusher-physx.js';

// Real arcade TWO-DECK coin pusher geometry in coin diameters (1 unit = 1 coin diameter).
// Centered symmetrically on X=0 so the 3D perspective camera frames both sides evenly.
export const JP_WIDTH = 18.6;
export const JP_HALF_W = JP_WIDTH / 2;
export const JP_LOWER_EDGE = 12.6;
export const JP_THICK = 0.064;       // ~8.9% of 0.72 diam -> realistic thin metal arcade coin!
export const JP_RADIUS = 0.36;       // 0.72 diam -> ~25 crisp small arcade coins across!
export const JP_DIAM = JP_RADIUS * 2;
export const JP_CAPACITY = 1220;

// Upper sliding reciprocating shelf ("two-deck" pusher).
export const JP_UPPER_Y = 1.28;      // ~20 coin thicknesses above lower deck = tall waterfall drop!
export const JP_SHELF_LEN = 7.4;
export const JP_UPPER_MIN_Z = 3.70;
export const JP_UPPER_MAX_Z = 6.65;
export const JP_UPPER_HZ = 0.44;
// Smooth overdrive stroke during jackpot pours so ~100 real PhysX coins/s cascade NON-STOP
// straight down from the top chute, across both decks, and off the front lip with zero pauses!
const JP_DRIVE_MIN_Z = 2.95;
const JP_DRIVE_MAX_Z = 7.05;
const JP_DRIVE_HZ = 0.95;
// Beveled 12-gon PhysX hulls + 8 TGS iterations + low polished-metal friction keep resting towers
// dead-still (0/168 movement) while letting 1,500+ poured coins flow non-stop at ~100 coins/s!
export const JP_MEDAL = { facets: 18, collisionFacets: 12, collisionBevel: true, bevel: 0.007, grip: 0.26, slide: 0.19, bed: 0.03, iterations: 8, sleep: 0.004 };

// Lower deck front funnel geometry: sleek wide central jade hopper flanked by narrow angled
// outer red corner drains (and recessed side house troughs along the outer rails past z=7.4).
// Evolutive: clean 15s streak narrows the outer red corners slightly via real kinematic brass gates!
export const JP_FUNNEL_Z_START = 10.6;
export const JP_SIDE_OPEN_Z = 7.4;
export const JP_HOPPER_HALF_BASE = 5.45;  // ~58.6% center opening at 0s streak
export const JP_HOPPER_HALF_MAX = 6.45;   // ~69.4% center opening at 15s streak!

// Subtle sloped stainless retaining lip ("butée") along the front edge of the lower deck:
// rises smoothly from flush (y ≈ 0 at z = 12.06) to y ≈ 0.124 (~2 coin thicknesses) at z = 12.60
// so coins accumulate and overhang right at the edge while still flowing non-stop over it!
export const JP_BUMPER = { y: 0.018, z: JP_LOWER_EDGE - 0.26, hy: 0.04, hz: 0.28, tilt: 0.24 };

const DT = 1 / 60;
const COIN_MASS = 0.014;
export const JP_MEGA_TOWER_ID = 5;
const MEGA_CENTER_Z = 10.25;
// Pure classic TALL HOLLOW coin pusher tower: 8-sided x 32 rows (256 NORMAL-SIZE coins,
// height ≈ 2.09u — 4x taller than the flanking towers!, hollow straight down the center!).
// Fixed to the floor via kinematic PhysX bodies so dynamic avalanches never knock it over
// (ready to animate rising smoothly out of the floor later via px_target when a bonus triggers).
const MEGA_SIDES = 8;
const MEGA_ROWS = 32;
const MEGA_RMULT = 1.08;
const MEGA_RING_R = (JP_RADIUS * MEGA_RMULT) / Math.sin(Math.PI / MEGA_SIDES);
const SIDES = 6, ROWS = 5, TOWER_SIZE = SIDES * ROWS;
const LANES = [-6.2, 6.2, -3.1, 3.1];

export type JackpotCoin = {
  id: number;
  x: number; y: number; z: number;
  qx: number; qy: number; qz: number; qw: number;
  value: number; // 1=brass, 3=jade, 5=ruby, 25=koi
  tower: number;
  exit: 0 | 1 | -1;
  age: number;
  fromDeck: 0 | 1; // track upper->lower lip drop spark trigger
  dropped: boolean;
  shower: boolean;
};

export type CoinEvent = {
  kind: 'win' | 'loss' | 'drop' | 'chute';
  x: number; y: number; z: number;
  value: number;
};

export type JackpotTableSnapshot = {
  v: 1;
  phase: number;
  drive: number;
  gateProgress: number;
  won: number;
  lost: number;
  built: number;
  seed: number;
  // Packed 12 values per coin: [x, y, z, qx, qy, qz, qw, value, tower, fromDeck, dropped, shower]
  disks: number[];
};

const SNAP_STRIDE = 12;
const round4 = (n: number) => Math.round(n * 10000) / 10000;

export class JackpotTable {
  readonly disks: JackpotCoin[] = [];
  readonly events: CoinEvent[] = [];
  upperFace = JP_UPPER_MAX_Z;
  hopperHalf = JP_HOPPER_HALF_BASE;
  gateProgress = 0;
  won = 0;
  lost = 0;
  built = 0;
  holding = false;
  showerActive = 0;
  private px: PhysXPusherWorld['imports'];
  private shelfId: number;
  private leftGateId: number;
  private rightGateId: number;
  private clock = 0;
  // Start fully extended at upperFace=6.65 (zero empty rear band, zero violent frame-1 push into lower bed!).
  private phase = 0;
  private drive = 0;
  private tiltCool = 0;
  private feedWait = 0.08;
  private showerIdx = 0;
  private showerAccum = 0;
  private lane = 0;
  private pose: Float32Array;
  private seed = 313;

  constructor(
    private world: PhysXPusherWorld,
    private payout: (x: number, value: number) => void,
    initial?: JackpotTableSnapshot,
  ) {
    const memory = new WebAssembly.Memory({ initial: 1 });
    world.setMemory(memory);
    this.pose = new Float32Array(memory.buffer, 0, 7);
    const p = this.px = world.imports;
    world.useMedals(JP_MEDAL);
    if (!p.px_init(-180)) throw new Error('Cannot start the two-deck coin table');

    // Lower fixed playfield (top surface at y = 0).
    p.px_box(0, -0.3, JP_LOWER_EDGE / 2, JP_HALF_W, 0.3, JP_LOWER_EDGE / 2, 0, 0);

    // Subtle sloped retaining lip ("butée") across the front edge of the lower deck.
    const bumperId = p.px_box(0, JP_BUMPER.y, JP_BUMPER.z, JP_HALF_W, JP_BUMPER.hy, JP_BUMPER.hz, 0, 1);
    const bsx = Math.sin(JP_BUMPER.tilt * 0.5), bcx = Math.cos(JP_BUMPER.tilt * 0.5);
    p.px_place(bumperId, 0, JP_BUMPER.y, JP_BUMPER.z, -bsx, 0, 0, bcx);
    p.px_target(bumperId, 0, JP_BUMPER.y, JP_BUMPER.z, -bsx, 0, 0, bcx);

    // Fixed rear headboard behind the sliding upper shelf (scrapes coins off over the upper lip!).
    p.px_box(0, JP_UPPER_Y + 3.0, -0.18, JP_HALF_W + 0.4, 3.0, 0.25, 0, 0);

    // Upper side guard walls (full length of upper deck so coins drop straight off the front lip).
    for (const s of [-1, 1]) {
      p.px_box(s * (JP_HALF_W + 0.2), JP_UPPER_Y + 1.8, JP_SIDE_OPEN_Z / 2, 0.2, JP_UPPER_Y + 1.8, JP_SIDE_OPEN_Z / 2, 0, 0);
    }

    // Moving upper sliding shelf (kinematic! bottom at y=0.02 sweeps lower deck, top EXACTLY at y=JP_UPPER_Y).
    const midZ = (JP_UPPER_MIN_Z + JP_UPPER_MAX_Z) * 0.5;
    const ampZ = (JP_UPPER_MAX_Z - JP_UPPER_MIN_Z) * 0.5;
    this.upperFace = midZ + ampZ * Math.cos(this.phase * Math.PI * 2);
    this.shelfId = p.px_box(
      0, JP_UPPER_Y / 2 + 0.01, this.upperFace - JP_SHELF_LEN / 2,
      JP_HALF_W - 0.05, JP_UPPER_Y / 2 - 0.01, JP_SHELF_LEN / 2,
      0, 1,
    );

    // Kinematic angled corner brass funnel gates on the lower deck front corners!
    // Placed slightly angled along the outer sides near z = JP_LOWER_EDGE - 0.8.
    this.leftGateId = p.px_box(-JP_HALF_W + 0.8, 0.32, JP_LOWER_EDGE - 0.9, 1.1, 0.32, 0.14, 0, 1);
    this.rightGateId = p.px_box(JP_HALF_W - 0.8, 0.32, JP_LOWER_EDGE - 0.9, 1.1, 0.32, 0.14, 0, 1);
    this.placeGates(0);

    // Restore exact saved coin poses + machine phase if valid; otherwise seed the calm fixed initial state!
    if (!initial || !this.restore(initial)) {
      this.phase = 0;
      this.drive = 0;
      this.gateProgress = 0;
      this.won = 0;
      this.lost = 0;
      this.built = 0;
      this.seed = 313;
      this.placeGates(0);
      this.seedUpperDeck();
      this.seedLowerDeck();
      this.preSettle(120);
    }
  }

  snapshot(): JackpotTableSnapshot {
    const out: number[] = new Array(this.disks.length * SNAP_STRIDE);
    for (let i = 0; i < this.disks.length; i++) {
      const c = this.disks[i];
      const o = i * SNAP_STRIDE;
      const qLen = Math.hypot(c.qx, c.qy, c.qz, c.qw) || 1;
      out[o] = round4(c.x);
      out[o + 1] = round4(c.y);
      out[o + 2] = round4(c.z);
      out[o + 3] = round4(c.qx / qLen);
      out[o + 4] = round4(c.qy / qLen);
      out[o + 5] = round4(c.qz / qLen);
      out[o + 6] = round4(c.qw / qLen);
      out[o + 7] = c.value;
      out[o + 8] = c.tower;
      out[o + 9] = c.fromDeck;
      out[o + 10] = c.dropped ? 1 : 0;
      out[o + 11] = c.shower ? 1 : 0;
    }
    return {
      v: 1,
      phase: round4(this.phase),
      drive: round4(this.drive),
      gateProgress: round4(this.gateProgress),
      won: this.won,
      lost: this.lost,
      built: this.built,
      seed: this.seed >>> 0,
      disks: out,
    };
  }

  private restore(snap: JackpotTableSnapshot) {
    if (!snap || snap.v !== 1 || !Array.isArray(snap.disks)) return false;
    const len = snap.disks.length;
    if (len < SNAP_STRIDE || len % SNAP_STRIDE !== 0) return false;
    const count = len / SNAP_STRIDE;
    if (count > JP_CAPACITY) return false;
    if (![snap.phase, snap.drive, snap.gateProgress, snap.won, snap.lost, snap.built, snap.seed].every(Number.isFinite)) return false;

    const p = this.px;
    const raw = snap.disks;
    const created: JackpotCoin[] = [];
    for (let i = 0; i < count; i++) {
      const o = i * SNAP_STRIDE;
      const x = raw[o], y = raw[o + 1], z = raw[o + 2];
      let qx = raw[o + 3], qy = raw[o + 4], qz = raw[o + 5], qw = raw[o + 6];
      const value = raw[o + 7], tower = raw[o + 8], fromDeck = raw[o + 9] ? 1 : 0;
      const dropped = !!raw[o + 10], shower = !!raw[o + 11];
      if (![x, y, z, qx, qy, qz, qw, value, tower].every(Number.isFinite)) {
        for (const d of created) p.px_remove(d.id);
        return false;
      }
      if (Math.abs(x) > JP_HALF_W + 0.25 || y < -0.5 || y > 14 || z < -0.35 || z > JP_LOWER_EDGE + 0.25) continue;
      // Rebuild the fixed centerpiece hollow tower cleanly upright below (heals any old fallen saves!).
      if (tower === JP_MEGA_TOWER_ID) continue;
      // Skip any loose coin from an old post-collapse save sitting directly inside the fixed ring wall.
      if (tower === 0 && y < MEGA_ROWS * JP_THICK + 0.02) {
        const dist = Math.hypot(x, z - MEGA_CENTER_Z);
        if (dist > MEGA_RING_R - JP_RADIUS * 0.92 && dist < MEGA_RING_R + JP_RADIUS * 0.92) continue;
      }
      const qLen = Math.hypot(qx, qy, qz, qw);
      if (qLen < 1e-4) { qx = qy = qz = 0; qw = 1; } else { qx /= qLen; qy /= qLen; qz /= qLen; qw /= qLen; }
      const id = p.px_coin(x, y, z, JP_RADIUS, JP_THICK, COIN_MASS, 0);
      if (!id) {
        for (const d of created) p.px_remove(d.id);
        return false;
      }
      p.px_config(id, 0, 0.10, 0.30, 1);
      p.px_place(id, x, y, z, qx, qy, qz, qw);
      p.px_velocity(id, 0, 0, 0, 0, 0, 0);
      const exit: 0 | 1 | -1 = z >= JP_LOWER_EDGE ? (Math.abs(x) <= JP_HOPPER_HALF_BASE ? 1 : -1) : 0;
      created.push({ id, x, y, z, qx, qy, qz, qw, value, tower, exit, age: 1, fromDeck: fromDeck as 0 | 1, dropped, shower });
    }
    if (!created.length) return false;
    this.disks.length = 0;
    this.disks.push(...created);
    this.phase = ((snap.phase % 1) + 1) % 1;
    this.drive = Math.max(0, Math.min(1, snap.drive));
    this.gateProgress = Math.max(0, Math.min(1, snap.gateProgress));
    this.won = Math.max(0, Math.floor(snap.won));
    this.lost = Math.max(0, Math.floor(snap.lost));
    this.built = Math.max(0, Math.floor(snap.built));
    this.seed = snap.seed >>> 0;
    this.holding = false;
    // Always re-seat the centerpiece hollow coin tower upright & fixed to the floor.
    this.towerAt(0, MEGA_CENTER_Z, JP_MEGA_TOWER_ID, MEGA_SIDES, MEGA_ROWS, MEGA_RMULT);
    const minZ = JP_UPPER_MIN_Z + (JP_DRIVE_MIN_Z - JP_UPPER_MIN_Z) * this.drive;
    const maxZ = JP_UPPER_MAX_Z + (JP_DRIVE_MAX_Z - JP_UPPER_MAX_Z) * this.drive;
    const midZ = (minZ + maxZ) * 0.5, ampZ = (maxZ - minZ) * 0.5;
    this.upperFace = midZ + ampZ * Math.cos(this.phase * Math.PI * 2);
    p.px_place(this.shelfId, 0, JP_UPPER_Y / 2 + 0.01, this.upperFace - JP_SHELF_LEN / 2, 0, 0, 0, 1);
    p.px_target(this.shelfId, 0, JP_UPPER_Y / 2 + 0.01, this.upperFace - JP_SHELF_LEN / 2, 0, 0, 0, 1);
    this.placeGates(this.gateProgress);
    // Keep resting deck coins asleep on reload; let any mid-air falling coins stay awake under gravity.
    for (const c of created) {
      const onLower = c.y < 0.58;
      const onUpper = c.y >= JP_UPPER_Y - 0.05 && c.y < JP_UPPER_Y + 0.58 && c.z <= this.upperFace;
      if (onLower || onUpper) p.px_sleep?.(c.id);
    }
    this.events.length = 0;
    return true;
  }

  private rand() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  private add(
    x: number, y: number, z: number,
    tower = 0, value = 1, fromDeck: 0 | 1 = 0, shower = false,
    yaw = this.rand() * Math.PI * 2, rx = 0, rz = 0,
  ): JackpotCoin {
    const isMega = tower === JP_MEGA_TOWER_ID;
    const id = this.px.px_coin(x, y, z, JP_RADIUS, JP_THICK, isMega ? 0 : COIN_MASS, isMega ? 1 : 0);
    if (!id) throw new Error('Coin creation failed');
    if (!isMega) this.px.px_config(id, 0, 0.10, 0.30, 1);
    const hy = yaw * 0.5, hx = rx * 0.5, hz = rz * 0.5;
    const cy = Math.cos(hy), sy = Math.sin(hy);
    const cx = Math.cos(hx), sx = Math.sin(hx);
    const cz = Math.cos(hz), sz = Math.sin(hz);
    // Intrinsic Y-X-Z quaternion so flat coins spin freely while tilted coins lean naturally.
    const qw = cy * cx * cz + sy * sx * sz;
    const qx = cy * sx * cz + sy * cx * sz;
    const qy = sy * cx * cz - cy * sx * sz;
    const qz = cy * cx * sz - sy * sx * cz;
    this.px.px_place(id, x, y, z, qx, qy, qz, qw);
    if (isMega) this.px.px_target(id, x, y, z, qx, qy, qz, qw);
    const c: JackpotCoin = { id, x, y, z, qx, qy, qz, qw, value, tower, exit: 0, age: 0, fromDeck, dropped: false, shower };
    this.disks.push(c);
    return c;
  }

  // Organic mound density field: coins bunch naturally in irregular heaps instead of a uniform carpet.
  private moundWeight(x: number, z: number, mounds: readonly [number, number, number, number][]) {
    let w = 0.36;
    for (let i = 0; i < mounds.length; i++) {
      const [mx, mz, rx, rz] = mounds[i];
      const dx = (x - mx) / rx, dz = (z - mz) / rz;
      w += Math.exp(-(dx * dx + dz * dz));
    }
    return w;
  }

  // Randomized dart-throwing layer placement (zero honeycomb grid!).
  private scatterLayer(opts: {
    baseY: number; level: number; target: number;
    zMin: number; zMax: number; fromDeck: 0 | 1;
    minSep: number; tiltMax: number; colorChance: number;
    mounds: readonly [number, number, number, number][];
    avoidTowers: boolean; maxAttempts?: number;
  }) {
    const placed: { x: number; z: number }[] = [];
    const sep2 = opts.minSep * opts.minSep;
    const towerR2 = (JP_DIAM * 1.18) ** 2;
    const xMax = JP_HALF_W - JP_RADIUS - 0.10;
    const tries = opts.maxAttempts ?? opts.target * 34;
    const yBase = opts.baseY + (opts.level + 0.5) * JP_THICK + opts.level * 0.008 + 0.003;

    for (let t = 0; t < tries && placed.length < opts.target; t++) {
      const x = (this.rand() * 2 - 1) * xMax;
      const z = opts.zMin + this.rand() * (opts.zMax - opts.zMin);
      const w = this.moundWeight(x, z, opts.mounds);
      if (this.rand() > Math.min(1, w * (opts.level === 0 ? 1.15 : 0.72))) continue;

      let blocked = false;
      for (let i = 0; i < placed.length; i++) {
        const dx = placed[i].x - x, dz = placed[i].z - z;
        if (dx * dx + dz * dz < sep2) { blocked = true; break; }
      }
      if (blocked) continue;
      if (opts.avoidTowers) {
        for (let k = 0; k < this.disks.length; k++) {
          const c = this.disks[k];
          if (!c.tower) continue;
          const r2 = c.tower === JP_MEGA_TOWER_ID ? (JP_DIAM * 1.12) ** 2 : towerR2;
          if ((c.x - x) ** 2 + (c.z - z) ** 2 < r2) { blocked = true; break; }
        }
        if (blocked) continue;
      }

      placed.push({ x, z });
      const val = opts.level >= 1 && this.rand() < opts.colorChance ? (this.rand() < 0.34 ? 5 : 3) : 1;
      const rx = opts.tiltMax > 0 ? (this.rand() - 0.5) * 2 * opts.tiltMax : 0;
      const rz = opts.tiltMax > 0 ? (this.rand() - 0.5) * 2 * opts.tiltMax : 0;
      const yLift = opts.tiltMax > 0 ? Math.min(0.08, (Math.abs(rx) + Math.abs(rz)) * JP_RADIUS * 0.55) : 0;
      const yJit = opts.level > 0 ? this.rand() * 0.032 : 0;
      this.add(x, yBase + yLift + yJit, z, 0, val, opts.fromDeck, false, this.rand() * Math.PI * 2, rx, rz);
    }
  }

  private seedUpperDeck() {
    // Organic, messy upper moving shelf packed wall-to-wall from headboard to front brass lip (zero grid!).
    const mounds: [number, number, number, number][] = [
      [-5.3, 2.55, 3.9, 2.1],
      [-0.6, 3.65, 4.3, 2.2],
      [4.0, 2.35, 3.8, 2.0],
      [5.5, 4.65, 3.4, 1.8],
    ];
    const zMax = this.upperFace - JP_RADIUS - 0.06;
    this.scatterLayer({ baseY: JP_UPPER_Y, level: 0, target: 145, zMin: 0.45, zMax, fromDeck: 1, minSep: JP_DIAM * 0.96, tiltMax: 0.0, colorChance: 0.06, mounds, avoidTowers: false });
    this.scatterLayer({ baseY: JP_UPPER_Y, level: 1, target: 90, zMin: 0.48, zMax: zMax - 0.04, fromDeck: 1, minSep: JP_DIAM * 0.94, tiltMax: 0.09, colorChance: 0.17, mounds, avoidTowers: false });
    this.scatterLayer({ baseY: JP_UPPER_Y, level: 2, target: 40, zMin: 0.56, zMax: zMax - 0.10, fromDeck: 1, minSep: JP_DIAM * 0.94, tiltMax: 0.16, colorChance: 0.21, mounds, avoidTowers: false });
  }

  private ring(x: number, z: number, id: number, sides: number, rows: number, row: number, baseY: number, rMult = 1.04) {
    // Exact zero-gap, zero-jitter interlocking coin tower ring (rock-solid & sleeps instantly!).
    const radius = (JP_RADIUS * rMult) / Math.sin(Math.PI / sides);
    const y = baseY + (row + 0.5) * JP_THICK;
    const mega = id === JP_MEGA_TOWER_ID;
    for (let i = 0; i < sides; i++) {
      const a = ((2 * i + (row % 2)) * Math.PI) / sides;
      const isTop = row === rows - 1;
      const isCrown = mega && row >= rows - 2;
      const value = mega
        ? (isTop ? 25 : isCrown ? (i % 2 === 0 ? 5 : 3) : row % 3 === 2 ? 5 : row % 3 === 1 ? 3 : 1)
        : (isTop ? (i % 3 === 0 ? (id % 2 === 0 ? 25 : 5) : (i % 2 === 0 ? 3 : 1)) : 1);
      this.add(x + Math.sin(a) * radius, y, z + Math.cos(a) * radius, id, value, 0, false, this.rand() * Math.PI * 2, 0, 0);
    }
  }

  private towerAt(x: number, z: number, id: number, sides: number, rows: number, rMult = 1.04) {
    for (let row = 0; row < rows; row++) this.ring(x, z, id, sides, rows, row, 0, rMult);
  }

  private seedLowerDeck() {
    // Classic arcade silhouette: 2 short 6-sided flank towers (8 rows) framing ONE HUGE,
    // TALL, HOLLOW 8-sided centerpiece coin tower (32 rows = 256 normal-size heavy coins!).
    this.towerAt(-6.25, 9.35, 1, 6, 8);
    this.towerAt(6.25, 9.35, 4, 6, 8);
    this.towerAt(0, MEGA_CENTER_Z, JP_MEGA_TOWER_ID, MEGA_SIDES, MEGA_ROWS, MEGA_RMULT);

    const mounds: [number, number, number, number][] = [
      [-6.0, 8.2, 3.9, 2.3],
      [-2.0, 8.9, 4.4, 2.4],
      [2.2, 9.7, 4.0, 2.2],
      [5.9, 8.6, 3.8, 2.1],
      [-0.2, 11.2, 4.8, 1.7],
    ];
    // Continuous messy coin carpet all the way up behind the front retaining lip (z ≈ 12.06).
    const zMin = JP_UPPER_MAX_Z + JP_RADIUS + 0.10;
    const zMax = JP_LOWER_EDGE - JP_RADIUS - 0.34;
    this.scatterLayer({ baseY: 0, level: 0, target: 175, zMin, zMax, fromDeck: 0, minSep: JP_DIAM * 0.96, tiltMax: 0.0, colorChance: 0.06, mounds, avoidTowers: true });
    this.scatterLayer({ baseY: 0, level: 1, target: 112, zMin: zMin + 0.06, zMax: zMax - 0.04, fromDeck: 0, minSep: JP_DIAM * 0.94, tiltMax: 0.09, colorChance: 0.16, mounds, avoidTowers: true });
    this.scatterLayer({ baseY: 0, level: 2, target: 38, zMin: zMin + 0.12, zMax: zMax - 0.10, fromDeck: 0, minSep: JP_DIAM * 0.94, tiltMax: 0.15, colorChance: 0.20, mounds, avoidTowers: true });

    // Big messy organic heaps piled naturally against the front sloped bumper ("butée")!
    this.seedEdgeMounds();
  }

  private bumperSurfaceY(z: number) {
    const s = (z - JP_BUMPER.z + JP_BUMPER.hy * Math.sin(JP_BUMPER.tilt)) / Math.cos(JP_BUMPER.tilt);
    return Math.max(0, JP_BUMPER.y + JP_BUMPER.hy * Math.cos(JP_BUMPER.tilt) + s * Math.sin(JP_BUMPER.tilt));
  }

  private seedEdgeMounds() {
    // Throw ~200 messy, randomly oriented coins into 3 wide organic mounds right behind the
    // front retaining lip, then let preSettle(120) mold them via real PhysX into stable heaps
    // so a fresh page load stays 100% calm (BANK = 80, zero coins falling before play)!
    const heaps: readonly [number, number, number, number][] = [
      [-4.1, 11.48, 2.35, 0.85],
      [0.15, 11.58, 2.85, 0.95],
      [4.25, 11.44, 2.30, 0.85],
    ];
    const layers = [
      { target: 42, zMin: 11.00, zMax: 12.02, level: 2, tilt: 0.15, special: 0.22 },
      { target: 44, zMin: 10.95, zMax: 12.00, level: 3, tilt: 0.20, special: 0.28 },
      { target: 40, zMin: 11.00, zMax: 11.96, level: 4, tilt: 0.24, special: 0.32 },
      { target: 32, zMin: 11.08, zMax: 11.90, level: 5, tilt: 0.26, special: 0.36 },
      { target: 24, zMin: 11.16, zMax: 11.84, level: 6, tilt: 0.28, special: 0.40 },
      { target: 16, zMin: 11.24, zMax: 11.78, level: 7, tilt: 0.28, special: 0.44 },
    ];
    const sep2 = (JP_DIAM * 0.88) ** 2;
    for (const l of layers) {
      const placed: { x: number; z: number }[] = [];
      for (let t = 0; t < l.target * 28 && placed.length < l.target; t++) {
        const x = (this.rand() * 2 - 1) * 7.15;
        const z = l.zMin + this.rand() * (l.zMax - l.zMin);
        // Sculpt 3 wide irregular mounds with gentle valleys between them (zero rigid stacks!).
        let w = 0.08;
        for (const [hx, hz, rx, rz] of heaps) {
          const dx = (x - hx) / rx, dz = (z - hz) / rz;
          w += Math.exp(-(dx * dx + dz * dz));
        }
        if (this.rand() > Math.min(1, w * 0.82)) continue;
        if (placed.some(q => (q.x - x) ** 2 + (q.z - z) ** 2 < sep2)) continue;
        // Keep the tall hollow centerpiece tower's base unobstructed!
        if ((x * x) + (z - MEGA_CENTER_Z) ** 2 < 1.85 ** 2) continue;
        placed.push({ x, z });

        const yBase = this.bumperSurfaceY(z) + (l.level + 0.5) * JP_THICK + l.level * 0.012 + this.rand() * 0.04;
        const yaw = this.rand() * Math.PI * 2;
        const pitch = z > 11.98 ? -JP_BUMPER.tilt * 0.75 : 0;
        const rx = pitch * Math.cos(yaw) + (this.rand() - 0.5) * 2 * l.tilt;
        const rz = pitch * Math.sin(yaw) + (this.rand() - 0.5) * 2 * l.tilt;
        const roll = this.rand();
        const val = roll < l.special * 0.20 ? 25 : roll < l.special * 0.56 ? 5 : roll < l.special ? 3 : 1;
        this.add(x, yBase, z, 0, val, 0, false, yaw, rx, rz);
      }
    }
  }

  // Run brief silent physics settle on boot, then put resting coins & towers cleanly to sleep
  // (eliminating the startup calibration bounce while keeping every impact 100% physically awake!).
  private preSettle(steps: number) {
    const p = this.px, a = this.pose;
    const midZ = (JP_UPPER_MIN_Z + JP_UPPER_MAX_Z) * 0.5;
    const ampZ = (JP_UPPER_MAX_Z - JP_UPPER_MIN_Z) * 0.5;
    const face = midZ + ampZ * Math.cos(this.phase * Math.PI * 2);
    for (let i = 0; i < steps; i++) {
      p.px_target(this.shelfId, 0, JP_UPPER_Y / 2 + 0.01, face - JP_SHELF_LEN / 2, 0, 0, 0, 1);
      p.px_step(DT);
    }
    p.px_pose(this.shelfId, 0);
    this.upperFace = a[2] + JP_SHELF_LEN / 2;
    for (let i = this.disks.length - 1; i >= 0; i--) {
      const c = this.disks[i];
      p.px_pose(c.id, 0);
      c.x = a[0]; c.y = a[1]; c.z = a[2]; c.qx = a[3]; c.qy = a[4]; c.qz = a[5]; c.qw = a[6];
      if (c.y <= -0.4 || c.z >= JP_LOWER_EDGE - 0.22 || Math.abs(c.x) > JP_HALF_W) {
        p.px_remove(c.id);
        this.disks[i] = this.disks[this.disks.length - 1];
        this.disks.pop();
      } else {
        p.px_velocity(c.id, 0, 0, 0, 0, 0, 0);
        p.px_sleep?.(c.id);
      }
    }
    this.events.length = 0;
  }

  private placeGates(progress: number) {
    // Angled side deflector wings narrow gently inward as the player builds a 15s clean streak!
    const angle = 0.52 + progress * 0.12;
    const zCenter = JP_LOWER_EDGE - 0.95;
    const xInset = JP_HALF_W - 0.85 - progress * 0.72;
    const sinL = Math.sin(angle * 0.5), cosL = Math.cos(angle * 0.5);
    this.px.px_target(this.leftGateId, -xInset, 0.32, zCenter, 0, -sinL, 0, cosL);
    this.px.px_target(this.rightGateId, xInset, 0.32, zCenter, 0, sinL, 0, cosL);
    this.hopperHalf = JP_HOPPER_HALF_BASE + (JP_HOPPER_HALF_MAX - JP_HOPPER_HALF_BASE) * progress;
  }

  private occupied3D(x: number, y: number, z: number, r2: number) {
    const disks = this.disks;
    for (let i = 0; i < disks.length; i++) {
      const c = disks[i];
      const dx = x - c.x, dy = y - c.y, dz = z - c.z;
      if (dx * dx + dy * dy + dz * dz < r2) return true;
    }
    return false;
  }

  private occupied2D(x: number, z: number, r2: number) {
    const disks = this.disks;
    for (let i = 0; i < disks.length; i++) {
      const c = disks[i];
      if (c.y > JP_UPPER_Y + 0.1) continue;
      const dx = x - c.x, dz = z - c.z;
      if (dx * dx + dz * dz < r2) return true;
    }
    return false;
  }

  private loadTowers(run: KoiRun) {
    if (!run.towers || this.phase < 0.45 || this.phase >= 0.45 + DT * JP_UPPER_HZ) return;
    const start = this.built % LANES.length;
    for (let i = 0; i < LANES.length && run.towers; i++) {
      if (this.disks.length + TOWER_SIZE > JP_CAPACITY - 16) break;
      const x = LANES[(start + i) % LANES.length];
      const z = 8.45;
      if (this.occupied2D(x, z, 1.55 ** 2)) continue;
      for (let row = 0; row < ROWS; row++) this.ring(x, z, 10 + this.built, SIDES, ROWS, row, 0.02);
      this.built++;
      run.towers--;
      this.events.push({ kind: 'drop', x, y: 1.5, z, value: 25 });
    }
  }

  // Map normalized word screen X cleanly onto the playable upper deck width.
  wordTarget(mx: number, narrow = false) {
    const span = narrow ? 72 : 34;
    const x = Math.max(-7.8, Math.min(7.8, (mx - 0.5) * span));
    const z = Math.max(1.5, Math.min(this.upperFace - 1.0, 2.55));
    return { x, y: JP_UPPER_Y + 0.85, z };
  }

  // Spawn a real PhysX silver word coin right at the exact deck spot where the flying overlay coin landed!
  spawnWordCoin(x: number, z: number, _tier: 'common' | 'silver' | 'gold') {
    if (this.disks.length >= JP_CAPACITY) return false;
    for (const dz of [0, -0.5, 0.5]) {
      const cz = Math.max(0.9, Math.min(this.upperFace - 0.65, z + dz));
      const y = JP_UPPER_Y + 0.9;
      if (this.occupied3D(x, y, cz, 0.48)) continue;
      const val = 1;
      const c = this.add(x, y, cz, 0, val, 1);
      c.qx = Math.sin(0.55); c.qw = Math.cos(0.55); c.qy = 0;
      this.px.px_place(c.id, x, y, cz, c.qx, 0, 0, c.qw);
      this.px.px_velocity(c.id, (this.rand() - 0.5) * 0.5, -5.2, 0.45, 13 + this.rand() * 8, 1.8, (this.rand() - 0.5) * 3);
      this.events.push({ kind: 'chute', x, y, z: cz, value: val });
      return true;
    }
    // Fallback slightly higher so typed word coins are never dropped silently on a packed deck.
    const y = JP_UPPER_Y + 2.2;
    const val = 1;
    const c = this.add(x, y, Math.max(0.95, Math.min(this.upperFace - 0.7, z)), 0, val, 1);
    this.px.px_velocity(c.id, (this.rand() - 0.5) * 0.6, -5.8, 0.45, 14, 1.5, (this.rand() - 0.5) * 3);
    this.events.push({ kind: 'chute', x, y, z, value: val });
    return true;
  }

  onWordMint?: (m: { x: number; y: number; tier: 'common' | 'silver' | 'gold' }, target: { x: number; y: number; z: number }) => void;

  // Word coins launch visually from exact word screen position (via onWordMint overlay)
  // and hand off seamlessly into real PhysX on impact! (Falls back to direct spawn in Node tests.)
  private mint(run: KoiRun, narrow = false) {
    const m = run.mints[0];
    if (!m || this.disks.length >= JP_CAPACITY) return;
    const target = this.wordTarget(m.x, narrow);
    if (this.onWordMint) {
      this.onWordMint(m, target);
      run.mints.shift();
      run.pending = Math.max(0, run.pending - 1);
      return;
    }
    this.spawnWordCoin(target.x, target.z, m.tier);
    run.mints.shift();
    run.pending = Math.max(0, run.pending - 1);
  }

  // Non-stop vertical gravity avalanche straight down out of the wide top slot payout chute!
  // Zero cannon projection and zero batch pauses: ~100 real PhysX coins/s continuously drop,
  // land on the upper moving deck, cascade over the upper lip, topple the towers, channel
  // between the angled funnel gates, and pour right off the front lip into the hopper!
  private spawnShower(run: KoiRun) {
    const j = run.jackpot;
    if (!j || !(j.showerQueue > 0)) {
      this.showerActive = 0;
      this.showerAccum = 0;
      return;
    }
    this.showerActive = j.showerQueue;
    this.showerAccum = Math.min(3, this.showerAccum + DT * 100);
    let toDrop = Math.min(j.showerQueue, Math.floor(this.showerAccum));
    this.showerAccum -= toDrop;
    while (toDrop > 0 && j.showerQueue > 0 && this.disks.length < JP_CAPACITY) {
      let placed = false;
      for (let tr = 0; tr < 6; tr++) {
        const k = this.showerIdx + tr * 13;
        // Quasirandom spread across the full wide chute mouth (zero single-column jamming!).
        const x = ((k * 3.713) % 13.0) - 6.5;
        const z = 0.55 + ((k * 0.6180339887) % 1) * 1.15;
        const y = JP_UPPER_Y + 2.02 + (k % 3) * 0.14;
        if (this.occupied3D(x, y, z, 0.36)) continue;

        const koi = run.marked > 0;
        const val = koi ? 25 : (this.rand() < 0.10 ? 5 : this.rand() < 0.28 ? 3 : 1);
        const c = this.add(x, y, z, 0, val, 1, true, this.rand() * Math.PI * 2, (this.rand() - 0.5) * 0.22, (this.rand() - 0.5) * 0.22);
        // Pure vertical gravity drop with just enough forward clear off the chute lip (no shooting!).
        this.px.px_velocity(
          c.id,
          (this.rand() - 0.5) * 0.28,
          -2.8,
          0.35 + this.rand() * 0.30,
          (this.rand() - 0.5) * 2.5,
          (this.rand() - 0.5) * 1.5,
          (this.rand() - 0.5) * 2.5,
        );
        if (koi) { run.marked--; run.pending = Math.max(0, run.pending - 1); }
        j.showerQueue--;
        if (j.payoutQueue > 0) {
          j.payoutQueue--;
          run.collect(1);
        }
        this.showerIdx++;
        this.showerActive = j.showerQueue;
        if (this.showerIdx % 4 === 0) this.events.push({ kind: 'chute', x, y, z, value: val });
        toDrop--;
        placed = true;
        break;
      }
      if (!placed) break;
    }
    if (j.showerQueue === 0 && j.payoutQueue > 0) {
      j.flushPayout(run);
    }
  }

  // Remaining pending reward drops (e.g. Koi or bonus drops after a spin).
  private feed(run: KoiRun) {
    if (run.pending <= run.mints.length || this.disks.length >= JP_CAPACITY - 8) return;
    if (run.jackpot && run.jackpot.showerQueue > 0) return;
    this.feedWait -= DT;
    if (this.feedWait > 0) return;
    for (let i = 0; i < 12; i++) {
      const n = this.lane++;
      const x = ((n * 7) % 13 - 6) * 0.85;
      const z = 1.15 + 0.55 * Math.sin(n * 2.39);
      const y = JP_UPPER_Y + 2.25;
      if (this.occupied3D(x, y, z, 0.48)) continue;
      const koi = run.marked > 0;
      const c = this.add(x, y, z, 0, koi ? 25 : 1, 1);
      this.px.px_velocity(c.id, 0, -1.2, 2.2, 5 * Math.sin(n), 1.4, 2 * Math.cos(n));
      if (koi) run.marked--;
      run.pending--;
      this.feedWait = 0.048;
      this.events.push({ kind: 'chute', x, y, z, value: koi ? 25 : 1 });
      return;
    }
  }

  hold(on: boolean) { this.holding = on; }

  tilt() {
    if (this.tiltCool > 0) return false;
    this.tiltCool = 2.4;
    for (let i = 0; i < this.disks.length; i++) {
      const c = this.disks[i];
      this.px.px_impulse(c.id, Math.sin(c.id * 2.399) * 0.0042, 0.002, 0.0062);
    }
    return true;
  }

  update(dt: number, run: KoiRun, narrow = false) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    this.tiltCool = Math.max(0, this.tiltCool - dt);
    const targetGate = run.dirty ? 0 : Math.min(1, run.pace.progressMs / 15000);
    this.gateProgress += (targetGate - this.gateProgress) * Math.min(1, dt * 3.5);
    // Cap to 1 fixed PhysX step per frame so a busy jackpot avalanche never spirals into 2x CPU stalls.
    this.clock = Math.min(DT * 1.1, this.clock + Math.min(0.05, dt));
    let stepped = 0;
    while (this.clock + 1e-10 >= DT && stepped < 1) {
      this.clock -= DT;
      this.mint(run, narrow);
      this.step(run, false);
      stepped++;
    }
    if (stepped > 0) this.readPoses(run);
  }

  private step(run: KoiRun, syncPoses = true) {
    const p = this.px;
    const q = run.jackpot?.showerQueue ?? 0;
    // Taper overdrive smoothly during the last ~180 coins so the upper deck stays nicely stocked!
    const targetDrive = q > 0 && !this.holding ? Math.min(1, q / 180) : 0;
    this.drive += (targetDrive - this.drive) * Math.min(1, DT * (q > 0 ? 1.8 : 0.9));
    const hz = JP_UPPER_HZ + (JP_DRIVE_HZ - JP_UPPER_HZ) * this.drive;
    const minZ = JP_UPPER_MIN_Z + (JP_DRIVE_MIN_Z - JP_UPPER_MIN_Z) * this.drive;
    const maxZ = JP_UPPER_MAX_Z + (JP_DRIVE_MAX_Z - JP_UPPER_MAX_Z) * this.drive;
    if (!this.holding) {
      this.phase = (this.phase + DT * hz) % 1;
      this.loadTowers(run);
    }
    this.spawnShower(run);
    this.feed(run);
    const midZ = (minZ + maxZ) * 0.5;
    const ampZ = (maxZ - minZ) * 0.5;
    const targetFace = midZ + ampZ * Math.cos(this.phase * Math.PI * 2);
    p.px_target(this.shelfId, 0, JP_UPPER_Y / 2 + 0.01, targetFace - JP_SHELF_LEN / 2, 0, 0, 0, 1);
    this.placeGates(this.gateProgress);
    p.px_step(DT);
    for (let i = 0; i < this.disks.length; i++) this.disks[i].age += DT;
    if (syncPoses) this.readPoses(run);
  }

  private readPoses(run: KoiRun) {
    const p = this.px, a = this.pose;
    p.px_pose(this.shelfId, 0);
    this.upperFace = a[2] + JP_SHELF_LEN / 2;

    for (let i = this.disks.length - 1; i >= 0; i--) {
      const c = this.disks[i];
      p.px_pose(c.id, 0);
      c.x = a[0]; c.y = a[1]; c.z = a[2]; c.qx = a[3]; c.qy = a[4]; c.qz = a[5]; c.qw = a[6];

      if (c.fromDeck === 1 && !c.dropped && c.y < JP_UPPER_Y - 0.35 && c.y > 0.15) {
        c.dropped = true;
        if (c.z > 2.5 && c.z < JP_LOWER_EDGE) {
          this.events.push({ kind: 'drop', x: c.x, y: c.y, z: c.z, value: c.value });
        }
      }

      if (!c.exit && (c.z >= JP_LOWER_EDGE || c.x < -JP_HALF_W || c.x > JP_HALF_W)) {
        const inHopper = c.z >= JP_LOWER_EDGE && Math.abs(c.x) <= this.hopperHalf;
        c.exit = inHopper ? 1 : -1;
        this.events.push({ kind: inHopper ? 'win' : 'loss', x: c.x, y: Math.max(-0.2, c.y), z: Math.min(c.z, JP_LOWER_EDGE + 0.2), value: c.value });
      }
      if (c.y <= -1.25) {
        if (c.exit === 1) { this.won++; this.payout(c.x, c.value); }
        else this.lost++;
        p.px_remove(c.id);
        this.disks[i] = this.disks[this.disks.length - 1];
        this.disks.pop();
      }
    }
    void run;
  }

  dispose() { this.world.dispose(); }
}
