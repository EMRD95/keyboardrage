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
export const JP_CAPACITY = 1750;
// Reserved headroom exclusively for typed word coins so words ALWAYS drop immediately even during a jackpot!
export const JP_WORD_CAPACITY = JP_CAPACITY + 80;
// Safety ceiling allowing exploded towers + rising replacement tower + restore() with zero data loss.
const JP_HARD_CAPACITY = 2600;

// Upper sliding reciprocating shelf ("two-deck" pusher).
export const JP_UPPER_Y = 1.28;      // ~20 coin thicknesses above lower deck = tall waterfall drop!
export const JP_SHELF_LEN = 7.4;
export const JP_UPPER_MIN_Z = 3.70;
export const JP_UPPER_MAX_Z = 6.65;
// Steady reciprocating stroke: the shelf face cruises at JP_UPPER_SPEED both ways (never slows mid-stroke,
// never stops, never speeds up during a jackpot) and turns around through a short cosine ease just long
// enough that the coin piles stay glued to the tray instead of creeping forward at each reversal.
export const JP_UPPER_SPEED = 2.6;   // units/s == 16.7 coin diameters/s, constant on every stroke
export const JP_UPPER_TURN = 0.22;   // s of cosine ease at each end of stroke (peak accel Vπ/2T = 18.6 u/s²)
// Idle half-stroke rate, also the widest per-step phase window for the once-per-cycle tower loader.
export const JP_UPPER_HZ = 1 / (2 * ((JP_UPPER_MAX_Z - JP_UPPER_MIN_Z) / JP_UPPER_SPEED + JP_UPPER_TURN));
// Overdrive reach during jackpot pours so the pusher face still drives the lower deck pile non-stop.
const JP_DRIVE_MIN_Z = 2.0;
const JP_DRIVE_MAX_Z = 7.05;
// Beveled 12-gon PhysX hulls + 8 TGS iterations + low polished-metal friction keep resting towers
// dead-still (0/168 movement) while letting 1,500+ poured coins flow non-stop at ~100 coins/s!
export const JP_MEDAL = { facets: 18, collisionFacets: 12, collisionBevel: true, bevel: 0.007, grip: 0.26, slide: 0.19, bed: 0.03, iterations: 8, sleep: 0.004, tray: 0.9, traySlide: 0.8 };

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
export const JP_MEGA_CENTER_Z = 10.25;
const MEGA_CENTER_Z = JP_MEGA_CENTER_Z;
// Pure classic TALL HOLLOW coin pusher tower: 8-sided x 32 rows (256 NORMAL-SIZE coins,
// height ≈ 2.048u — hollow straight down the center!).
// Simulated as ONE heavy hollow-ring PhysX rigid body (low center of mass, smooth base friction,
// pitch/roll locked until it reaches the front edge -> glides forward cleanly with the coins,
// tips naturally over the bumper, then SHATTERS into 256 real dynamic silver coins!).
const MEGA_SIDES = 8;
const MEGA_ROWS = 32;
const MEGA_RMULT = 1.08;
const MEGA_RING_R = (JP_RADIUS * MEGA_RMULT) / Math.sin(Math.PI / MEGA_SIDES);
const MEGA_HALF_H = (MEGA_ROWS * JP_THICK) * 0.5;
const MEGA_WALL_HALF = JP_RADIUS * 0.94;
const MEGA_MASS = 0.85;
const LOCK_UPRIGHT = 40; // eLOCK_ANGULAR_X (8) | eLOCK_ANGULAR_Z (32)
const LOCK_RISE = 45;    // eLOCK_LINEAR_X (1) | eLOCK_LINEAR_Z (4) | LOCK_UPRIGHT (40)
const MEGA_RISE_DUR = 1.35;
const MEGA_RISE_START_Y = -MEGA_HALF_H - 0.14;
const MEGA_TIP_Z = JP_LOWER_EDGE - 0.92;
const MEGA_BREAK_TILT = 0.20; // ~11.5° lean triggers progressive top-down ring collapse!
const MEGA_SHATTER_Z = JP_LOWER_EDGE + 0.45;
const SIDES = 6, ROWS = 5, TOWER_SIZE = SIDES * ROWS;
const LANES = [-6.2, 6.2, -3.1, 3.1];

const UPPER_LIP_TILT = 0.61; // ~35 deg real machined bevel so pushed-out coins slide cleanly off instead of cantilevering back
const UPPER_LIP_HZ = 0.22;
const UPPER_LIP_HY = 0.04;
const UPPER_LIP_COS = Math.cos(UPPER_LIP_TILT);
const UPPER_LIP_SIN = Math.sin(UPPER_LIP_TILT);
const UPPER_LIP_TOP_LEN = 2 * UPPER_LIP_HZ * UPPER_LIP_COS - 0.02;
const UPPER_LIP_YC = JP_UPPER_Y - 0.002 - UPPER_LIP_HY * UPPER_LIP_COS - UPPER_LIP_HZ * UPPER_LIP_SIN;
const UPPER_LIP_ZOFF = UPPER_LIP_HZ * UPPER_LIP_COS;
const UPPER_LIP_QX = Math.sin(UPPER_LIP_TILT * 0.5);
const UPPER_LIP_QW = Math.cos(UPPER_LIP_TILT * 0.5);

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
  kind: 'win' | 'loss' | 'drop' | 'chute' | 'tower' | 'towerCrack';
  x: number; y: number; z: number;
  value: number;
};

export type JackpotMegaSnapshot = {
  x: number; y: number; z: number;
  qx: number; qy: number; qz: number; qw: number;
  tipped: boolean;
  rising?: boolean;
  riseT?: number;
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
  // Optional monolithic hollow tower state: object=standing/sliding/rising, null=already shattered, undefined=seed upright
  mega?: JackpotMegaSnapshot | null;
  // Optional 5-bit mask for T-O-W-E-R pegboard lock progress (bits 0..4).
  towerLocks?: number;
};

type MegaFollower = {
  c: JackpotCoin;
  lx: number; ly: number; lz: number;
  lqx: number; lqy: number; lqz: number; lqw: number;
};

const SNAP_STRIDE = 12;
const round4 = (n: number) => Math.round(n * 10000) / 10000;

