export type ArcadeSymbol = 'bolt' | 'star' | 'gem';
export interface ArcadeWord { rare: boolean; symbol: ArcadeSymbol }
export interface ArcadeSnapshot {
  score: number; combo: number; bestCombo: number; heat: number;
  feverRemainingMs: number; fever: boolean; multiplier: number;
  slots: ArcadeSymbol[]; words: number; rareWords: number; lastReward: string;
}
export interface ArcadeResult {
  points: number; feverStarted: boolean; matched: boolean; rare: boolean; label: string;
}

/** Pure local-play state: elapsed time is supplied exclusively through tick. */
export class ArcadeEngine {
  private state!: ArcadeSnapshot;
  constructor(private readonly random: () => number = Math.random) { this.reset(); }
  reset(): void {
    this.state = { score: 0, combo: 0, bestCombo: 0, heat: 0, feverRemainingMs: 0,
      fever: false, multiplier: 1, slots: [], words: 0, rareWords: 0, lastReward: '' };
  }
  createWord(): ArcadeWord {
    const rare = this.random() < 0.15;
    const symbols: ArcadeSymbol[] = ['bolt', 'star', 'gem'];
    return { rare, symbol: symbols[Math.floor(this.random() * 3)] };
  }
  completeWord(word: ArcadeWord, clean: boolean): ArcadeResult {
    const s = this.state;
    s.words++;
    if (word.rare) s.rareWords++;
    if (s.slots.length === 3) s.slots = [];
    let heatGain = 0;
    if (clean) {
      s.combo++;
      s.bestCombo = Math.max(s.bestCombo, s.combo);
      heatGain = 10;
      s.slots.push(word.symbol);
    } else {
      // typo() already applies error heat loss; completion must not charge it twice.
      s.combo = 0;
    }
    s.multiplier = this.multiplier();
    const basePoints = 10 * s.multiplier;
    let points = basePoints;
    const labels: string[] = [];
    let matched = false;
    if (clean && word.rare) { points += 50; heatGain += 20; labels.push('Rare +50'); }
    if (clean && s.slots.length === 3) {
      const distinct = new Set(s.slots).size;
      const bonus = distinct === 1 ? 100 : distinct === 2 ? 20 : 5;
      heatGain += distinct === 1 ? 25 : distinct === 2 ? 10 : 0;
      matched = distinct < 3;
      labels.push(`${distinct === 1 ? 'Triple' : distinct === 2 ? 'Pair' : 'Mixed'} [${s.slots.join(' / ')}] +${bonus}`);
      points += bonus;
    }
    let feverStarted = false;
    if (!s.fever) {
      s.heat = Math.min(100, s.heat + heatGain);
      if (s.heat === 100) {
        s.fever = true;
        s.feverRemainingMs = 8000;
        s.heat = 0;
        feverStarted = true;
        labels.push('Fever started');
      }
    }
    s.multiplier = this.multiplier();
    s.score += points;
    s.lastReward = [`Word +${basePoints}`, ...labels].join(' · ');
    return { points, feverStarted, matched, rare: word.rare, label: s.lastReward };
  }
  typo(): void {
    this.state.combo = 0;
    this.state.multiplier = this.multiplier();
    this.state.heat = Math.max(0, this.state.heat - 15);
  }
  tick(deltaMs: number): void {
    if (!Number.isFinite(deltaMs)) throw new RangeError('deltaMs must be finite');
    const s = this.state;
    if (!s.fever) return;
    s.feverRemainingMs = Math.max(0, s.feverRemainingMs - Math.max(0, deltaMs));
    if (s.feverRemainingMs === 0) {
      s.fever = false;
      s.heat = 0;
      s.multiplier = this.multiplier();
    }
  }
  private multiplier(): number {
    const combo = this.state.combo;
    return (combo >= 10 ? 3 : combo >= 5 ? 2 : 1) * (this.state.fever ? 3 : 1);
  }
  snapshot(): ArcadeSnapshot { return { ...this.state, slots: [...this.state.slots] }; }
}
