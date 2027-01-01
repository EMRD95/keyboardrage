import type { KoiRun } from './koi-engine.js';
import type { JackpotTableSnapshot } from './jackpot-table.js';

export function towerNotch(slot: number, width: number, radius: number) {
  const outside = slot === 0 || slot === 4;
  const wide = Math.max(0, Math.min(1, (width - 360) / 120));
  const narrowInset = .125 + .020 * Math.max(0, Math.min(1, (width - 274) / 60));
  const inset = narrowInset + (.135 - narrowInset) * wide;
  const fraction = slot === 0 ? inset : slot === 4 ? 1 - inset : (slot + .5) / 5;
  // Real disc clearance, calibrated against word launches and the crowded jackpot feed.
  const clearance = outside ? .275 + .07 * wide : slot === 2 ? .21 - .035 * wide : .21 + .01 * wide;
  return { center: fraction * width, halfWidth: radius * (1 + clearance) };
}

export function towerNotchSlot(x: number, left: number, width: number, radius: number) {
  const local = x - left;
  const slot = Math.floor(local / width * 5);
  if (slot < 0 || slot >= 5) return -1;
  const { center, halfWidth } = towerNotch(slot, width, radius);
  return Math.abs(center - local) + radius <= halfWidth ? slot : -1;
}

export function towerNotchCrossing(x0: number, y0: number, x1: number, y1: number, y: number,
  left: number, width: number, radius: number) {
  if (y0 >= y || y1 < y) return -1;
  return towerNotchSlot(x0 + (x1 - x0) * (y - y0) / (y1 - y0), left, width, radius);
}

// Symbol IDs match slotSheet() in koi-festival-art.ts:
// 0=Seven, 1=Clover, 2=Cherry, 3=BAR, 4=Bell, 5=Diamond
// Generous arcade 12-stop strips: identical counts {0:3, 1:1, 2:5, 3:1, 4:1, 5:1}
// on all 3 reels. Under any-pair-or-triple payline:
//   - Any win:      1056 / 1728 = 61.11% (~2 in 3 spins!)
//   - Triple win:    156 / 1728 =  9.03% (~1 in 11 spins!)
//   - 777 jackpot:    27 / 1728 =  1.56% (~1 in 64 spins!)
export const JACKPOT_STRIPS: readonly (readonly number[])[] = [
  [0, 2, 4, 2, 1, 2, 0, 3, 2, 5, 2, 0],
  [2, 0, 2, 3, 2, 0, 5, 1, 2, 4, 2, 0],
  [5, 2, 4, 0, 2, 1, 2, 0, 3, 2, 0, 2],
];

export const JACKPOT_WORD_WEIGHTS: readonly [number, number, number] = [78, 16, 6];
export const JACKPOT_START_BANK = 80;
export const JACKPOT_WORD_COST = 2;

export type StakeTier = { readonly minWpm: number; readonly mult: number; readonly label: string };
export const JACKPOT_TIERS: readonly StakeTier[] = [
  { minWpm: 0, mult: 2, label: '×2' },
  { minWpm: 30, mult: 4, label: '×4' },
  { minWpm: 50, mult: 7, label: '×7' },
  { minWpm: 70, mult: 10, label: '×10' },
  { minWpm: 90, mult: 15, label: '×15' },
  { minWpm: 110, mult: 22, label: '×22' },
  { minWpm: 130, mult: 30, label: '×30' },
  { minWpm: 150, mult: 42, label: '×42' },
  { minWpm: 180, mult: 55, label: '×55' },
];

export function jackpotStake(wpm: number): StakeTier {
  const safe = Number.isFinite(wpm) ? Math.max(0, wpm) : 0;
  let picked = JACKPOT_TIERS[0];
  for (const tier of JACKPOT_TIERS) {
    if (safe >= tier.minWpm) picked = tier;
  }
  return picked;
}

export type JackpotOutcomeKind =
  | 'miss'
  | 'pair'
  | 'pair-high'
  | 'pair-seven'
  | 'cherry'
  | 'bell'
  | 'bar'
  | 'diamond'
  | 'clover'
  | 'seven';

export type JackpotOutcome = {
  kind: JackpotOutcomeKind;
  match: [boolean, boolean, boolean];
  bank: number;
  drops: number;
  shower: number;
  koi: number;
  towers: number;
  bigWin: boolean;
  label: string;
};

