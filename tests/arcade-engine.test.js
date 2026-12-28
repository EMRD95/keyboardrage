const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
async function engine(random) {
  const source = fs.readFileSync(path.join(__dirname, '../public/arcade-engine.ts'), 'utf8');
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2020, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const { ArcadeEngine } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
  return new ArcadeEngine(random);
}
const word = (symbol = 'bolt', rare = false) => ({ symbol, rare });
test('createWord uses fixed independent 15% rarity and uniform thirds without state changes', async () => {
  let calls = 0;
  const e = await engine(() => (Math.floor(calls++ / 2) + 0.5) / 300);
  const counts = { bolt: 0, star: 0, gem: 0 };
  let rare = 0;
  for (let i = 0; i < 300; i++) {
    const w = e.createWord(); rare += Number(w.rare); counts[w.symbol]++;
  }
  assert.equal(calls, 600);
  assert.equal(rare, 45);
  assert.deepEqual(counts, { bolt: 100, star: 100, gem: 100 });
  assert.deepEqual(e.snapshot(), initial);
  const draws = [0.149999, 0, 0.15, 1 / 3, 0.999999, 2 / 3];
  const boundary = await engine(() => draws.shift());
  assert.deepEqual(boundary.createWord(), word('bolt', true));
  assert.deepEqual(boundary.createWord(), word('star', false));
  assert.deepEqual(boundary.createWord(), word('gem', false));
});
test('combo thresholds use the new clean combo; typos never remove score', async () => {
  const e = await engine();
  for (let i = 1; i <= 10; i++) {
    const r = e.completeWord(word(['bolt', 'star', 'gem'][(i - 1) % 3]), true);
    assert.equal(e.snapshot().combo, i);
    assert.equal(e.snapshot().bestCombo, i);
    const baseMultiplier = i >= 10 ? 3 : i >= 5 ? 2 : 1;
    assert.equal(e.snapshot().multiplier, baseMultiplier * (e.snapshot().fever ? 3 : 1));
    if (i % 3 !== 0) assert.equal(r.points, 10 * baseMultiplier);
  }
  e.tick(8000);
  const before = e.snapshot();
  e.typo();
  assert.equal(e.snapshot().score, before.score);
  assert.equal(e.snapshot().combo, 0);
  assert.equal(e.snapshot().bestCombo, 10);
  assert.equal(e.snapshot().heat, Math.max(0, before.heat - 15));
  assert.equal(e.snapshot().multiplier, 1);
});

test('unclean completion awards only base points, resets combo, and does not alter heat or slots', async () => {
  const e = await engine();
  e.completeWord(word(), true);
  e.completeWord(word('star'), true);
  const before = e.snapshot();
  const r = e.completeWord(word('gem', true), false);
  assert.equal(r.points, 10);
  assert.equal(r.rare, true);
  assert.equal(r.matched, false);
  assert.equal(e.snapshot().combo, 0);
  assert.equal(e.snapshot().heat, before.heat);
  assert.deepEqual(e.snapshot().slots, before.slots);
  assert.equal(e.snapshot().words, 3);
  assert.equal(e.snapshot().rareWords, 1);
  e.typo(); e.typo();
  assert.equal(e.snapshot().heat, 0);
});

test('clean rare words add flat 50 points and 20 heat beyond the clean 10', async () => {
  const e = await engine();
  const r = e.completeWord(word('gem', true), true);
  assert.equal(r.points, 60);
  assert.equal(r.rare, true);
  assert.match(r.label, /Rare/);
  assert.equal(e.snapshot().score, 60);
  assert.equal(e.snapshot().heat, 30);
  assert.equal(e.snapshot().rareWords, 1);
});

for (const [symbols, bonus, heat, matched, kind] of [
  [['bolt','bolt','bolt'], 100, 55, true, 'Triple'],
  [['gem','star','gem'], 20, 40, true, 'Pair'],
  [['star','star','gem'], 20, 40, true, 'Pair'],
  [['bolt','star','star'], 20, 40, true, 'Pair'],
  [['bolt','star','gem'], 5, 30, false, 'Mixed'],
]) {
  test(`honest ${kind} row ${symbols.join('/')} pays flat bonus and stays visible`, async () => {
    const e = await engine();
    assert.equal(e.completeWord(word(symbols[0]), true).matched, false);
    e.completeWord(word(symbols[1]), true);
    const r = e.completeWord(word(symbols[2]), true);
    assert.equal(r.points, 10 + bonus);
    assert.equal(r.matched, matched);
    assert.match(r.label, new RegExp(kind));
    assert.ok(r.label.includes(symbols.join(' / ')));
    assert.equal(e.snapshot().lastReward, r.label);
    assert.equal(e.snapshot().score, 30 + bonus);
    assert.equal(e.snapshot().heat, heat);
    assert.deepEqual(e.snapshot().slots, symbols);
    const snapshot = e.snapshot(); snapshot.slots[0] = 'bogus';
    assert.deepEqual(e.snapshot().slots, symbols);
    e.completeWord(word('gem'), false);
    assert.deepEqual(e.snapshot().slots, []);
    e.completeWord(word('star'), true);
    assert.deepEqual(e.snapshot().slots, ['star']);
  });
}

