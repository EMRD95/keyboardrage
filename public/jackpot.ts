import type { KoiRun } from './koi-engine.js';

// Symbol IDs match slotSheet() in koi-festival-art.ts:
// 0=Seven, 1=Clover, 2=Cherry, 3=BAR, 4=Bell, 5=Diamond
// Each 12-stop strip has identical symbol counts {0:1, 1:2, 2:3, 3:2, 4:2, 5:2}
// in distinct visual orderings. With uniform stops and adjacent-pair or triple
// paylines, exact win probability is 564 / 1728 = 32.64% (~1 win in 3 spins).
export const JACKPOT_STRIPS: readonly (readonly number[])[] = [
  [0, 2, 4, 1, 3, 5, 2, 4, 1, 3, 2, 5],
  [0, 4, 2, 5, 3, 1, 2, 4, 3, 5, 1, 2],
  [0, 3, 2, 1, 4, 2, 5, 3, 2, 4, 5, 1],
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
  if (a === b && b === c) {
    switch (a) {
      case 0: return { kind: 'seven', match: [true, true, true], bank: 120 * m, drops: 0, shower: 76, koi: 3, towers: 2, bigWin: true, label: `777 +${120 * m}` };
      case 1: return { kind: 'clover', match: [true, true, true], bank: 30 * m, drops: 0, shower: 46, koi: 2, towers: 1, bigWin: true, label: `+${30 * m} · 2 KOI` };
      case 5: return { kind: 'diamond', match: [true, true, true], bank: 20 * m, drops: 0, shower: 36, koi: 1, towers: 0, bigWin: true, label: `+${20 * m} · KOI` };
      case 3: return { kind: 'bar', match: [true, true, true], bank: 14 * m, drops: 0, shower: 30, koi: 0, towers: 1, bigWin: true, label: `+${14 * m} · TOWER` };
      case 4: return { kind: 'bell', match: [true, true, true], bank: 10 * m, drops: 10, shower: 38, koi: 0, towers: 0, bigWin: true, label: `+${10 * m} · +10` };
      default: return { kind: 'cherry', match: [true, true, true], bank: 6 * m, drops: 6, shower: 28, koi: 0, towers: 0, bigWin: true, label: `+${6 * m} · +6` };
    }
  }
  const ab = a === b, bc = b === c;
  if (ab || bc) {
    const sym = ab ? a : b;
    const match: [boolean, boolean, boolean] = [ab, true, bc];
    if (sym === 0) return { kind: 'pair-seven', match, bank: 6 * m, drops: 0, shower: 22, koi: 0, towers: 0, bigWin: false, label: `+${6 * m}` };
    if (sym === 1 || sym === 5) return { kind: 'pair-high', match, bank: 4 * m, drops: 0, shower: 16, koi: 0, towers: 0, bigWin: false, label: `+${4 * m}` };
    return { kind: 'pair', match, bank: 3 * m, drops: 0, shower: 12, koi: 0, towers: 0, bigWin: false, label: `+${3 * m}` };
  }
  return { kind: 'miss', match: [false, false, false], bank: 0, drops: 0, shower: 0, koi: 0, towers: 0, bigWin: false, label: '' };
}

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
    this.celebrating = false;
    this.notice = '';
    this.noticeMs = 0;
    this.lastOutcome = undefined;
    this.revision++;
  }
}

export class JackpotSlots {
  // Start on a clean non-matching line: 7 | Bell | Cherry.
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
        // Keep flashing ONLY while celebratory coins are falling (+ brief 0.45s settle grace),
        // capped at 3.8s so it always stops cleanly and never blinks forever!
        const timedOut = this.age >= 2.0 + 3.8;
        if (!pouring || timedOut) {
          this.settleLeft = Math.max(0, this.settleLeft - clamped);
          if (this.settleLeft <= 0 || timedOut) {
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
      if (outcome.bank) r.collect(outcome.bank);
      if (outcome.drops) r.pending += outcome.drops;
      if (outcome.koi) {
        r.marked += outcome.koi;
        r.pending += outcome.koi;
      }
      if (outcome.towers) r.towers += outcome.towers;
      if (r.jackpot) {
        // Cap queued visual shower coins so back-to-back wins stay super snappy.
        r.jackpot.showerQueue = Math.min(90, r.jackpot.showerQueue + outcome.shower);
        r.jackpot.celebrating = true;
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