export function evaluateJackpotLine(a: number, b: number, c: number, mult: number): JackpotOutcome {
  const m = Math.max(1, Math.round(mult));
  const scale = (base: number) => Math.round(base * m);
  if (a === b && b === c) {
    switch (a) {
      case 0: return { kind: 'seven', match: [true, true, true], bank: scale(150), drops: 0, shower: 120, koi: 4, towers: 2, bigWin: true, label: `777 +${scale(150)}` };
      case 1: return { kind: 'clover', match: [true, true, true], bank: scale(45), drops: 0, shower: 80, koi: 3, towers: 1, bigWin: true, label: `+${scale(45)} · 3 KR` };
      case 5: return { kind: 'diamond', match: [true, true, true], bank: scale(30), drops: 0, shower: 64, koi: 2, towers: 0, bigWin: true, label: `+${scale(30)} · 2 KR` };
      case 3: return { kind: 'bar', match: [true, true, true], bank: scale(22), drops: 0, shower: 54, koi: 1, towers: 1, bigWin: true, label: `+${scale(22)} · KR + TOWER` };
      case 4: return { kind: 'bell', match: [true, true, true], bank: scale(16), drops: 12, shower: 54, koi: 0, towers: 0, bigWin: true, label: `+${scale(16)} · +12` };
      default: return { kind: 'cherry', match: [true, true, true], bank: scale(10), drops: 8, shower: 44, koi: 0, towers: 0, bigWin: true, label: `+${scale(10)} · +8` };
    }
  }
  const ab = a === b, bc = b === c, ac = a === c;
  if (ab || bc || ac) {
    const sym = ab || ac ? a : b;
    const match: [boolean, boolean, boolean] = [ab || ac, ab || bc, ac || bc];
    if (sym === 0) return { kind: 'pair-seven', match, bank: scale(10), drops: 0, shower: 34, koi: 0, towers: 0, bigWin: false, label: `+${scale(10)}` };
    if (sym === 1 || sym === 5) return { kind: 'pair-high', match, bank: scale(6), drops: 0, shower: 26, koi: 0, towers: 0, bigWin: false, label: `+${scale(6)}` };
    return { kind: 'pair', match, bank: scale(4), drops: 0, shower: 20, koi: 0, towers: 0, bigWin: false, label: `+${scale(4)}` };
  }
  return { kind: 'miss', match: [false, false, false], bank: 0, drops: 0, shower: 0, koi: 0, towers: 0, bigWin: false, label: '' };
}

const COINS_STORAGE_KEY = 'kr_coins_v1';
const MACHINE_STORAGE_KEY = 'kr_machine_v6';

export type JackpotMachineSnapshot = {
  v: 1;
  coins: number;
  words: number;
  streak: number;
  pending: number;
  marked: number;
  towers: number;
  spins: number;
  wins: number;
  totalBankWon: number;
  streaks: number;
  showerQueue: number;
  payoutQueue: number;
  activeWpm: number;
  activeMult: number;
  stakeQueue: { wpm: number; mult: number }[];
  history: string[];
  reels: [number, number, number];
  table: JackpotTableSnapshot;
};

export class JackpotState {
  sfx = 0.7;
  readonly wordCost = JACKPOT_WORD_COST;
  private readonly stakeQueue: { wpm: number; mult: number }[] = [];
  activeWpm = 0;
  activeMult = 1;
  spins = 0;
  wins = 0;
  totalBankWon = 0;
  streaks = 0;
  showerQueue = 0;
  // Exact 1-to-1 winning payout queue: every won coin genuinely drops from the top chute
  // as a real PhysX coin and counts UP into r.treasure as it leaves the chute!
  payoutQueue = 0;
  celebrating = false;
  lastOutcome?: JackpotOutcome;
  notice = '';
  noticeMs = 0;
  readonly history: string[] = [];
  revision = 0;

  constructor(private store?: Pick<Storage, 'getItem' | 'setItem'>) {
    try {
      const raw = store?.getItem('kr_lantern_sfx');
      if (raw !== null && raw !== undefined) {
        const v = Number(raw);
        if (Number.isFinite(v)) this.sfx = Math.min(1, Math.max(0, v)) / 100;
      }
    } catch { /* Defaults stay active if storage is blocked. */ }
  }