async function startFever(e) {
  e.completeWord(word('bolt', true), true);
  e.completeWord(word('star', true), true);
  e.completeWord(word('gem', true), true);
  assert.equal(e.snapshot().heat, 90);
  const r = e.completeWord(word('bolt'), true);
  assert.equal(r.feverStarted, true);
  assert.equal(r.points, 10, 'triggering word is scored before fever starts');
  assert.equal(e.snapshot().fever, true);
  assert.equal(e.snapshot().feverRemainingMs, 8000);
  assert.equal(e.snapshot().heat, 0);
}

test('fever starts at exactly 100, multiplies only base points and never extends', async () => {
  const e = await engine();
  await startFever(e);
  e.tick(500);
  const r = e.completeWord(word('bolt', true), true);
  assert.equal(r.points, 110, '10 × combo2 × fever3 + flat rare50');
  assert.equal(r.feverStarted, false);
  assert.equal(e.snapshot().multiplier, 6);
  for (let i = 0; i < 30; i++) {
    const r = e.completeWord(word('bolt', true), true);
    assert.equal(r.feverStarted, false);
    assert.equal(e.snapshot().heat, 0);
    assert.equal(e.snapshot().feverRemainingMs, 7500);
    assert.ok(e.snapshot().multiplier <= 9);
  }
  assert.equal(e.snapshot().multiplier, 9);
  const score = e.snapshot().score;
  e.typo();
  assert.equal(e.snapshot().multiplier, 3);
  assert.equal(e.snapshot().score, score);
  assert.equal(e.completeWord(word('gem', true), false).points, 30);
  assert.equal(e.snapshot().heat, 0);
  e.tick(7499.5);
  assert.equal(e.snapshot().feverRemainingMs, 0.5);
  assert.equal(e.snapshot().fever, true);
  e.tick(0.5);
  assert.equal(e.snapshot().fever, false);
  assert.equal(e.snapshot().heat, 0);
  assert.equal(e.snapshot().multiplier, 1);
  assert.equal(e.completeWord(word('gem'), true).points, 30, 'base10 + honest pair20 after expiry');
  assert.equal(e.snapshot().heat, 20, 'clean10 + pair10 resumes after expiry');
});

test('fever overshoot expires once, pause is no ticks, and active reset clears everything', async () => {
  const e = await engine();
  await startFever(e);
  const paused = e.snapshot();
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.deepEqual(e.snapshot(), paused);
  e.tick(Number.MAX_VALUE);
  assert.equal(e.snapshot().feverRemainingMs, 0);
  assert.equal(e.snapshot().heat, 0);
  assert.equal(e.snapshot().fever, false);
  e.reset();
  await startFever(e);
  e.reset();
  assert.deepEqual(e.snapshot(), initial);
  e.tick(8000);
  assert.deepEqual(e.snapshot(), initial);
});

test('tick rejects nonfinite timing atomically and clamps negative elapsed time to zero', async () => {
  const e = await engine();
  await startFever(e);
  const before = e.snapshot();
  for (const delta of [NaN, Infinity, -Infinity]) {
    assert.throws(() => e.tick(delta), RangeError);
    assert.deepEqual(e.snapshot(), before);
  }
  for (const delta of [-100, -0, 0]) {
    e.tick(delta);
    assert.deepEqual(e.snapshot(), before);
  }
});

const initial = { score: 0, combo: 0, bestCombo: 0, heat: 0, feverRemainingMs: 0,
  fever: false, multiplier: 1, slots: [], words: 0, rareWords: 0, lastReward: '' };

test('initial state, defensive snapshots and full reset', async () => {
  const e = await engine();
  assert.deepEqual(e.snapshot(), initial);
  e.completeWord(word(), true);
  const s = e.snapshot();
  s.slots.push('gem'); s.score = -1;
  assert.deepEqual(e.snapshot().slots, ['bolt']);
  assert.equal(e.snapshot().score, 10);
  e.reset();
  assert.deepEqual(e.snapshot(), initial);
});
