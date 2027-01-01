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

test('exhaustive 12x12x12 slot outcomes hit ~61% wins with frequent jackpots and single award', () => {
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
    assert.equal(r.treasure - 50, 0);
    assert.equal(r.jackpot.payoutQueue, expected.bank);
    assert.equal(r.jackpot.showerQueue, expected.bank);
    assert.equal(r.marked, expected.koi);
    assert.equal(r.pending, expected.drops + expected.koi);
    assert.equal(r.towers, expected.towers);
    if (expected.kind !== 'miss') {
      wins++;
      assert.equal(s.celebrating, true);
    }
    if (line[0] === line[1] && line[1] === line[2]) triples++;
    if (expected.kind === 'seven') seven77++;
    total++;
    // Once ALL queued coins finish dropping (or flush on unload), bank receives exact payout & flashing stops!
    const snap = [r.pending, r.marked, r.towers];
    r.jackpot.flushPayout(r);
    for (let step = 0; step < 30; step++) s.update(0.06, r);
    assert.equal(r.treasure - 50, expected.bank);
    assert.equal(s.celebrating, false);
    assert.equal(s.busy, false);
    assert.equal(s.winFlash, 0);
    assert.deepEqual(s.match, [false, false, false]);
    assert.deepEqual([r.pending, r.marked, r.towers], snap);
  }
  assert.equal(total, 1728);
  assert.equal(wins, 1056);
  assert.equal(triples, 156);
  assert.equal(seven77, 27);
  assert.ok(wins / total > 0.60 && wins / total < 0.63);
});

test('plain word-only typing drops 1/2/3 silver coins (normal/blue/gold) at cost 2 with RTP < 1.0', () => {
  const { JackpotState, JACKPOT_WORD_WEIGHTS } = load('jackpot');
  const { KoiRun, KoiWords } = load('koi-engine');
  const r = new KoiRun();
  r.jackpot = new JackpotState();
  r.treasure = 80;
  let expectedDrops = 0;
  for (let i = 0; i < 30; i++) {
    const tier = i % 10 === 0 ? 'gold' : i % 4 === 0 ? 'silver' : 'common';
    expectedDrops += tier === 'gold' ? 3 : tier === 'silver' ? 2 : 1;
    r.finish(tier, true, 'lake ');
  }
  assert.equal(r.treasure, 20);
  assert.equal(r.pending, expectedDrops);
  assert.equal(r.mints.length, expectedDrops);
  assert.equal(r.spins, 0);
  assert.equal(r.balls, 0);
  assert.equal(r.towers, 0);
  assert.equal(r.rush, 0);
  assert.equal(r.value('common'), 1);
  assert.equal(r.value('silver'), 2);
  assert.equal(r.value('gold'), 3);

  // Even at 100% center funnel capture, average silver word coins (1.28) < wordCost (2.00)!
  const avgDrops = (JACKPOT_WORD_WEIGHTS[0] * 1 + JACKPOT_WORD_WEIGHTS[1] * 2 + JACKPOT_WORD_WEIGHTS[2] * 3) / 100;
  assert.ok(avgDrops < r.jackpot.wordCost, `expected word-only RTP < 1.0 even at 100% capture, got ${avgDrops / r.jackpot.wordCost}`);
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
  r.pace.turbo = true;
  playPace(r, 90, 90);
  r.key(false, 0, 5);
  assert.equal(r.pace.elapsed, 0);
  assert.equal(r.pace.progressMs, 0);
  assert.equal(r.pace.boost, 1);
  assert.equal(r.spins, 0);
});

test('accelerating continuously speeds up the progress bar past 15s real-time pace', () => {
  const { JackpotState } = load('jackpot');
  const { KoiRun } = load('koi-engine');
  const r = new KoiRun();
  r.jackpot = new JackpotState();
  r.pace.turbo = true;
  // Ramp smoothly from 50 -> 80 -> 115 -> 150 WPM and sustain; must finish significantly under 15s!
  r.key(true, 1, 5);
  let realMs = 0, maxBoost = 1;
  const phases = [[50, 12], [80, 14], [115, 18], [150, 40]];
  for (const [wpm, keys] of phases) {
    const step = 12000 / wpm;
    for (let i = 0; i < keys; i++) {
      r.tick(step);
      realMs += step;
      if (r.pace.boost > maxBoost) maxBoost = r.pace.boost;
      r.key(true, 2, 5);
      if (r.spins >= 1) break;
    }
    if (r.spins >= 1) break;
  }
  assert.ok(r.spins >= 1, `expected turbo acceleration spin in <15s, got realMs=${realMs}`);
  assert.ok(maxBoost > 2.0, `expected boost > 2.0x while accelerating, got ${maxBoost}`);
  assert.ok(realMs < 10500, `expected accelerated completion well under 10.5s, got ${realMs}ms (maxBoost=${maxBoost.toFixed(2)})`);

  // Steady flat pace stays near 1.0x (~15s real time).
  const flat = new KoiRun();
  flat.jackpot = new JackpotState();
  flat.pace.turbo = true;
  flat.key(true, 1, 5);
  let flatMs = 0;
  for (let i = 0; i < 100 && flat.spins === 0; i++) {
    flat.tick(200); flatMs += 200; flat.key(true, 2, 5);
  }
  assert.ok(flatMs >= 14800, `expected steady 60 WPM pace to take ~15s, got ${flatMs}ms`);
});