  loadCoins(fallback = JACKPOT_START_BANK) {
    try {
      const raw = this.store?.getItem(COINS_STORAGE_KEY);
      if (raw !== null && raw !== undefined) {
        const n = Number(raw);
        if (Number.isFinite(n) && n >= 0) return Math.floor(n);
      }
    } catch { /* Ignore blocked storage. */ }
    return fallback;
  }

  saveCoins(amount: number) {
    const clean = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
    try { this.store?.setItem(COINS_STORAGE_KEY, String(clean)); } catch { /* Ignore. */ }
  }

  loadMachineSnapshot(): JackpotMachineSnapshot | undefined {
    try {
      const raw = this.store?.getItem(MACHINE_STORAGE_KEY);
      if (!raw) return undefined;
      const snap = JSON.parse(raw) as Partial<JackpotMachineSnapshot>;
      if (!snap || snap.v !== 1 || !snap.table || snap.table.v !== 1 || !Array.isArray(snap.table.disks)) return undefined;
      if (!Number.isFinite(snap.coins) || (snap.coins as number) < 0) return undefined;
      return snap as JackpotMachineSnapshot;
    } catch {
      return undefined;
    }
  }

  saveMachineSnapshot(r: KoiRun, table: JackpotTableSnapshot, reels: [number, number, number]) {
    const cleanCoins = Math.max(0, Math.floor(Number.isFinite(r.treasure) ? r.treasure : 0));
    const snap: JackpotMachineSnapshot = {
      v: 1,
      coins: cleanCoins,
      words: Math.max(0, Math.floor(r.words || 0)),
      streak: Math.max(0, Math.floor(r.streak || 0)),
      pending: Math.max(0, Math.floor(r.pending || 0)),
      marked: Math.max(0, Math.floor(r.marked || 0)),
      towers: Math.max(0, Math.floor(r.towers || 0)),
      spins: Math.max(0, Math.floor(r.spins || 0)),
      wins: Math.max(0, Math.floor(this.wins || 0)),
      totalBankWon: Math.max(0, Math.floor(this.totalBankWon || 0)),
      streaks: Math.max(0, Math.floor(this.streaks || 0)),
      showerQueue: Math.max(0, Math.floor(this.showerQueue || 0)),
      payoutQueue: Math.max(0, Math.floor(this.payoutQueue || 0)),
      activeWpm: Math.max(0, Math.floor(this.activeWpm || 0)),
      activeMult: Math.max(1, Math.floor(this.activeMult || 1)),
      stakeQueue: this.stakeQueue.slice(0, 8),
      history: this.history.slice(0, 6),
      reels: [reels[0] || 0, reels[1] || 0, reels[2] || 0],
      table,
    };
    try {
      this.store?.setItem(MACHINE_STORAGE_KEY, JSON.stringify(snap));
      this.store?.setItem(COINS_STORAGE_KEY, String(cleanCoins));
    } catch { /* Ignore quota/blocked storage. */ }
  }

  restoreState(snap: JackpotMachineSnapshot, r: KoiRun) {
    r.treasure = Math.max(0, Math.floor(snap.coins || 0));
    r.words = Math.max(0, Math.floor(snap.words || 0));
    r.streak = Math.max(0, Math.floor(snap.streak || 0));
    r.pending = Math.max(0, Math.floor(snap.pending || 0));
    r.marked = Math.max(0, Math.floor(snap.marked || 0));
    r.towers = Math.max(0, Math.floor(snap.towers || 0));
    r.spins = Math.max(0, Math.floor(snap.spins || 0));
    this.wins = Math.max(0, Math.floor(snap.wins || 0));
    this.totalBankWon = Math.max(0, Math.floor(snap.totalBankWon || 0));
    this.streaks = Math.max(0, Math.floor(snap.streaks || 0));
    this.showerQueue = Math.max(0, Math.floor(snap.showerQueue || 0));
    this.payoutQueue = Math.max(0, Math.floor(snap.payoutQueue || 0));
    this.activeWpm = Math.max(0, Math.floor(snap.activeWpm || 0));
    this.activeMult = Math.max(1, Math.floor(snap.activeMult || 1));
    this.stakeQueue.length = 0;
    if (Array.isArray(snap.stakeQueue)) {
      for (const s of snap.stakeQueue.slice(0, 8)) {
        if (s && Number.isFinite(s.wpm) && Number.isFinite(s.mult)) this.stakeQueue.push({ wpm: s.wpm, mult: Math.max(1, s.mult) });
      }
    }
    this.history.length = 0;
    if (Array.isArray(snap.history)) {
      for (const h of snap.history.slice(0, 6)) if (typeof h === 'string') this.history.push(h);
    }
    this.revision++;
  }

