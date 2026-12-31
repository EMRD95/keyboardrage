const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./helpers/koi-world');

function playPace(r, wpm, intervals, first = true) {
  if (first) r.key(true, 1, 5);
  for (let i = 0; i < intervals; i++) {
    r.tick(12000 / wpm);
    r.key(true, 2, 5);
  }
}

test('exhaustive 12x12x12 slot outcomes hit ~1 in 3 wins with exact payouts and single award', () => {
  const { JackpotSlots, JackpotState, JACKPOT_STRIPS, evaluateJackpotLine } = load('jackpot');
  const { KoiRun } = load('koi-engine');
  let wins = 0, total = 0, triples = 0, seven77 = 0;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) for (let k = 0; k < 12; k++) {
    const stops = [i, j, k];
    let idx = 0;
    const s = new JackpotSlots(() => (stops[idx++] + 0.5) / 12);
    const r = new KoiRun();
    r.jackpot = new JackpotState();
    r.treasure = 50;
    r.spins = 1;
    r.jackpot.queueStreak(95);
    assert.ok(s.start(r));
    assert.equal(s.start(r), false);
    assert.equal(r.spins, 0);
    for (let step = 0; step < 90; step++) s.update(0.06, r);
    assert.equal(s.resolved, 1);
    assert.deepEqual(s.position, stops);
    const line = stops.map((n, col) => JACKPOT_STRIPS[col][n]);
    assert.deepEqual(s.line, line);
    const expected = evaluateJackpotLine(line[0], line[1], line[2], 15);
    assert.deepEqual(s.match, expected.match);
    assert.equal(r.treasure - 50, expected.bank);
    assert.equal(r.marked, expected.koi);
    assert.equal(r.pending, expected.drops + expected.koi);
    assert.equal(r.towers, expected.towers);
    assert.equal(r.jackpot.showerQueue, expected.shower);
    if (expected.kind !== 'miss') {
      wins++;
      assert.equal(s.celebrating, true);
    }
    if (line[0] === line[1] && line[1] === line[2]) triples++;
    if (expected.kind === 'seven') seven77++;
    total++;
    // Once celebratory shower coins finish falling, flashing & match highlights MUST stop cleanly!
    const snap = [r.treasure, r.pending, r.marked, r.towers];
    r.jackpot.showerQueue = 0;
    for (let step = 0; step < 30; step++) s.update(0.06, r);
    assert.equal(s.celebrating, false);
    assert.equal(s.busy, false);
    assert.equal(s.winFlash, 0);
    assert.deepEqual(s.match, [false, false, false]);
    assert.deepEqual([r.treasure, r.pending, r.marked, r.towers], snap);
  }
  assert.equal(total, 1728);
  assert.equal(wins, 564);
  assert.equal(triples, 60);
  assert.equal(seven77, 1);
  assert.ok(wins / total > 0.30 && wins / total < 0.36);
});

test('plain word-only typing drops 1 coin at cost 2 with no free spins, balls, rush, or towers', () => {
  const { JackpotState, JACKPOT_WORD_WEIGHTS } = load('jackpot');
  const { KoiRun, KoiWords } = load('koi-engine');
  const r = new KoiRun();
  r.jackpot = new JackpotState();
  r.treasure = 80;
  for (let i = 0; i < 30; i++) {
    const tier = i % 10 === 0 ? 'gold' : i % 4 === 0 ? 'silver' : 'common';
    r.finish(tier, true, 'lake ');
  }
  assert.equal(r.treasure, 20);
  assert.equal(r.pending, 30);
  assert.equal(r.mints.length, 30);
  assert.equal(r.spins, 0);
  assert.equal(r.balls, 0);
  assert.equal(r.towers, 0);
  assert.equal(r.rush, 0);
  assert.equal(r.value('gold'), 1);

  // Even at 100% center funnel capture, average word face value (1.56) < wordCost (2.00)!
  const avgFace = (JACKPOT_WORD_WEIGHTS[0] * 1 + JACKPOT_WORD_WEIGHTS[1] * 3 + JACKPOT_WORD_WEIGHTS[2] * 5) / 100;
  assert.ok(avgFace < r.jackpot.wordCost, `expected word-only RTP < 1.0 even at 100% capture, got ${avgFace / r.jackpot.wordCost}`);
  const words = new KoiWords(Array.from({ length: 1200 }, (_, i) => `w${i}`), 10000, JACKPOT_WORD_WEIGHTS);
  let gold = 0;
  for (let i = 0; i < 2000; i++) if (words.pick(() => (i % 100) / 100).tier === 'gold') gold++;
  assert.equal(gold, 120); // exact 6%
});

test('15-second error-free streaks trigger slots at every WPM and scale stake/jackpot monotonically', () => {
  const { JackpotState, jackpotStake } = load('jackpot');
  const { KoiRun, TRIAL } = load('koi-engine');
  let prevMult = 0;
  for (const wpm of [25, 40, 60, 80, 100, 120, 140, 160, 190]) {
    const r = new KoiRun();
    r.jackpot = new JackpotState();
    playPace(r, wpm, Math.ceil((wpm * TRIAL) / 12000));
    assert.equal(r.spins, 1, `expected spin at ${wpm} WPM`);
    assert.equal(r.pending, 0);
    assert.equal(r.balls, 0);
    assert.equal(r.towers, 0);
    const mult = r.jackpot.consumeStake();
    assert.equal(mult, jackpotStake(r.lastSprint).mult);
    assert.ok(mult > prevMult, `expected stake to increase at ${wpm} WPM`);
    prevMult = mult;
  }
});

test('a typo before 15s cancels the streak and awards no slot spin', () => {
  const { JackpotState } = load('jackpot');
  const { KoiRun } = load('koi-engine');
  const r = new KoiRun();
  r.jackpot = new JackpotState();
  playPace(r, 90, 90);
  r.key(false, 0, 5);
  assert.equal(r.pace.elapsed, 0);
  assert.equal(r.spins, 0);
});