test('centerpiece hollow coin tower stays fixed to the floor under avalanche, impulses, and old fallen saves', async (t) => {
  const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
  const root = path.resolve(__dirname, '..');
  const pkg = path.join(root, 'node_modules/physx-js-webidl');
  const esm = path.join(pkg, 'physx-js-webidl.mjs');
  const context = vm.createContext({ window: {}, console, WebAssembly, TextDecoder, TextEncoder, URL, performance, setTimeout, clearTimeout, fetch });
  const mod = new vm.SourceTextModule(fs.readFileSync(esm, 'utf8'), { context, initializeImportMeta(m) { m.url = 'file://' + esm; } });
  await mod.link(() => { throw Error('unexpected import'); });
  await mod.evaluate();
  const factory = () => mod.namespace.default({ wasmBinary: fs.readFileSync(path.join(pkg, 'physx-js-webidl.wasm')) });
  const { PhysXPusherWorld } = load('pusher-physx', factory);
  const { JackpotTable, JP_MEGA_TOWER_ID } = load('jackpot-table');
  const { INITIAL_JACKPOT_TABLE } = load('jackpot-init');
  const { JackpotState } = load('jackpot');
  const { KoiRun } = load('koi-engine');

  const world = await PhysXPusherWorld.create({ dynamicCCD: 'speculative' });
  t.after(() => world.dispose());
  const table = new JackpotTable(world, () => {}, INITIAL_JACKPOT_TABLE);
  const mega0 = table.disks.filter(c => c.tower === JP_MEGA_TOWER_ID);
  assert.equal(mega0.length, 256);
  const before = new Map(mega0.map(c => [c.id, [c.x, c.y, c.z, c.qx, c.qy, c.qz, c.qw]]));

  // Trigger a heavy avalanche + tilt + direct lateral impulses into the tower!
  const r = new KoiRun();
  r.jackpot = new JackpotState();
  r.jackpot.showerQueue = 600;
  r.jackpot.payoutQueue = 600;
  table.tilt();
  world.imports.px_impulse(mega0[mega0.length - 1].id, 0.5, 0.2, 0.5);
  for (let i = 0; i < 240; i++) {
    if (i === 150) table.tilt();
    table.update(1 / 60, r);
  }
  const megaAfter = table.disks.filter(c => c.tower === JP_MEGA_TOWER_ID);
  assert.equal(megaAfter.length, 256);
  let maxMove = 0;
  for (const c of megaAfter) {
    const b = before.get(c.id);
    assert.equal(c.exit, 0);
    maxMove = Math.max(maxMove, Math.hypot(c.x - b[0], c.y - b[1], c.z - b[2]));
  }
  assert.ok(maxMove < 1e-6, `expected fixed tower displacement ~0, got ${maxMove}`);
  assert.ok(r.jackpot.showerQueue < 500, 'expected avalanche coins to pour during stress test');

  // Verify reward towers spawned when built === 1 never reuse JP_MEGA_TOWER_ID.
  const t2World = await PhysXPusherWorld.create({ dynamicCCD: 'speculative' });
  t.after(() => t2World.dispose());
  const corrupted = structuredClone(INITIAL_JACKPOT_TABLE);
  corrupted.won = 17;
  corrupted.lost = 5;
  corrupted.built = 1;
  for (let i = 0; i < corrupted.disks.length; i += 12) {
    if (corrupted.disks[i + 8] === JP_MEGA_TOWER_ID) {
      corrupted.disks[i] += 3.5;
      corrupted.disks[i + 1] = 0.08;
      corrupted.disks[i + 3] = 0.7071;
      corrupted.disks[i + 6] = 0.7071;
    }
  }
  // Inject a stray loose coin overlapping the hollow tower wall from an old collapsed save.
  corrupted.disks.push(1.016, 0.5, 10.25, 0, 0, 0, 1, 1, 0, 0, 0, 0);
  const t2 = new JackpotTable(t2World, () => {}, corrupted);
  const healed = t2.disks.filter(c => c.tower === JP_MEGA_TOWER_ID);
  assert.equal(healed.length, 256);
  assert.equal(t2.won, 17);
  assert.equal(t2.lost, 5);
  assert.ok(Math.max(...healed.map(c => Math.hypot(c.qx, c.qz))) < 1e-6);
  assert.ok(Math.abs(Math.min(...healed.map(c => c.y)) - 0.032) < 1e-4);
  assert.ok(Math.abs(Math.max(...healed.map(c => c.y)) - 2.016) < 1e-4);
});