  flushPayout(r: KoiRun) {
    if (this.payoutQueue > 0) {
      r.collect(this.payoutQueue);
      this.payoutQueue = 0;
    }
    this.showerQueue = 0;
    this.saveCoins(r.treasure);
  }

  setSfx(v: number) {
    this.sfx = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
    try { this.store?.setItem('kr_lantern_sfx', String(Math.round(this.sfx * 100))); } catch { /* Session only. */ }
    try { window.dispatchEvent(new CustomEvent('kr-lantern-audio', { detail: { sfx: this.sfx } })); } catch { /* Node. */ }
  }

  queueStreak(wpm: number): StakeTier {
    const stake = jackpotStake(wpm);
    this.streaks++;
    this.stakeQueue.push({ wpm, mult: stake.mult });
    this.show(`${wpm} WPM · ${stake.label}`);
    return stake;
  }

  consumeStake() {
    const next = this.stakeQueue.shift();
    if (next) {
      this.activeWpm = next.wpm;
      this.activeMult = next.mult;
    }
    return this.activeMult;
  }

  recordOutcome(outcome: JackpotOutcome, mult: number) {
    this.spins++;
    this.lastOutcome = outcome;
    if (outcome.kind !== 'miss') {
      this.wins++;
      this.totalBankWon += outcome.bank;
      this.show(`×${mult} → ${outcome.label}`);
    } else {
      this.show(`×${mult} · —`);
    }
  }

  private show(msg: string) {
    this.notice = msg;
    this.noticeMs = 2600;
    this.history.unshift(msg);
    if (this.history.length > 6) this.history.pop();
    this.revision++;
  }

  tick(ms: number) {
    if (this.noticeMs > 0 && (this.noticeMs = Math.max(0, this.noticeMs - ms)) === 0) {
      this.notice = '';
    }
  }

  reset() {
    this.stakeQueue.length = 0;
    this.activeWpm = 0;
    this.activeMult = 1;
    this.showerQueue = 0;
    this.payoutQueue = 0;
    this.celebrating = false;
    this.notice = '';
    this.noticeMs = 0;
    this.lastOutcome = undefined;
    this.revision++;
  }
}

export class JackpotSlots {
  // Start on a clean non-matching line: 7 | Clover | Bell.
  position = [0, 7, 2];
  velocity = [0, 0, 0];
  match: [boolean, boolean, boolean] = [false, false, false];
  stopped = 3;
  busy = false;
  resolved = 0;
  bounces = 0;
  winId = 0;
  bigWinId = 0;
  missId = 0;
  result = '';
  winFlash = 0;
  celebrating = false;
  lastMult = 1;
  private from = [0, 0, 0];
  private travel = [0, 0, 0];
  private stops = [0, 0, 0];
  private age = 0;
  private settleLeft = 0;
  private speed = 1;
  private readonly durations = [0.95, 1.45, 2.0];

  constructor(private random: () => number = Math.random) {}

  get line(): [number, number, number] {
    return [
      JACKPOT_STRIPS[0][((Math.round(this.position[0]) % 12) + 12) % 12],
      JACKPOT_STRIPS[1][((Math.round(this.position[1]) % 12) + 12) % 12],
      JACKPOT_STRIPS[2][((Math.round(this.position[2]) % 12) + 12) % 12],
    ];
  }

  start(r: KoiRun) {
    if (this.busy || !r.spins) return false;
    this.speed = Math.min(2.6, 1 + (r.spins - 1) * 0.4);
    this.lastMult = r.jackpot ? r.jackpot.consumeStake() : jackpotStake(r.pace.wpm).mult;
    this.busy = true;
    this.stopped = 0;
    this.result = '';
    this.match = [false, false, false];
    this.winFlash = 0;
    this.celebrating = false;
    this.settleLeft = 0;
    this.age = 0;
    r.spins--;
    for (let i = 0; i < 3; i++) {
      this.from[i] = this.position[i];
      const stop = Math.min(11, Math.max(0, Math.floor(this.random() * 12)));
      this.stops[i] = stop;
      const baseTurns = 24 + i * 12;
      const delta = (stop - Math.round(this.from[i]) + 120) % 12;
      this.travel[i] = baseTurns + delta + (Math.round(this.from[i]) - this.from[i]);
    }
    return true;
  }