function quatMul(
  ax: number, ay: number, az: number, aw: number,
  bx: number, by: number, bz: number, bw: number,
): [number, number, number, number] {
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

function quatRot(
  qx: number, qy: number, qz: number, qw: number,
  vx: number, vy: number, vz: number,
): [number, number, number] {
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  return [
    vx + qw * tx + (qy * tz - qz * ty),
    vy + qw * ty + (qz * tx - qx * tz),
    vz + qw * tz + (qx * ty - qy * tx),
  ];
}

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
  private pushFaceId: number;
  private lipBevelId: number;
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
  private megaBody = 0;
  private megaTipped = false;
  private megaDone = false;
  private megaBreaking = false;
  private megaRising = false;
  private megaRiseT = 0;
  readonly towerLocks: boolean[] = [false, false, false, false, false];
  private crackClock = 0;
  private breakVel = { x: 0, y: 0, z: 0 };
  private breakAng = { x: 0, y: 0, z: 0 };
  private megaPose = { x: 0, y: MEGA_HALF_H, z: MEGA_CENTER_Z, qx: 0, qy: 0, qz: 0, qw: 1 };
  private megaLocal: MegaFollower[] = [];

  get isMegaBreaking() { return this.megaBreaking; }
  get isMegaRising() { return this.megaRising; }
  get megaRiseProgress() { return this.megaRiseT; }
  get hasMegaTower() { return !!(this.megaBody || this.megaBreaking || this.megaRising); }
  get towerLockMask() {
    let m = 0;
    for (let i = 0; i < 5; i++) if (this.towerLocks[i]) m |= 1 << i;
    return m;
  }

  lockTowerLetter(slot: number): 'ignored' | 'locked' | 'complete' {
    if (slot < 0 || slot > 4 || this.towerLocks[slot]) return 'ignored';
    this.towerLocks[slot] = true;
    if (this.towerLocks.every(Boolean)) {
      this.triggerTowerRise();
      return 'complete';
    }
    return 'locked';
  }

  // Explode an existing tower straight into chunky flying clusters of distinct real silver coins!
  private explodeExistingMegaTower() {
    if (!this.megaBody && this.megaLocal.length === 0) return;
    const p = this.px;
    let baseVx = 0, baseVy = 0, baseVz = 0;
    if (this.megaBody) {
      p.px_vel(this.megaBody, 0);
      baseVx = this.pose[0]; baseVy = this.pose[1]; baseVz = this.pose[2];
      p.px_remove(this.megaBody);
      this.megaBody = 0;
    }
    const cx = this.megaPose.x, cy = this.megaPose.y, cz = this.megaPose.z;
    this.megaTipped = false;
    this.megaBreaking = false;
    this.megaRising = false;
    this.megaRiseT = 0;

    // 4 quadrant x 2 height band cluster impulses -> bursts apart into distinct flying chunks!
    const chunks = Array.from({ length: 8 }, (_, k) => {
      const ang = ((k % 4) + 0.5) * (Math.PI * 0.5) + (this.rand() - 0.5) * 0.35;
      const band = k >= 4 ? 1 : 0;
      return {
        dx: Math.sin(ang) * (2.6 + this.rand() * 1.4),
        dy: (band ? 3.2 : 1.7) + this.rand() * 1.5,
        dz: Math.cos(ang) * (2.2 + this.rand() * 1.2) + 0.4,
      };
    });
    for (let i = 0; i < this.megaLocal.length; i++) {
      const m = this.megaLocal[i];
      const c = m.c;
      if (this.disks.length >= JP_HARD_CAPACITY - 260) {
        const idx = this.disks.indexOf(c);
        if (idx >= 0) { this.disks[idx] = this.disks[this.disks.length - 1]; this.disks.pop(); }
        continue;
      }
      const id = p.px_coin(c.x, c.y, c.z, JP_RADIUS, JP_THICK, COIN_MASS, 0);
      if (!id) {
        const idx = this.disks.indexOf(c);
        if (idx >= 0) { this.disks[idx] = this.disks[this.disks.length - 1]; this.disks.pop(); }
        continue;
      }
      p.px_config(id, 0, 0.06, 0.22, 1);
      p.px_place(id, c.x, c.y, c.z, c.qx, c.qy, c.qz, c.qw);
      const qx = c.x >= cx ? 1 : 0;
      const qz = c.z >= cz ? 2 : 0;
      const band = c.y >= cy ? 4 : 0;
      const ch = chunks[qx | qz | band];
      p.px_velocity(
        id,
        baseVx + ch.dx + (this.rand() - 0.5) * 0.9,
        baseVy + ch.dy + (this.rand() - 0.5) * 0.8,
        baseVz + ch.dz + (this.rand() - 0.5) * 0.9,
        (this.rand() - 0.5) * 14,
        (this.rand() - 0.5) * 10,
        (this.rand() - 0.5) * 14,
      );
      c.id = id;
      c.tower = 0;
      c.fromDeck = 0;
      c.exit = 0;
    }
    this.megaLocal.length = 0;
    for (let k = -1; k <= 1; k++) {
      this.events.push({ kind: 'tower', x: cx + k * 0.9, y: Math.max(0.5, cy), z: cz, value: 25 });
    }
  }

  // Raise a fresh 32-row hollow silver centerpiece coin tower smoothly out of the floor at (0, 10.25)!
  // If one already stands or is breaking/rising, shatter it apart into distinct flying coin chunks first!
  triggerTowerRise() {
    if (this.megaBody || this.megaBreaking || this.megaRising || this.megaLocal.length > 0) {
      this.explodeExistingMegaTower();
    }
    for (let i = 0; i < 5; i++) this.towerLocks[i] = false;
    this.spawnMegaTower(0, MEGA_RISE_START_Y, MEGA_CENTER_Z, 0, 0, 0, 1, false);
    this.megaRising = true;
    this.megaRiseT = 0;
    this.crackClock = 0;
    this.px.px_config(this.megaBody, LOCK_RISE, 0.15, 0.8, 0);
    this.events.push({ kind: 'tower', x: 0, y: 0.25, z: MEGA_CENTER_Z, value: 25 });
    return true;
  }

  // Seconds for one half stroke at the current range: cruise distance at JP_UPPER_SPEED plus the two
  // cosine ease halves at the ends of the stroke.
  private shelfHalf(minZ = JP_UPPER_MIN_Z, maxZ = JP_UPPER_MAX_Z) {
    return (maxZ - minZ) / JP_UPPER_SPEED + JP_UPPER_TURN;
  }

  // Constant-speed reciprocating stroke: cosine-eased launch, long constant-speed cruise at
  // JP_UPPER_SPEED, cosine-eased turnaround (no dwell at the ends, no speed change between strokes
  // and no acceleration spike during jackpots). Phase 0 = fully extended (front lip at maxZ),
  // 0.5 = fully retracted (minZ).
  private shelfFace(phase: number, minZ = JP_UPPER_MIN_Z, maxZ = JP_UPPER_MAX_Z) {
    const half = this.shelfHalf(minZ, maxZ);
    const turn = JP_UPPER_TURN;
    const u = (((phase % 1) + 1) % 1) * 2 * half; // seconds into the current half stroke
    // Distance parameter swept by the eased velocity profile after t seconds of the half stroke.
    const swept = (t: number) => {
      if (t <= 0) return 0;
      if (t >= half) return half - turn;
      if (t <= turn) return t / 2 - (turn / (2 * Math.PI)) * Math.sin((Math.PI * t) / turn);
      if (t <= half - turn) return turn / 2 + (t - turn);
      const w = t - (half - turn);
      return turn / 2 + (half - 2 * turn) + w / 2 + (turn / (2 * Math.PI)) * Math.sin((Math.PI * w) / turn);
    };
    return u <= half
      ? maxZ - JP_UPPER_SPEED * swept(u)
      : minZ + JP_UPPER_SPEED * swept(u - half);
  }

  private placeShelf(face: number, snap = false) {
    const p = this.px;
    const shelfZ = face - UPPER_LIP_TOP_LEN - JP_SHELF_LEN / 2;
    const pfZ = face - 0.18;
    const lbZ = face - UPPER_LIP_ZOFF;
    if (snap) {
      p.px_place(this.shelfId, 0, JP_UPPER_Y / 2 + 0.01, shelfZ, 0, 0, 0, 1);
      p.px_place(this.pushFaceId, 0, 0.52, pfZ, 0, 0, 0, 1);
      p.px_place(this.lipBevelId, 0, UPPER_LIP_YC, lbZ, UPPER_LIP_QX, 0, 0, UPPER_LIP_QW);
    }
    p.px_target(this.shelfId, 0, JP_UPPER_Y / 2 + 0.01, shelfZ, 0, 0, 0, 1);
    p.px_target(this.pushFaceId, 0, 0.52, pfZ, 0, 0, 0, 1);
    p.px_target(this.lipBevelId, 0, UPPER_LIP_YC, lbZ, UPPER_LIP_QX, 0, 0, UPPER_LIP_QW);
  }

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

    // Moving upper sliding shelf (kinematic! flat bed ends at upperFace - 0.34, lower vertical push face at upperFace,
    // real 35-deg chamfered front lip connects them flush so pushed-out coins slide cleanly down instead of returning!).
    // The 9th px_box argument gives the flat bed its own high-grip tray material so the upper coins ride with it.
    this.upperFace = this.shelfFace(this.phase);
    this.shelfId = p.px_box(
      0, JP_UPPER_Y / 2 + 0.01, this.upperFace - UPPER_LIP_TOP_LEN - JP_SHELF_LEN / 2,
      JP_HALF_W - 0.05, JP_UPPER_Y / 2 - 0.01, JP_SHELF_LEN / 2,
      0, 1, 1,
    );
    this.pushFaceId = p.px_box(0, 0.52, this.upperFace - 0.18, JP_HALF_W - 0.05, 0.50, 0.18, 0, 1);
    this.lipBevelId = p.px_box(0, UPPER_LIP_YC, this.upperFace - UPPER_LIP_ZOFF, JP_HALF_W - 0.05, UPPER_LIP_HY, UPPER_LIP_HZ, 0, 1);
    this.placeShelf(this.upperFace, true);

    // Kinematic angled corner brass funnel gates on the lower deck front corners!
    // Placed slightly angled along the outer sides near z = JP_LOWER_EDGE - 0.8.
    this.leftGateId = p.px_box(-JP_HALF_W + 0.8, 0.32, JP_LOWER_EDGE - 0.9, 1.1, 0.32, 0.14, 0, 1);
    this.rightGateId = p.px_box(JP_HALF_W - 0.8, 0.32, JP_LOWER_EDGE - 0.9, 1.1, 0.32, 0.14, 0, 1);
    this.placeGates(0, true);

    // Restore exact saved coin poses + machine phase if valid; otherwise seed the calm fixed initial state!
    if (!initial || !this.restore(initial)) {
      this.phase = 0.5; // retracted: seedUpperDeck() lays the pile out relative to the retracted tray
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
      mega: this.megaBody
        ? {
            x: round4(this.megaPose.x), y: round4(this.megaPose.y), z: round4(this.megaPose.z),
            qx: round4(this.megaPose.qx), qy: round4(this.megaPose.qy), qz: round4(this.megaPose.qz), qw: round4(this.megaPose.qw),
            tipped: this.megaTipped,
            ...(this.megaRising ? { rising: true, riseT: round4(this.megaRiseT) } : {}),
          }
        : null,
      towerLocks: this.towerLockMask,
    };
  }

  private restore(snap: JackpotTableSnapshot) {
    if (!snap || snap.v !== 1 || !Array.isArray(snap.disks)) return false;
    const len = snap.disks.length;
    if (len < SNAP_STRIDE || len % SNAP_STRIDE !== 0) return false;
    const count = len / SNAP_STRIDE;
    if (count > JP_HARD_CAPACITY) return false;
    if (![snap.phase, snap.drive, snap.gateProgress, snap.won, snap.lost, snap.built, snap.seed].every(Number.isFinite)) return false;

    const p = this.px;
    const raw = snap.disks;
    const created: JackpotCoin[] = [];
    const hasMegaState = snap.mega !== undefined;
    const wantMega = snap.mega !== null;
    const megaPose = snap.mega && [snap.mega.x, snap.mega.y, snap.mega.z, snap.mega.qx, snap.mega.qy, snap.mega.qz, snap.mega.qw].every(Number.isFinite)
      ? snap.mega
      : { x: 0, y: MEGA_HALF_H, z: MEGA_CENTER_Z, qx: 0, qy: 0, qz: 0, qw: 1, tipped: false };
    const mqLen = Math.hypot(megaPose.qx, megaPose.qy, megaPose.qz, megaPose.qw) || 1;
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
      // Visual mega-tower coins are driven by the single monolithic ring body below when standing.
      // If refreshing mid-collapse (snap.mega === null), keep remaining coins as live dynamic coins!
      if (tower === JP_MEGA_TOWER_ID && wantMega) continue;
      const cleanTower = tower === JP_MEGA_TOWER_ID ? 0 : tower;
      // Upgrade old collapsed saves (no snap.mega): drop loose coins stuck inside the ring wall.
      if (!hasMegaState && cleanTower === 0 && y < MEGA_ROWS * JP_THICK + 0.02) {
        const dist = Math.hypot(x - megaPose.x, z - megaPose.z);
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
      created.push({ id, x, y, z, qx, qy, qz, qw, value, tower: cleanTower, exit, age: 1, fromDeck: fromDeck as 0 | 1, dropped, shower });
    }
    if (!created.length && !wantMega) return false;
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
    if (wantMega) {
      this.spawnMegaTower(
        megaPose.x, megaPose.y, megaPose.z,
        megaPose.qx / mqLen, megaPose.qy / mqLen, megaPose.qz / mqLen, megaPose.qw / mqLen,
        !!megaPose.tipped,
      );
      if (snap.mega?.rising) {
        this.megaRising = true;
        this.megaRiseT = Math.max(0, Math.min(0.99, Number(snap.mega.riseT) || 0));
        p.px_config(this.megaBody, LOCK_RISE, 0.15, 0.8, 0);
      } else if (!megaPose.tipped) {
        p.px_sleep?.(this.megaBody);
      }
    } else {
      this.megaBody = 0;
      this.megaLocal.length = 0;
      this.megaDone = true;
      this.megaTipped = false;
      this.megaBreaking = false;
      this.megaRising = false;
      this.megaRiseT = 0;
    }
    const mask = typeof snap.towerLocks === 'number' && Number.isFinite(snap.towerLocks) ? (snap.towerLocks & 31) : 0;
    for (let i = 0; i < 5; i++) this.towerLocks[i] = !!((mask >> i) & 1);
    const minZ = JP_UPPER_MIN_Z + (JP_DRIVE_MIN_Z - JP_UPPER_MIN_Z) * this.drive;
    const maxZ = JP_UPPER_MAX_Z + (JP_DRIVE_MAX_Z - JP_UPPER_MAX_Z) * this.drive;
    this.upperFace = this.shelfFace(this.phase, minZ, maxZ);
    this.placeShelf(this.upperFace, true);
    this.placeGates(this.gateProgress, true);
    // Keep every resting coin asleep on reload (piles, heaps, stacks); only coins visibly in flight stay awake.
    for (const c of created) {
      const inChute = c.y >= JP_UPPER_Y + 0.62;
      const fallingOffTray = c.y > 0.3 && c.y < JP_UPPER_Y - 0.05 && c.z > this.upperFace - 0.5 && c.z < this.upperFace + 1.8;
      if (!inChute && !fallingOffTray) p.px_sleep?.(c.id);
    }
    // A calm snapshot (nothing in flight) is re-relaxed silently before the first frame so the user never
    // sees the pile "calibrate" after a page refresh; mid-avalanche snapshots keep their live motion.
    const inFlight = created.some(c => c.y >= JP_UPPER_Y + 0.62 || (c.y > 0.3 && c.y < JP_UPPER_Y - 0.05 && c.z > this.upperFace - 0.5 && c.z < this.upperFace + 1.8));
    if (!inFlight && this.drive < 0.02 && !this.megaRising && !this.megaBreaking) this.preSettle(240, true);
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
    const id = this.px.px_coin(x, y, z, JP_RADIUS, JP_THICK, COIN_MASS, 0);
    if (!id) throw new Error('Coin creation failed');
    this.px.px_config(id, 0, 0.10, 0.30, 1);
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
    const c: JackpotCoin = { id, x, y, z, qx, qy, qz, qw, value, tower, exit: 0, age: 0, fromDeck, dropped: false, shower };
    this.disks.push(c);
    return c;
  }

  // Spawn the centerpiece hollow 8-sided x 32-row tower as ONE heavy dynamic hollow-ring rigid body.
  // The 256 visual silver coins follow its exact pose (zero stacking jitter, smooth forward sliding!)
  // and burst into 256 real dynamic coins when it tips over the front bumper edge!
  spawnMegaTower(
    x = 0, y = MEGA_HALF_H, z = MEGA_CENTER_Z,
    qx = 0, qy = 0, qz = 0, qw = 1,
    tipped = false,
  ) {
    if (this.megaBody) {
      this.px.px_remove(this.megaBody);
      this.megaBody = 0;
    }
    for (let i = this.disks.length - 1; i >= 0; i--) {
      if (this.disks[i].tower === JP_MEGA_TOWER_ID) {
        if (this.disks[i].id > 0) this.px.px_remove(this.disks[i].id);
        this.disks[i] = this.disks[this.disks.length - 1];
        this.disks.pop();
      }
    }
    const id = this.px.px_ring(x, y, z, MEGA_RING_R, MEGA_HALF_H, MEGA_WALL_HALF, MEGA_SIDES, MEGA_MASS);
    if (!id) throw new Error('Monolithic coin tower creation failed');
    this.px.px_place(id, x, y, z, qx, qy, qz, qw);
    this.px.px_config(id, tipped ? 0 : LOCK_UPRIGHT, tipped ? 0.08 : 0.14, tipped ? 0.12 : 0.45, 1);
    this.megaBody = id;
    this.megaTipped = tipped;
    this.megaDone = false;
    this.megaBreaking = false;
    this.megaRising = false;
    this.megaRiseT = 0;
    this.crackClock = 0;
    this.megaPose = { x, y, z, qx, qy, qz, qw };
    this.megaLocal.length = 0;

    let vid = -1000;
    for (let row = 0; row < MEGA_ROWS; row++) {
      const ly = -MEGA_HALF_H + (row + 0.5) * JP_THICK;
      const isTop = row === MEGA_ROWS - 1;
      const isCrown = row >= MEGA_ROWS - 2;
      for (let i = 0; i < MEGA_SIDES; i++) {
        const a = ((2 * i + (row % 2)) * Math.PI) / MEGA_SIDES;
        const lx = Math.sin(a) * MEGA_RING_R;
        const lz = Math.cos(a) * MEGA_RING_R;
        const yaw = (((row * 7 + i * 13) * 2.39996) % (Math.PI * 2));
        const lqy = Math.sin(yaw * 0.5), lqw = Math.cos(yaw * 0.5);
        const value = isTop ? 25 : isCrown ? (i % 2 === 0 ? 5 : 3) : row % 3 === 2 ? 5 : row % 3 === 1 ? 3 : 1;
        const c: JackpotCoin = {
          id: vid--, x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1,
          value, tower: JP_MEGA_TOWER_ID, exit: 0, age: 0, fromDeck: 0, dropped: false, shower: false,
        };
        this.disks.push(c);
        this.megaLocal.push({ c, lx, ly, lz, lqx: 0, lqy, lqz: 0, lqw });
      }
    }
    this.syncMegaCoins();
  }

  private syncMegaCoins(jitter = 0) {
    const { x, y, z, qx, qy, qz, qw } = this.megaPose;
    for (let i = 0; i < this.megaLocal.length; i++) {
      const m = this.megaLocal[i];
      let jx = 0, jz = 0;
      if (jitter > 0) {
        const row = (i / MEGA_SIDES) | 0;
        const hFrac = 0.25 + (row / MEGA_ROWS) * 0.75;
        jx = Math.sin(this.crackClock * 46 + row * 1.9) * jitter * hFrac;
        jz = Math.cos(this.crackClock * 39 + row * 2.3) * jitter * hFrac;
      }
      const [rx, ry, rz] = quatRot(qx, qy, qz, qw, m.lx + jx, m.ly, m.lz + jz);
      const [rqx, rqy, rqz, rqw] = quatMul(qx, qy, qz, qw, m.lqx, m.lqy, m.lqz, m.lqw);
      const c = m.c;
      c.x = x + rx; c.y = y + ry; c.z = z + rz;
      c.qx = rqx; c.qy = rqy; c.qz = rqz; c.qw = rqw;
    }
  }

  // Stage 2: Start progressive top-down collapse ("la tour qui se casse" ring by ring!).
  private startBreakMegaTower() {
    if (!this.megaBody) return;
    const p = this.px;
    p.px_vel(this.megaBody, 0);
    const vx = this.pose[0], vy = this.pose[1], vz = this.pose[2];
    const ax = this.pose[3], ay = this.pose[4], az = this.pose[5];
    p.px_remove(this.megaBody);
    this.megaBody = 0;
    this.megaTipped = false;
    this.megaBreaking = true;
    this.megaDone = true;
    this.megaRising = false;
    this.megaRiseT = 0;
    // Clear T-O-W-E-R locks so players can immediately earn the next rising tower!
    for (let i = 0; i < 5; i++) this.towerLocks[i] = false;
    this.breakVel = {
      x: Math.max(-0.8, Math.min(0.8, vx)),
      y: Math.max(-0.6, Math.min(0.8, vy)),
      z: Math.max(0.65, Math.min(2.2, vz + 0.45)),
    };
    // Always pitch forward over the drop edge (+X rotation sends the top toward +Z hopper!).
    this.breakAng = {
      x: Math.max(1.45, Math.min(3.5, Math.abs(ax) + 1.35)),
      y: Math.max(-0.6, Math.min(0.6, ay * 0.5)),
      z: Math.max(-0.4, Math.min(0.4, az * 0.4)),
    };
    this.events.push({
      kind: 'tower',
      x: this.megaPose.x,
      y: Math.max(0.8, this.megaPose.y + MEGA_HALF_H * 0.7),
      z: Math.min(this.megaPose.z, JP_LOWER_EDGE),
      value: 25,
    });
  }

  private stepRiseMegaTower() {
    if (!this.megaRising || !this.megaBody) return;
    const prevTick = Math.floor(this.crackClock / 0.14);
    this.crackClock += DT;
    this.megaRiseT = Math.min(1, this.megaRiseT + DT / MEGA_RISE_DUR);
    const e = 1 - Math.pow(1 - this.megaRiseT, 3);
    const targetY = MEGA_RISE_START_Y + e * (MEGA_HALF_H - MEGA_RISE_START_Y);
    this.megaPose.x = 0; this.megaPose.y = targetY; this.megaPose.z = MEGA_CENTER_Z;
    this.megaPose.qx = 0; this.megaPose.qy = 0; this.megaPose.qz = 0; this.megaPose.qw = 1;
    // Place smoothly ascending right through the floor hatch (bypasses the solid lower deck slab!).
    this.px.px_place(this.megaBody, 0, targetY, MEGA_CENTER_Z, 0, 0, 0, 1);
    this.px.px_velocity(this.megaBody, 0, 0, 0, 0, 0, 0);
    // Part any loose coins sitting over the hatch radially outward in a clean physical wave!
    const topY = targetY + MEGA_HALF_H + 0.12;
    const clearR = MEGA_RING_R + JP_RADIUS + 0.18;
    for (let i = 0; i < this.disks.length; i++) {
      const c = this.disks[i];
      if (c.tower === JP_MEGA_TOWER_ID || c.id <= 0 || c.y > topY) continue;
      const dx = c.x, dz = c.z - MEGA_CENTER_Z;
      const d = Math.hypot(dx, dz);
      if (d < clearR && d > 0.01) {
        const push = (clearR - d) * 0.022;
        this.px.px_impulse(c.id, (dx / d) * push, 0.008, (dz / d) * push);
      } else if (d <= 0.01) {
        this.px.px_impulse(c.id, 0.015, 0.01, 0);
      }
    }
    if (Math.floor(this.crackClock / 0.14) > prevTick) {
      this.events.push({ kind: 'towerCrack', x: 0, y: 0.18, z: MEGA_CENTER_Z, value: 25 });
    }
    if (this.megaRiseT >= 1) {
      this.megaRising = false;
      this.megaPose.y = MEGA_HALF_H;
      this.px.px_place(this.megaBody, 0, MEGA_HALF_H, MEGA_CENTER_Z, 0, 0, 0, 1);
      this.px.px_velocity(this.megaBody, 0, 0, 0, 0, 0, 0);
      this.px.px_config(this.megaBody, LOCK_UPRIGHT, 0.14, 0.45, 1);
      this.events.push({ kind: 'tower', x: 0, y: 0.45, z: MEGA_CENTER_Z, value: 25 });
      for (let i = 0; i < 5; i++) this.towerLocks[i] = false;
    }
  }

  // Peel the top remaining 8-coin ring off the leaning stack as real dynamic PhysX silver coins!
  private stepBreakMegaTower() {
    if (!this.megaBreaking) return;
    const mp = this.megaPose;
    // Integrate leaning slump + accelerating forward pitch.
    this.breakVel.y = Math.max(-4.5, this.breakVel.y - 6.5 * DT);
    mp.x += this.breakVel.x * DT;
    mp.y = Math.max(-0.25, mp.y + this.breakVel.y * DT);
    mp.z = Math.min(JP_LOWER_EDGE + 0.85, mp.z + this.breakVel.z * DT);
    this.breakAng.x = Math.min(5.2, this.breakAng.x + 3.8 * DT);
    const hx = this.breakAng.x * DT * 0.5;
    const hy = this.breakAng.y * DT * 0.5;
    const hz = this.breakAng.z * DT * 0.5;
    const dLen = Math.hypot(hx, hy, hz, 1) || 1;
    const [nqx, nqy, nqz, nqw] = quatMul(hx / dLen, hy / dLen, hz / dLen, 1 / dLen, mp.qx, mp.qy, mp.qz, mp.qw);
    const qLen = Math.hypot(nqx, nqy, nqz, nqw) || 1;
    mp.qx = nqx / qLen; mp.qy = nqy / qLen; mp.qz = nqz / qLen; mp.qw = nqw / qLen;
    this.crackClock += DT;
    this.syncMegaCoins(0.032);

    // Peel 1 full 8-coin row per fixed 60Hz tick (~0.53s dramatic cascade from row 31 -> row 0!).
    const p = this.px;
    const take = Math.min(MEGA_SIDES, this.megaLocal.length);
    const rowIdx = Math.floor((this.megaLocal.length - 1) / MEGA_SIDES);
    let burstY = mp.y;
    for (let k = 0; k < take; k++) {
      const m = this.megaLocal.pop()!;
      const c = m.c;
      burstY = c.y;
      const id = p.px_coin(c.x, c.y, c.z, JP_RADIUS, JP_THICK, COIN_MASS, 0);
      if (!id) {
        const idx = this.disks.indexOf(c);
        if (idx >= 0) { this.disks[idx] = this.disks[this.disks.length - 1]; this.disks.pop(); }
        continue;
      }
      p.px_config(id, 0, 0.06, 0.22, 1);
      p.px_place(id, c.x, c.y, c.z, c.qx, c.qy, c.qz, c.qw);
      const rx = c.x - mp.x, ry = c.y - mp.y, rz = c.z - mp.z;
      const rLen = Math.hypot(rx, rz) || 1;
      // Forward peel momentum + gentle outward ring spray so every row shears dramatically off!
      const vx = this.breakVel.x + (this.breakAng.y * rz - this.breakAng.z * ry) + (rx / rLen) * (0.35 + this.rand() * 0.45);
      const vy = this.breakVel.y + (this.breakAng.z * rx - this.breakAng.x * rz) * 0.45 + 0.15 + (this.rand() - 0.3) * 0.45;
      const vz = this.breakVel.z + (this.breakAng.x * ry - this.breakAng.y * rx) * 0.65 + 0.45 + (rz / rLen) * (0.28 + this.rand() * 0.40);
      p.px_velocity(
        id, vx, vy, vz,
        this.breakAng.x * 1.4 + (this.rand() - 0.5) * 7,
        this.breakAng.y + (this.rand() - 0.5) * 5,
        this.breakAng.z + (this.rand() - 0.5) * 7,
      );
      c.id = id;
      c.tower = 0;
      c.fromDeck = 0;
      c.exit = 0;
    }

    if (rowIdx % 4 === 0 || this.megaLocal.length === 0) {
      this.events.push({
        kind: 'tower',
        x: mp.x,
        y: Math.max(0.35, burstY),
        z: Math.min(mp.z + 0.35, JP_LOWER_EDGE),
        value: 25,
      });
    }
    if (this.megaLocal.length === 0) {
      this.megaBreaking = false;
    }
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
    // Seed only on the part of the tray that never passes the front edge so the resting pile is never disturbed.
    const zMax = JP_UPPER_MIN_Z - JP_RADIUS - 0.36;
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
    // TALL, HOLLOW 8-sided centerpiece coin tower (32 rows = 256 normal-size coins,
    // simulated as ONE heavy sliding hollow-ring rigid body that bursts at the front edge!).
    this.towerAt(-6.25, 9.35, 1, 6, 8);
    this.towerAt(6.25, 9.35, 4, 6, 8);
    this.spawnMegaTower(0, MEGA_HALF_H, MEGA_CENTER_Z, 0, 0, 0, 1, false);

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
  private preSettle(steps: number, keepEdge = false) {
    const p = this.px, a = this.pose;
    const face = this.shelfFace(this.phase);
    for (let i = 0; i < steps; i++) {
      this.placeShelf(face);
      p.px_step(DT);
    }
    p.px_pose(this.shelfId, 0);
    this.upperFace = a[2] + JP_SHELF_LEN / 2 + UPPER_LIP_TOP_LEN;
    for (let i = this.disks.length - 1; i >= 0; i--) {
      const c = this.disks[i];
      if (c.tower === JP_MEGA_TOWER_ID || c.id <= 0) continue;
      p.px_pose(c.id, 0);
      c.x = a[0]; c.y = a[1]; c.z = a[2]; c.qx = a[3]; c.qy = a[4]; c.qz = a[5]; c.qw = a[6];
      if (c.y <= -0.4 || (!keepEdge && c.z >= JP_LOWER_EDGE - 0.22) || Math.abs(c.x) > JP_HALF_W) {
        p.px_remove(c.id);
        this.disks[i] = this.disks[this.disks.length - 1];
        this.disks.pop();
      } else {
        p.px_velocity(c.id, 0, 0, 0, 0, 0, 0);
        p.px_sleep?.(c.id);
      }
    }
    if (this.megaBody) {
      p.px_pose(this.megaBody, 0);
      this.megaPose = { x: a[0], y: a[1], z: a[2], qx: a[3], qy: a[4], qz: a[5], qw: a[6] };
      this.syncMegaCoins();
      p.px_velocity(this.megaBody, 0, 0, 0, 0, 0, 0);
      p.px_sleep?.(this.megaBody);
    }
    this.events.length = 0;
  }

  private placeGates(progress: number, snap = false) {
    // Angled side deflector wings narrow gently inward as the player builds a 15s clean streak!
    const angle = 0.52 + progress * 0.12;
    const zCenter = JP_LOWER_EDGE - 0.95;
    const xInset = JP_HALF_W - 0.85 - progress * 0.72;
    const sinL = Math.sin(angle * 0.5), cosL = Math.cos(angle * 0.5);
    if (snap) {
      this.px.px_place(this.leftGateId, -xInset, 0.32, zCenter, 0, -sinL, 0, cosL);
      this.px.px_place(this.rightGateId, xInset, 0.32, zCenter, 0, sinL, 0, cosL);
    }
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

  // Spawn a real PhysX silver word coin right at the exact deck spot where the pegboard coin exited!
  spawnWordCoin(x: number, z: number, _tier: 'common' | 'silver' | 'gold', vxHint = 0) {
    if (this.disks.length >= JP_WORD_CAPACITY) return false;
    for (const dz of [0, -0.5, 0.5]) {
      const cz = Math.max(0.9, Math.min(this.upperFace - 0.65, z + dz));
      const y = JP_UPPER_Y + 0.9;
      if (this.occupied3D(x, y, cz, 0.48)) continue;
      const val = 1;
      const c = this.add(x, y, cz, 0, val, 1);
      c.qx = Math.SQRT1_2; c.qw = Math.SQRT1_2; c.qy = 0;
      this.px.px_place(c.id, x, y, cz, c.qx, 0, 0, c.qw);
      this.px.px_velocity(c.id, vxHint + (this.rand() - 0.5) * 0.35, -5.2, 0.40, 0, 0, 0);
      this.events.push({ kind: 'chute', x, y, z: cz, value: val });
      return true;
    }
    // Fallback slightly higher so typed word coins are never dropped silently on a packed deck.
    const y = JP_UPPER_Y + 2.2;
    const val = 1;
    const c = this.add(x, y, Math.max(0.95, Math.min(this.upperFace - 0.7, z)), 0, val, 1);
    c.qx = Math.SQRT1_2; c.qw = Math.SQRT1_2; c.qy = 0;
    this.px.px_place(c.id, x, y, Math.max(0.95, Math.min(this.upperFace - 0.7, z)), c.qx, 0, 0, c.qw);
    this.px.px_velocity(c.id, vxHint + (this.rand() - 0.5) * 0.4, -5.8, 0.40, 0, 0, 0);
    this.events.push({ kind: 'chute', x, y, z, value: val });
    return true;
  }

  // Spawn a real PhysX silver jackpot coin right where it exited the bottom of the pegboard!
  spawnChuteCoin(x: number, z: number, value: number, vxHint = 0) {
    if (this.disks.length >= JP_WORD_CAPACITY) return false;
    const cz = Math.max(0.52, Math.min(this.upperFace - 0.65, z));
    const y = JP_UPPER_Y + 1.15 + this.rand() * 0.30;
    const c = this.add(x, y, cz, 0, value, 1, true);
    c.qx = Math.SQRT1_2; c.qw = Math.SQRT1_2; c.qy = 0;
    this.px.px_place(c.id, x, y, cz, c.qx, 0, 0, c.qw);
    this.px.px_velocity(c.id, vxHint + (this.rand() - 0.5) * 0.3, -4.6, 0.45 + this.rand() * 0.25, 0, 0, 0);
    if (this.rand() < 0.25) this.events.push({ kind: 'chute', x, y, z: cz, value });
    return true;
  }

  onWordMint?: (m: { x: number; y: number; tier: 'common' | 'silver' | 'gold' }, target: { x: number; y: number; z: number }) => void;
  onJackpotDrop?: (normX: number, value: number) => boolean;
  boardJackpotCount?: () => number;

  // Word coins launch ALL coins of the completed word immediately from exact word screen position
  // (using reserved headroom above JP_CAPACITY so jackpots never block typed words!).
  private mint(run: KoiRun, narrow = false) {
    let launched = 0;
    while (run.mints.length > 0 && launched < 6 && this.disks.length < JP_WORD_CAPACITY) {
      const m = run.mints[0];
      const target = this.wordTarget(m.x, narrow);
      if (this.onWordMint) {
        this.onWordMint(m, target);
      } else {
        this.spawnWordCoin(target.x, target.z, m.tier);
      }
      run.mints.shift();
      run.pending = Math.max(0, run.pending - 1);
      launched++;
    }
  }

  // Non-stop vertical gravity avalanche straight down out of the wide top slot payout chute!
  // Zero cannon projection and zero batch pauses: ~200 real PhysX coins/s continuously drop,
  // land on the upper moving deck, cascade over the upper lip, push the centerpiece tower,
  // channel between the angled funnel gates, and pour right off the front lip into the hopper!
  private spawnShower(run: KoiRun) {
    const j = run.jackpot;
    if (!j || !(j.showerQueue > 0)) {
      this.showerActive = 0;
      this.showerAccum = 0;
      return;
    }
    this.showerActive = j.showerQueue;
    this.showerAccum = Math.min(6, this.showerAccum + DT * 200);
    let toDrop = Math.min(j.showerQueue, Math.floor(this.showerAccum));
    this.showerAccum -= toDrop;
    const usePegs = !!this.onJackpotDrop;
    while (toDrop > 0 && j.showerQueue > 0 && this.disks.length + (this.boardJackpotCount?.() ?? 0) < JP_CAPACITY) {
      if (usePegs) {
        const k = this.showerIdx;
        const normX = ((k * 0.38196601125) % 1);
        const koi = run.marked > 0;
        const val = koi ? 25 : (this.rand() < 0.10 ? 5 : this.rand() < 0.28 ? 3 : 1);
        if (!this.onJackpotDrop!(normX, val)) break;
        if (koi) { run.marked--; run.pending = Math.max(0, run.pending - 1); }
        j.showerQueue--;
        if (j.payoutQueue > 0) {
          j.payoutQueue--;
          run.collect(1);
        }
        this.showerIdx++;
        this.showerActive = j.showerQueue;
        toDrop--;
        continue;
      }
      let placed = false;
      for (let tr = 0; tr < 16; tr++) {
        const k = this.showerIdx + tr * 17;
        // Quasirandom spread across the full wide chute mouth & 4 height bands (zero jamming!).
        const x = ((k * 3.713) % 13.6) - 6.8;
        const z = 0.48 + ((k * 0.6180339887) % 1) * 1.45;
        const y = JP_UPPER_Y + 1.92 + (k % 4) * 0.16;
        if (this.occupied3D(x, y, z, 0.26)) continue;

        const koi = run.marked > 0;
        const val = koi ? 25 : (this.rand() < 0.10 ? 5 : this.rand() < 0.28 ? 3 : 1);
        const c = this.add(x, y, z, 0, val, 1, true, this.rand() * Math.PI * 2, (this.rand() - 0.5) * 0.24, (this.rand() - 0.5) * 0.24);
        // Pure vertical gravity drop with gentle forward clear off the chute lip (no shooting!).
        this.px.px_velocity(
          c.id,
          (this.rand() - 0.5) * 0.30,
          -3.4,
          0.42 + this.rand() * 0.35,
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
        if (this.showerIdx % 5 === 0) this.events.push({ kind: 'chute', x, y, z, value: val });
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
      if (c.id <= 0) continue;
      this.px.px_impulse(c.id, Math.sin(c.id * 2.399) * 0.0042, 0.002, 0.0062);
    }
    if (this.megaBody) {
      this.px.px_impulse(this.megaBody, 0, 0.08, 0.32);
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
    // Overdrive only widens the stroke for the jackpot pour; the sweep rate is derived from the
    // widened range so the shelf keeps exactly JP_UPPER_SPEED at every instant. The easing is kept
    // gentle so the range change never shows up as a speed blip on the tray.
    const targetDrive = q > 0 && !this.holding ? Math.min(1, q / 180) : 0;
    this.drive += (targetDrive - this.drive) * Math.min(1, DT * (q > 0 ? 0.9 : 0.6));
    const minZ = JP_UPPER_MIN_Z + (JP_DRIVE_MIN_Z - JP_UPPER_MIN_Z) * this.drive;
    const maxZ = JP_UPPER_MAX_Z + (JP_DRIVE_MAX_Z - JP_UPPER_MAX_Z) * this.drive;
    // One full stroking cycle spans the widened range at the same JP_UPPER_SPEED cruise.
    const hz = 1 / (2 * this.shelfHalf(minZ, maxZ));
    if (!this.holding) {
      this.phase = (this.phase + DT * hz) % 1;
      this.loadTowers(run);
    }
    this.spawnShower(run);
    this.feed(run);
    this.stepRiseMegaTower();
    this.stepBreakMegaTower();
    const targetFace = this.shelfFace(this.phase, minZ, maxZ);
    this.placeShelf(targetFace);
    this.placeGates(this.gateProgress);
    p.px_step(DT);
    for (let i = 0; i < this.disks.length; i++) this.disks[i].age += DT;
    if (syncPoses) this.readPoses(run);
  }

  private readPoses(run: KoiRun) {
    const p = this.px, a = this.pose;
    p.px_pose(this.shelfId, 0);
    this.upperFace = a[2] + JP_SHELF_LEN / 2 + UPPER_LIP_TOP_LEN;

    if (this.megaBody) {
      p.px_pose(this.megaBody, 0);
      this.megaPose = { x: a[0], y: a[1], z: a[2], qx: a[3], qy: a[4], qz: a[5], qw: a[6] };
      if (this.megaRising) {
        this.syncMegaCoins(0.015 * (1 - this.megaRiseT));
      } else {
        // Unlock pitch/roll as soon as the front overhang starts clearing the retaining lip so gravity tips it!
        if (!this.megaTipped && (a[2] >= MEGA_TIP_Z || a[1] < MEGA_HALF_H - 0.16)) {
          this.megaTipped = true;
          p.px_config(this.megaBody, 0, 0.06, 0.10, 1);
          this.events.push({ kind: 'towerCrack', x: a[0], y: Math.max(0.6, a[1]), z: Math.min(a[2], JP_LOWER_EDGE), value: 25 });
        }
        // Compute tilt of tower's local +Y axis relative to world +Y: dot = 1 - 2*(qx^2 + qz^2).
        const upY = 1 - 2 * (a[3] * a[3] + a[5] * a[5]);
        const tiltRad = Math.acos(Math.max(-1, Math.min(1, upY)));
        let crackJitter = 0;
        if (this.megaTipped) {
          const prevTick = Math.floor(this.crackClock / 0.11);
          this.crackClock += DT;
          if (Math.floor(this.crackClock / 0.11) > prevTick) {
            this.events.push({ kind: 'towerCrack', x: a[0], y: Math.max(0.6, a[1] + 0.5), z: Math.min(a[2], JP_LOWER_EDGE), value: 25 });
          }
          crackJitter = Math.min(0.055, 0.012 + (tiltRad / MEGA_BREAK_TILT) * 0.043);
        }
        this.syncMegaCoins(crackJitter);
        if ((this.megaTipped && (tiltRad >= MEGA_BREAK_TILT || a[1] <= MEGA_HALF_H - 0.18)) || a[2] >= MEGA_SHATTER_Z || a[1] <= -0.3) {
          this.startBreakMegaTower();
        }
      }
    }

    for (let i = this.disks.length - 1; i >= 0; i--) {
      const c = this.disks[i];
      if (c.tower === JP_MEGA_TOWER_ID || c.id <= 0) continue;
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
