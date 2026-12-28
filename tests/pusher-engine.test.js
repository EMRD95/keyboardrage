const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
async function engine(random = () => 0, saved, now = 0) {
  const source = fs.readFileSync(path.join(__dirname, '../public/pusher-engine.ts'), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2020, target: ts.ScriptTarget.ES2020 } }).outputText;
  const { PusherEngine } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
  return new PusherEngine(random, saved, now);
}
test('three clean common words alone mint a coin, while tier progress survives errors', async () => {
  const e = await engine();
  e.completeWord('common', true); e.completeWord('common', true);
  e.completeWord('silver', true); e.completeWord('gold', true);
  assert.equal(e.snapshot().cleanProgress, 2, 'rare words do not advance the normal-word meter');
  assert.equal(e.completeWord('common', true).earned, 1);
  assert.equal(e.snapshot().cleanProgress, 0);
  e.completeWord('silver', true); e.completeWord('gold', true);
  e.completeWord('common', true); e.typo(); e.typo();
  assert.equal(e.snapshot().cleanProgress, 0, 'an error still breaks the normal clean streak');
  assert.equal(e.snapshot().silverProgress, 2); assert.equal(e.snapshot().goldProgress, 2);
  for (const tier of ['silver', 'gold']) {
    assert.equal(e.completeWord(tier, false).freeDrops, 0, 'a fully entered but dirty word does not qualify');
    assert.equal(e.snapshot()[`${tier}Progress`], 2, 'dirty completion preserves previously earned progress');
  }
  assert.equal(e.completeWord('silver', true).mechanism, 'claw');
  assert.equal(e.completeWord('gold', true).mechanism, 'spin');
});
test('rank bands use exact RNG boundaries and original dictionary indices', async () => {
  const words = Array.from({ length: 10001 }, (_, i) => ` w${i + 1} `);
  const draws = [0, 0, .859999, .999999, .86, 0, .979999, .999999, .98, 0, .999999, .999999];
  const e = await engine(() => draws.shift());
  for (const [rank, tier] of [[1, 'common'], [200, 'common'], [201, 'silver'], [1000, 'silver'], [1001, 'gold'], [10000, 'gold']]) {
    assert.deepEqual(e.pickWord(words), { text: `w${rank}`, rank, tier });
  }
});
test('short and sparse dictionaries renormalize only available bands without losing rank', async () => {
  const short = await engine(() => .99);
  assert.deepEqual(short.pickWord([' ', ' only ']), { text: 'only', rank: 2, tier: 'common' });
  const sparse = Array(1001).fill(''); sparse[200] = 'silver'; sparse[1000] = 'gold';
  const draws = [.857142, 0, .857143, 0];
  const e = await engine(() => draws.shift());
  assert.equal(e.pickWord(sparse).tier, 'silver');
  assert.deepEqual(e.pickWord(sparse), { text: 'gold', rank: 1001, tier: 'gold' });
  assert.throws(() => e.pickWord(['', '  ']), /dictionary/i);
});
test('three clean normal completions mint one coin; dirty completions never award progress', async () => {
  const e = await engine();
  for (let i = 0; i < 2; i++) assert.equal(e.completeWord('common', true).earned, 0);
  assert.equal(e.snapshot().cleanProgress, 2);
  e.typo(); assert.equal(e.completeWord('common', false).earned, 0);
  assert.equal(e.snapshot().cleanProgress, 0);
  for (let i = 0; i < 2; i++) assert.equal(e.completeWord('common', true).earned, 0);
  assert.equal(e.completeWord('common', true).earned, 1);
  assert.equal(e.snapshot().cleanProgress, 0); assert.equal(e.snapshot().wallet, 31);
});
test('third clean silver queues a claw across common words without RNG or bonus wallet credits', async () => {
  let calls = 0;
  const e = await engine(() => { calls++; return 0; });
  for (let cycle = 0; cycle < 2; cycle++) {
    for (let i = 0; i < 2; i++) {
      const reward = e.completeWord('silver', true);
      assert.equal(reward.earned, 0);
      assert.equal(reward.bonus, false);
      assert.equal(reward.burstTier, null);
      assert.equal(reward.freeDrops, 0);
      assert.deepEqual(reward.slots, []);
      assert.equal(e.snapshot().silverProgress, i + 1);
      const common = e.completeWord('common', true);
      assert.equal(common.bonus, false);
      assert.equal(e.snapshot().silverProgress, i + 1);
    }
    const before = e.snapshot().wallet;
    const r = e.completeWord('silver', true);
    assert.deepEqual(r, { earned: 0, bonus: true, freeDrops: 0, mechanism: 'claw', burstTier: 'silver',
      label: 'Silver bonus: claw queued', slots: [] });
    assert.equal(e.snapshot().wallet, before + r.earned);
    assert.equal(e.snapshot().silverProgress, 0);
    assert.equal(e.snapshot().cleanProgress, ((cycle + 1) * 2) % 3);
    assert.equal(e.snapshot().bonusCount, cycle + 1);
    r.slots.push('gem'); assert.deepEqual(e.snapshot().slots, []);
  }
  assert.equal(calls, 0);
  assert.equal(e.snapshot().wallet, 31);
});
test('third clean gold queues a spin across common words without RNG or bonus wallet credits', async () => {
  const e = await engine(() => { throw new Error('Rewards must not consume RNG'); });
  for (let cycle = 0; cycle < 2; cycle++) {
    for (let i = 0; i < 2; i++) {
      const reward = e.completeWord('gold', true);
      assert.deepEqual(reward, { earned: 0, bonus: false, freeDrops: 0, mechanism: null, burstTier: null,
        label: 'Clean word: +0 coins', slots: [] });
      assert.equal(e.snapshot().goldProgress, i + 1);
      e.completeWord('common', true);
      assert.equal(e.snapshot().goldProgress, i + 1);
    }
    const before = e.snapshot().wallet;
    const reward = e.completeWord('gold', true);
    assert.deepEqual(reward, { earned: 0, bonus: true, freeDrops: 0, mechanism: 'spin', burstTier: 'gold',
      label: 'Gold bonus: spin queued', slots: [] });
    assert.equal(e.snapshot().wallet, before + reward.earned);
    assert.equal(e.snapshot().goldProgress, 0);
    assert.equal(e.snapshot().bonusCount, cycle + 1);
  }
  assert.equal(e.snapshot().wallet, 31);
});
test('silver and gold thresholds reset independently and dirty completions leave all progress unchanged', async () => {
  const e = await engine(() => { throw new Error('Rewards must not consume RNG'); });
  for (const tier of ['silver', 'gold', 'silver', 'gold']) e.completeWord(tier, true);
  assert.equal(e.snapshot().silverProgress, 2);
  assert.equal(e.snapshot().goldProgress, 2);
  assert.equal(e.snapshot().cleanProgress, 0);
  for (const tier of ['common', 'silver', 'gold']) {
    const before = e.snapshot();
    assert.deepEqual(e.completeWord(tier, false), { earned: 0, bonus: false, freeDrops: 0, mechanism: null,
      burstTier: null, label: 'Word completed; no clean reward', slots: [] });
    assert.deepEqual(e.snapshot(), { ...before, words: before.words + 1,
      lastEvent: 'Word completed; no clean reward' });
  }
  assert.equal(e.completeWord('silver', true).mechanism, 'claw');
  assert.equal(e.snapshot().silverProgress, 0);
  assert.equal(e.snapshot().goldProgress, 2);
  assert.equal(e.completeWord('gold', true).mechanism, 'spin');
  assert.equal(e.snapshot().silverProgress, 0);
  assert.equal(e.snapshot().goldProgress, 0);
  assert.equal(e.snapshot().bonusCount, 2);
  e.completeWord('silver', true); e.completeWord('silver', true);
  for (let i = 0; i < 3; i++) e.completeWord('gold', true);
  assert.equal(e.snapshot().silverProgress, 2);
  assert.equal(e.snapshot().goldProgress, 0);
  assert.equal(e.snapshot().bonusCount, 3);
});
test('typo resets only normal progress and preserves silver and gold successes', async () => {
  const e = await engine();
  e.completeWord('common', true);
  e.completeWord('silver', true); e.completeWord('gold', true);
  e.completeWord('silver', true); e.completeWord('gold', true);
  const before = e.snapshot();
  e.typo();
  assert.deepEqual(e.snapshot(), { ...before, cleanProgress: 0,
    lastEvent: 'Typo: normal streak reset; silver and gold progress kept' });
  for (const tier of ['silver', 'gold']) {
    assert.equal(e.completeWord(tier, false).bonus, false);
    assert.equal(e.completeWord(tier, true).bonus, true);
  }
  assert.equal(e.snapshot().silverProgress, 0);
  assert.equal(e.snapshot().goldProgress, 0);
});
test('resetProgress clears only the three counters for intentional gameplay changes', async () => {
  const e = await engine();
  for (let i = 0; i < 3; i++) e.completeWord('gold', true);
  e.completeWord('silver', true); e.completeWord('gold', true); e.completeWord('common', true);
  assert.equal(e.snapshot().bonusCount, 1);
  e.spendCoin(); e.collectCoins(3); e.refill(86400000);
  const before = e.snapshot();
  assert.equal(e.resetProgress(), undefined);
  assert.deepEqual(e.snapshot(), { ...before, cleanProgress: 0, silverProgress: 0, goldProgress: 0 });
  e.resetProgress();
  assert.deepEqual(e.snapshot(), { ...before, cleanProgress: 0, silverProgress: 0, goldProgress: 0 });
});
test('spending never overdraws and collected pieces credit bounded positive integers', async () => {
  const e = await engine();
  for (let i = 0; i < 30; i++) assert.equal(e.spendCoin(), true);
  assert.equal(e.spendCoin(), false); assert.equal(e.snapshot().wallet, 0);
  assert.equal(e.snapshot().totalSpent, 30);
  for (const bad of [0, -1, .5, NaN, Infinity, '2', 100001]) assert.throws(() => e.collectCoins(bad), /count/i);
  e.collectCoins(100000); e.collectCoins(1);
  assert.equal(e.snapshot().wallet, 100000); assert.equal(e.snapshot().totalCollected, 100001);
  assert.equal(e.completeWord('gold', true).earned, 0);
  assert.equal(e.snapshot().wallet, 100000);
});
test('daily refill grants complete periods once, caps catchup at three and advances all elapsed periods', async () => {
  const day = 86400000;
  const e = await engine();
  assert.equal(e.refill(day - 1), 0); assert.equal(e.refill(-1), 0);
  assert.equal(e.refill(day), 20); assert.equal(e.refill(day), 0);
  assert.equal(e.refill(11 * day + 123), 60);
  assert.equal(e.snapshot().lastRefill, 11 * day);
  assert.equal(e.refill(11 * day + 123), 0);
  assert.equal(e.refill(12 * day), 20);
  e.collectCoins(100000);
  assert.equal(e.refill(13 * day), 0);
  assert.equal(e.snapshot().lastRefill, 13 * day);
  e.spendCoin(); assert.equal(e.refill(14 * day), 1);
  assert.equal(e.snapshot().wallet, 100000);
  assert.match(e.snapshot().lastEvent, /local.clock prototype/i);
});
test('versioned serialization restores an isolated exact state without claiming daily grants twice', async () => {
  const e = await engine(() => 0, { version: 1, slots: ['bolt', 'star', 'gem'] });
  e.completeWord('gold', true); e.completeWord('silver', true); e.spendCoin(); e.collectCoins(3); e.refill(86400000);
  const saved = e.serialize(); assert.equal(saved.version, 1);
  const restored = await engine(() => 0, JSON.parse(JSON.stringify(saved)), 86400000);
  assert.deepEqual(restored.snapshot(), e.snapshot());
  assert.equal(restored.refill(86400000), 0);
  saved.slots.push('star'); assert.equal(restored.snapshot().slots.length, 3);
});
test('v1 migration defaults missing gold progress to zero and restores gold two for the next clean completion', async () => {
  const legacy = { version: 1, wallet: 81, cleanProgress: 4, silverProgress: 2,
    words: 20, cleanWords: 18, bonusCount: 2, totalCollected: 7, totalSpent: 9,
    lastRefill: 123, slots: ['bolt', 'star', 'gem'], lastEvent: 'Legacy bonus' };
  const migrated = await engine(() => 0, legacy, 123);
  assert.deepEqual(migrated.serialize(), { ...legacy, cleanProgress: 2, goldProgress: 0 });
  const e = await engine(() => 0, { ...legacy, goldProgress: 2 }, 123);
  assert.equal(e.snapshot().goldProgress, 2);
  const restored = await engine(() => { throw new Error('Rewards must not consume RNG'); },
    JSON.parse(JSON.stringify(e.serialize())), 123);
  assert.deepEqual(restored.snapshot(), e.snapshot());
  const reward = restored.completeWord('gold', true);
  assert.deepEqual(reward, { earned: 0, bonus: true, freeDrops: 0, mechanism: 'spin', burstTier: 'gold',
    slots: [], label: 'Gold bonus: spin queued' });
  assert.equal(restored.snapshot().goldProgress, 0);
  assert.equal(restored.snapshot().silverProgress, 2);
  assert.equal(restored.snapshot().bonusCount, 3);
  assert.deepEqual(restored.snapshot().slots, []);
  assert.equal(restored.snapshot().wallet, 81);
  for (const [value, expected] of [[-1, 0], [2.9, 2], [99, 2], [NaN, 0], [Infinity, 0], ['2', 0], [null, 0]]) {
    assert.equal((await engine(() => 0, { version: 1, goldProgress: value })).snapshot().goldProgress, expected);
  }
});
test('saved state is version-gated and whitelist-sanitized with bounded ready progress and counters', async () => {
  const e = await engine(() => 0, { version: 1, wallet: 1e50, cleanProgress: 9, silverProgress: 3, goldProgress: 99,
    words: 1e50, cleanWords: 1e50, totalCollected: Infinity, totalSpent: -5, bonusCount: 3.5,
    lastRefill: NaN, slots: ['bolt', 'FAKE', 'gem'], lastEvent: '<img src=x>', injected: 8 }, 123);
  assert.deepEqual(e.snapshot(), { wallet: 100000, cleanProgress: 2, silverProgress: 2, goldProgress: 2, words: 1000000000,
    cleanWords: 1000000000, totalCollected: 0, totalSpent: 0, bonusCount: 3, lastRefill: 123,
    slots: [], lastEvent: 'Local-clock prototype; no real money.' });
  assert.equal(Object.hasOwn(e.serialize(), 'injected'), false);
  for (const bad of [null, [], 'oops', { version: 2, wallet: 999 }, { wallet: 999 }]) {
    assert.equal((await engine(() => 0, bad)).snapshot().wallet, 30);
  }
  const future = await engine(() => 0, { version: 1, lastRefill: 86400000 }, 0);
  assert.equal(future.refill(0), 0);
  const inconsistent = await engine(() => 0, { version: 1, wallet: '9', words: 2, cleanWords: 5, bonusCount: 9 });
  assert.equal(inconsistent.snapshot().wallet, 30);
  assert.equal(inconsistent.snapshot().cleanWords, 2); assert.equal(inconsistent.snapshot().bonusCount, 2);
});
test('fall durations are length-sensitive and use common 1, silver 1.35, gold 1.75 time factors', async () => {
  const e = await engine(); const duration = e.constructor.fallDurationMs;
  const base = duration('common', 60, 5);
  assert.equal(duration('silver', 60, 5), base * 1.35);
  assert.equal(duration('gold', 60, 5), base * 1.75);
  assert.ok(duration('common', 60, 10) > base);
  assert.ok(duration('common', 120, 5) < base);
  for (const tier of ['common', 'silver', 'gold']) {
    assert.ok(duration(tier, 1e300, -100) > 0);
    assert.ok(duration(tier, -100, 1e300) <= 60000);
    assert.ok(Number.isFinite(duration(tier, 0, 0)));
  }
  for (const bad of [NaN, Infinity, -Infinity, '60', undefined]) {
    assert.throws(() => duration('common', bad, 5), /finite/i);
    assert.throws(() => duration('common', 60, bad), /finite/i);
  }
  assert.throws(() => duration('platinum', 60, 5), /tier/i);
});
test('invalid live numbers, RNG draws and tiers are rejected instead of poisoning state', async () => {
  for (const bad of [NaN, Infinity, -Infinity, '0', Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(() => engine(() => 0, undefined, bad), /time/i);
    const e = await engine(); const before = e.snapshot();
    assert.throws(() => e.refill(bad), /time/i); assert.deepEqual(e.snapshot(), before);
  }
  for (const bad of [NaN, Infinity, -1, 1, '0']) {
    const e = await engine(() => bad);
    assert.throws(() => e.pickWord(['a']), /random/i);
  }
  const e = await engine(); const before = e.snapshot();
  assert.throws(() => e.completeWord('platinum', true), /tier/i);
  assert.throws(() => e.completeWord('common', 'true'), /clean/i);
  assert.throws(() => e.pickWord(null), /dictionary/i);
  assert.deepEqual(e.snapshot(), before);
});
test('capped wallets still queue mechanisms without direct wallet credit or free drops', async () => {
  for (const [tier, mechanism] of [['silver', 'claw'], ['gold', 'spin']]) {
    for (const wallet of [99999, 100000]) {
      const e = await engine(() => { throw new Error('Rewards must not consume RNG'); },
        { version: 1, wallet, silverProgress: 2, goldProgress: 2 });
      const reward = e.completeWord(tier, true);
      assert.equal(reward.earned, 0);
      assert.equal(reward.freeDrops, 0);
      assert.equal(reward.mechanism, mechanism);
      assert.equal(e.snapshot().wallet, wallet);
    }
  }
});
test('initial snapshot is isolated, starts at 30, and labels the local clock prototype', async () => {
  const e = await engine();
  assert.deepEqual(e.snapshot(), { wallet: 30, cleanProgress: 0, silverProgress: 0, goldProgress: 0, words: 0, cleanWords: 0, totalCollected: 0, totalSpent: 0, bonusCount: 0, lastRefill: 0, slots: [], lastEvent: 'Local-clock prototype; no real money.' });
  e.snapshot().slots.push('gem');
  assert.deepEqual(e.snapshot().slots, []);
});