  update(dt: number, r: KoiRun) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    const clamped = Math.min(0.067, dt);
    if (!this.busy && !this.start(r)) {
      this.velocity[0] = this.velocity[1] = this.velocity[2] = 0;
      this.winFlash = Math.max(0, this.winFlash - clamped * 2.4);
      this.celebrating = false;
      if (r.jackpot) r.jackpot.celebrating = false;
      return;
    }
    this.age += clamped * this.speed;
    if (this.stopped === 3) {
      this.velocity[0] = this.velocity[1] = this.velocity[2] = 0;
      const pouring = (r.jackpot?.showerQueue ?? 0) > 0;
      if (this.celebrating) {
        // Keep celebrating while won coins drop from the top chute (small/medium wins end right
        // after their last real coin drops; huge 1,500+ pours calm the flash after 4.5s while the
        // real PhysX coins continue streaming peacefully down both decks!).
        const flashDone = this.age >= 2.0 + 4.5;
        if (!pouring || flashDone) {
          this.settleLeft = Math.max(0, this.settleLeft - clamped);
          if (this.settleLeft <= 0 || flashDone) {
            if (!pouring && r.jackpot && r.jackpot.payoutQueue > 0) {
              r.jackpot.flushPayout(r);
            }
            this.celebrating = false;
            this.match = [false, false, false];
            if (r.jackpot) r.jackpot.celebrating = false;
          }
        }
        this.winFlash = this.celebrating ? Math.min(1, this.winFlash + clamped * 4) : Math.max(0, this.winFlash - clamped * 2.8);
        if (!this.celebrating && this.winFlash <= 0.01) {
          this.winFlash = 0;
          this.busy = false;
        }
      } else {
        this.winFlash = Math.max(0, this.winFlash - clamped * 3.0);
        if (this.age >= 2.0 + 0.72 && this.winFlash <= 0.01) {
          this.match = [false, false, false];
          this.busy = false;
        }
      }
      return;
    }
    for (let i = this.stopped; i < 3; i++) {
      const dur = this.durations[i];
      const rawT = this.age / dur;
      if (rawT >= 1) {
        this.position[i] = this.stops[i];
        this.velocity[i] = 0;
        this.stopped++;
        this.bounces++;
      } else {
        // Cubic ease-out with a subtle mechanical settle at the end.
        const u = 1 - rawT;
        const ease = 1 - u * u * u;
        const settle = rawT > 0.88 ? Math.sin(((rawT - 0.88) / 0.12) * Math.PI) * 0.08 * (1 - rawT) * 8 : 0;
        this.position[i] = (((this.from[i] + this.travel[i] * ease + settle) % 12) + 12) % 12;
        this.velocity[i] = (this.travel[i] * 3 * u * u) / dur * this.speed;
      }
    }
    if (this.stopped < 3) return;
    const [a, b, c] = this.line;
    const outcome = evaluateJackpotLine(a, b, c, this.lastMult);
    this.match = outcome.match;
    this.result = outcome.label || 'NO MATCH';
    if (outcome.kind !== 'miss') {
      if (outcome.drops) r.pending += outcome.drops;
      if (outcome.koi) {
        r.marked += outcome.koi;
        r.pending += outcome.koi;
      }
      if (outcome.towers) r.towers += outcome.towers;
      if (r.jackpot) {
        // Queue ALL won coins (e.g. full 1,500!) as real PhysX drops falling vertically
        // from the top chute onto the upper deck and traveling down the real two-deck route!
        if (outcome.bank) {
          r.jackpot.payoutQueue += outcome.bank;
          r.jackpot.showerQueue += outcome.bank;
        }
        r.jackpot.celebrating = true;
      } else if (outcome.bank) {
        r.collect(outcome.bank);
      }
      this.celebrating = true;
      this.settleLeft = outcome.bigWin ? 0.65 : 0.45;
      this.winFlash = outcome.bigWin ? 1.0 : 0.78;
      this.winId++;
      if (outcome.bigWin) this.bigWinId++;
    } else {
      this.missId++;
    }
    this.resolved++;
    r.jackpot?.recordOutcome(outcome, this.lastMult);
  }
}
