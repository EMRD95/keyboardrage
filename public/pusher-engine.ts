export type Tier = 'common' | 'silver' | 'gold';
export type RankedWord = { text: string; rank: number; tier: Tier };
export type Reward = { earned: number; bonus: boolean; freeDrops: number; mechanism: 'claw' | 'spin' | null; label: string; slots: string[]; burstTier: 'silver' | 'gold' | null };
export type Snapshot = {
  wallet: number; cleanProgress: number; silverProgress: number; goldProgress: number; words: number;
  cleanWords: number; totalCollected: number; totalSpent: number; bonusCount: number;
  lastRefill: number; slots: string[]; lastEvent: string;
};

export type PusherPolicy = { commonWords: number; weights: Record<Tier, number> };
export const DELUXE_PUSHER_POLICY: PusherPolicy = { commonWords: 1, weights: { common: .60, silver: .28, gold: .12 } };
const CLASSIC_PUSHER_POLICY: PusherPolicy = { commonWords: 3, weights: { common: .86, silver: .12, gold: .02 } };

/** Local-only prototype economy. The local daily clock is not secure. */
export class PusherEngine {
  private state: Snapshot;
  constructor(private random: () => number = Math.random, saved?: unknown, now: number = Date.now(), private readonly policy: PusherPolicy = CLASSIC_PUSHER_POLICY) {
    PusherEngine.validateTime(now);
    this.state = { wallet: 30, cleanProgress: 0, silverProgress: 0, goldProgress: 0, words: 0, cleanWords: 0,
      totalCollected: 0, totalSpent: 0, bonusCount: 0, lastRefill: Math.max(0, Math.floor(now)), slots: [],
      lastEvent: 'Local-clock prototype; no real money.' };
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      const data = saved as Record<string, unknown>;
      if (data.version !== 1) return;
      const integer = (key: string, max: number, fallback = 0): number =>
        typeof data[key] === 'number' && Number.isFinite(data[key])
          ? Math.max(0, Math.min(max, Math.floor(data[key] as number))) : fallback;
      this.state.wallet = integer('wallet', 100000, 30);
      this.state.cleanProgress = integer('cleanProgress', this.policy.commonWords - 1);
      this.state.silverProgress = integer('silverProgress', 2);
      this.state.goldProgress = integer('goldProgress', 2);
      this.state.words = integer('words', 1000000000);
      this.state.cleanWords = integer('cleanWords', this.state.words);
      this.state.bonusCount = integer('bonusCount', this.state.cleanWords);
      this.state.totalCollected = integer('totalCollected', 1000000000);
      this.state.totalSpent = integer('totalSpent', 1000000000);
      this.state.lastRefill = integer('lastRefill', Number.MAX_SAFE_INTEGER, now);
      if (Array.isArray(data.slots) && data.slots.length === 3 && data.slots.every(s => ['bolt', 'star', 'gem'].includes(s))) {
        this.state.slots = [...data.slots];
      }
      // Labels are inert display text, never markup. Only our own alphabet is persisted.
      if (typeof data.lastEvent === 'string' && /^[a-zA-Z0-9 :;+(),.\-]{1,160}$/.test(data.lastEvent)) {
        this.state.lastEvent = data.lastEvent;
      }
    }
  }
  pickWord(words: string[]): RankedWord {
    if (!Array.isArray(words)) throw new TypeError('Invalid dictionary');
    const pools: Record<Tier, RankedWord[]> = { common: [], silver: [], gold: [] };
    words.slice(0, 10000).forEach((row, i) => {
      if (typeof row !== 'string' || !row.trim()) return;
      const tier: Tier = i < 200 ? 'common' : i < 1000 ? 'silver' : 'gold';
      pools[tier].push({ text: row.trim(), rank: i + 1, tier });
    });
    const bands = (['common', 'silver', 'gold'] as Tier[]).filter(t => pools[t].length);
    if (!bands.length) throw new RangeError('Dictionary has no usable ranked words');
    const weights = this.policy.weights;
    let draw = this.draw() * bands.reduce((sum, t) => sum + weights[t], 0);
    let tier = bands[bands.length - 1];
    for (const band of bands) {
      if (draw < weights[band]) { tier = band; break; }
      draw -= weights[band];
    }
    const pool = pools[tier];
    return { ...pool[Math.floor(this.draw() * pool.length)] };
  }
  completeWord(tier: Tier, clean: boolean): Reward {
    if (!['common', 'silver', 'gold'].includes(tier)) throw new RangeError('Invalid tier');
    if (typeof clean !== 'boolean') throw new TypeError('Invalid clean flag');
    this.state.words = Math.min(1000000000, this.state.words + 1);
    let earned = 0;
    if (clean) {
      this.state.cleanWords = Math.min(1000000000, this.state.cleanWords + 1);
      if (tier === 'common') {
        this.state.cleanProgress++;
        if (this.state.cleanProgress === this.policy.commonWords) { earned++; this.state.cleanProgress = 0; }
      }
      if (tier === 'silver') this.state.silverProgress++;
      if (tier === 'gold') this.state.goldProgress++;
    }
    earned = this.credit(earned);
    const burstTier = clean && this.state.silverProgress === 3 ? 'silver'
      : clean && this.state.goldProgress === 3 ? 'gold' : null;
    const bonus = burstTier !== null;
    const freeDrops = 0;
    const mechanism = burstTier === 'silver' ? 'claw' : burstTier === 'gold' ? 'spin' : null;
    const slots: string[] = [];
    this.state.lastEvent = clean ? `Clean word: +${earned} coins` : 'Word completed; no clean reward';
    if (bonus) {
      if (this.state.silverProgress === 3) this.state.silverProgress = 0;
      if (this.state.goldProgress === 3) this.state.goldProgress = 0;

      this.state.bonusCount = Math.min(1000000000, this.state.bonusCount + 1);
      this.state.slots = [...slots];
      this.state.lastEvent = burstTier === 'silver' ? 'Silver bonus: claw queued' : 'Gold bonus: spin queued';
    }
    return { earned, bonus, freeDrops, mechanism, label: this.state.lastEvent, slots, burstTier };
  }
  /** Intentional gameplay changes reset streaks, never the wallet or statistics. */
  resetProgress(): void {
    this.state.cleanProgress = 0;
    this.state.silverProgress = 0;
    this.state.goldProgress = 0;
  }
  typo(): void {
    // Failed words never erase rare words already completed without errors.
    this.state.cleanProgress = 0;
    this.state.lastEvent = 'Typo: normal streak reset; silver and gold progress kept';
  }
  private static validateTime(now: number): void {
    if (!Number.isFinite(now) || Math.abs(now) > Number.MAX_SAFE_INTEGER) throw new RangeError('Time must be a finite safe number');
  }
  private draw(): number {
    const value = this.random();
    if (!Number.isFinite(value) || value < 0 || value >= 1) throw new RangeError('Random must return a finite number in [0, 1)');
    return value;
  }
  private credit(count: number): number {
    const credited = Math.min(count, 100000 - this.state.wallet);
    this.state.wallet += credited;
    return credited;
  }
  spendCoin(): boolean {
    if (this.state.wallet === 0) return false;
    this.state.wallet--;
    this.state.totalSpent = Math.min(1000000000, this.state.totalSpent + 1);
    this.state.lastEvent = 'Coin dropped';
    return true;
  }
  collectCoins(count: number): void {
    if (!Number.isInteger(count) || count <= 0 || count > 100000) throw new RangeError('Invalid coin count');
    this.credit(count);
    this.state.totalCollected = Math.min(1000000000, this.state.totalCollected + count);
    this.state.lastEvent = `Collected ${count} pieces`;
  }
  refill(now: number): number {
    PusherEngine.validateTime(now);
    const periods = Math.floor((now - this.state.lastRefill) / 86400000);
    if (periods < 1) return 0;
    this.state.lastRefill += periods * 86400000;
    const earned = this.credit(Math.min(3, periods) * 20);
    this.state.lastEvent = `Local-clock prototype refill: +${earned} coins (clock is not secure)`;
    return earned;
  }
  /** Clamp speed to 10..240 WPM, length to 1..40; base 1.2..30 seconds, then tier time. */
  static fallDurationMs(tier: Tier, wpm: number, charCount: number): number {
    if (!['common', 'silver', 'gold'].includes(tier)) throw new RangeError('Invalid tier');
    if (!Number.isFinite(wpm) || !Number.isFinite(charCount)) throw new RangeError('Speed and length must be finite numbers');
    const speed = Math.max(10, Math.min(240, wpm));
    const length = Math.max(1, Math.min(40, charCount));
    const base = Math.max(1200, Math.min(30000, 1500 + length * 12000 / speed));
    return base * ({ common: 1, silver: 1.35, gold: 1.75 }[tier]);
  }
  serialize(): Snapshot & { version: 1 } { return { version: 1, ...this.snapshot() }; }
  snapshot(): Snapshot { return { ...this.state, slots: [...this.state.slots] }; }
}
