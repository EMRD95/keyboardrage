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

test('TOWER notch requires the full coin to cross through the same narrow mouth', () => {
  const { towerNotch, towerNotchSlot, towerNotchCrossing } = load('jackpot');
  for (const [width, radius] of [[792, 11.6], [333, 7.5]]) {
    const left = 24, slot = 2;
    const { center, halfWidth } = towerNotch(slot, width, radius);
    const margin = halfWidth - radius;
    assert.ok(margin > 0 && margin < radius * .26, 'target must be just wider than a coin');
    const x = left + center;
    assert.equal(towerNotchSlot(x, left, width, radius), slot);
    assert.equal(towerNotchSlot(x + margin + .01, left, width, radius), -1);
    assert.equal(towerNotchSlot(x - margin * .9, left, width, radius), slot);
    assert.equal(towerNotchCrossing(x - 1, 0, x + 1, 10, 5, left, width, radius), slot);
    assert.equal(towerNotchCrossing(x, 10, x, 0, 5, left, width, radius), -1);
    assert.equal(towerNotchCrossing(x, 0, x + radius * 2, 10, 5, left, width, radius), -1);
  }
});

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

test('monolithic hollow coin tower stays calm idle, slides forward under avalanche, tips, shatters into 256 coins, and persists state', async (t) => {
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
  const { JackpotTable, JP_MEGA_TOWER_ID, JP_THICK, JP_UPPER_SPEED, JP_UPPER_Y } = load('jackpot-table');
  const { INITIAL_JACKPOT_TABLE } = load('jackpot-init');
  const { JackpotState } = load('jackpot');
  const { KoiRun } = load('koi-engine');

  await t.test('two coins leaving the same Pegboard lane do not spawn interpenetrating', async () => {
    const inletWorld = await PhysXPusherWorld.create({ dynamicCCD: 'speculative' });
    try {
      const inlet = new JackpotTable(inletWorld, () => {}, INITIAL_JACKPOT_TABLE);
      assert.equal(inlet.spawnChuteCoin(0, 1.65, 1), true);
      assert.equal(inlet.spawnChuteCoin(0, 1.65, 1), true);
      const [a, b] = inlet.disks.slice(-2);
      const separation = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      assert.ok(separation >= 0.72, `same-lane handoff overlapped disks: centers ${separation.toFixed(3)} apart`);
    } finally { inletWorld.dispose(); }
  });

  await t.test('upper deck supports a coin on its square nose without a bevel', async () => {
    const testWorld = await PhysXPusherWorld.create({ dynamicCCD: 'speculative' });
    try {
      const testTable = new JackpotTable(testWorld, () => {}, INITIAL_JACKPOT_TABLE);
      // Isolated flat coin with its center just behind the true front edge.
      for (const c of testTable.disks) if (c.id > 0) testWorld.imports.px_remove(c.id);
      testTable.disks.length = 0;
      testTable.hold(true);
      const r = new KoiRun();
      const coin = testTable.add(0, JP_UPPER_Y + .15, testTable.upperFace - .14);
      for (let i = 0; i < 30; i++) testTable.update(1 / 60, r);
      assert.ok(Math.abs(coin.y - (JP_UPPER_Y + JP_THICK / 2)) < .018, `expected flat top to reach the nose: y=${coin.y}`);
      assert.ok(Math.hypot(coin.qx, coin.qz) < .02, 'coin should remain flat on the tray');
    } finally { testWorld.dispose(); }
  });

  // 1. Calm idle: zero movement, zero wobble, zero drops over 3s.
  const world = await PhysXPusherWorld.create({ dynamicCCD: 'speculative' });
  t.after(() => world.dispose());
  const table = new JackpotTable(world, () => {}, INITIAL_JACKPOT_TABLE);
  const rIdle = new KoiRun();
  rIdle.jackpot = new JackpotState();
  const mega0 = table.snapshot().mega;
  assert.ok(mega0 && table.disks.filter(c => c.tower === JP_MEGA_TOWER_ID).length === 256);
  for (let i = 0; i < 180; i++) table.update(1 / 60, rIdle);
  const megaIdle = table.snapshot().mega;
  assert.ok(Math.hypot(megaIdle.x - mega0.x, megaIdle.y - mega0.y, megaIdle.z - mega0.z) < 1e-4);
  assert.equal(table.won, 0);
  assert.equal(table.lost, 0);

  // 1b. Upper shelf: constant-speed stroke (no slow-down or stop at the stroke ends) and the coins
  //     resting on it ride with the plate instead of sliding behind its stroke.
  const upperTrack = table.disks.filter(c => c.tower !== JP_MEGA_TOWER_ID && c.id > 0 && c.y > JP_UPPER_Y + 0.02 && c.y < JP_UPPER_Y + 0.62);
  assert.ok(upperTrack.length >= 75 && upperTrack.length <= 95, `unexpected opening tray stock: ${upperTrack.length}`);
  assert.ok(upperTrack.every(c => c.y <= JP_UPPER_Y + JP_THICK * 1.15), 'open upper tray should start as a single layer');
  {
    const rels = upperTrack.map(() => []);
    const speeds = [];
    let prevFace = table.upperFace;
    for (let i = 0; i < 180; i++) {
      table.update(1 / 60, rIdle);
      speeds.push(Math.abs(table.upperFace - prevFace) * 60);
      prevFace = table.upperFace;
      for (let k = 0; k < upperTrack.length; k++) rels[k].push(upperTrack[k].z - table.upperFace);
    }
    const cruise = speeds.filter(v => v > 0.97 * JP_UPPER_SPEED).length / speeds.length;
    assert.ok(cruise > 0.6, `expected the shelf to cruise at ${JP_UPPER_SPEED} u/s most of the stroke, got ${(cruise * 100).toFixed(0)}%`);
    assert.ok(Math.max(...speeds) <= JP_UPPER_SPEED * 1.02, `expected no speed-up above the constant cruise, got ${Math.max(...speeds).toFixed(2)} u/s`);
    const ranges = rels.map(a => Math.max(...a) - Math.min(...a)).sort((a, b) => a - b);
    const median = ranges[Math.floor(ranges.length / 2)];
    assert.ok(median < 0.12, `expected upper coins to ride with the shelf, median slip ${median.toFixed(3)} units`);
  }

  // 2. Heavy avalanche: slides upright -> unlocks tipping at lip -> shatters into 256 real dynamic coins!
  const r = new KoiRun();
  r.jackpot = new JackpotState();
  r.jackpot.showerQueue = 1500;
  r.jackpot.payoutQueue = 1500;
  let sawSlide = false, sawTipped = false, sawBreaking = false, sawPartialRows = false, sawShatter = false, midSnap = null;
  let prevFace = table.upperFace, maxShelfSpeed = 0;
  const crown = table.disks.filter(c => c.tower === JP_MEGA_TOWER_ID).at(-1);
  const distanceToAxis = (c, m) => Math.hypot(c.x - m.x, c.y - m.y, c.z - m.z);
  const crownRadius = distanceToAxis(crown, table.megaPose);
  let maxCrownWobble = 0;
  // 1500 coins at 120/s take 12.5 s to admit before their last deck transfer.
  for (let i = 0; i < 18 * 60; i++) {
    table.update(1 / 60, r);
    maxShelfSpeed = Math.max(maxShelfSpeed, Math.abs(table.upperFace - prevFace) * 60);
    prevFace = table.upperFace;
    const m = table.snapshot().mega;
    if (crown.tower === JP_MEGA_TOWER_ID) {
      maxCrownWobble = Math.max(maxCrownWobble, Math.abs(distanceToAxis(crown, table.megaPose) - crownRadius));
    }
    const remMega = table.disks.filter(c => c.tower === JP_MEGA_TOWER_ID).length;
    if (m && !m.tipped && m.z > mega0.z + 0.35) {
      sawSlide = true;
      assert.ok(Math.hypot(m.qx, m.qz) < 1e-4, 'expected upright sliding before front edge');
      if (!midSnap) midSnap = table.snapshot();
    }
    if (m && m.tipped) sawTipped = true;
    if (table.isMegaBreaking) {
      sawBreaking = true;
      if (remMega > 0 && remMega < 256) sawPartialRows = true;
    }
    if (!m && !table.isMegaBreaking && remMega === 0 && !sawShatter) {
      sawShatter = true;
      assert.ok(table.disks.length >= 900);
    }
  }
  assert.ok(sawSlide, 'expected tower to slide forward while upright');
  assert.ok(sawTipped, 'expected tower to unlock tipping at front bumper');
  assert.ok(maxCrownWobble < 1e-5, `tower rings moved independently before release by ${maxCrownWobble.toFixed(4)} units`);
  assert.ok(sawBreaking && sawPartialRows, 'expected progressive top-down ring-by-ring collapse animation');
  assert.ok(sawShatter, 'expected tower to finish shattering into 256 real dynamic coins');
  assert.ok(table.won >= 200, `expected massive coin payout after shatter, got won=${table.won}`);
  assert.ok(maxShelfSpeed <= JP_UPPER_SPEED * 1.06, `expected the shelf to keep its cruise speed during the jackpot, got ${maxShelfSpeed.toFixed(2)} u/s`);

  // 3. Mid-slide snapshot restores exact slid pose; post-shatter snapshot stays shattered (no dupe).
  const wMid = await PhysXPusherWorld.create({ dynamicCCD: 'speculative' });
  t.after(() => wMid.dispose());
  const tMid = new JackpotTable(wMid, () => {}, midSnap);
  assert.ok(Math.abs(tMid.snapshot().mega.z - midSnap.mega.z) < 0.01);
  assert.equal(tMid.disks.filter(c => c.tower === JP_MEGA_TOWER_ID).length, 256);

  const wDone = await PhysXPusherWorld.create({ dynamicCCD: 'speculative' });
  t.after(() => wDone.dispose());
  const doneSnap = table.snapshot();
  assert.equal(doneSnap.mega, null);
  const tDone = new JackpotTable(wDone, () => {}, doneSnap);
  assert.equal(tDone.snapshot().mega, null);
  assert.equal(tDone.disks.filter(c => c.tower === JP_MEGA_TOWER_ID).length, 0);

  // 4. Old pre-monolith collapsed save (snap.mega undefined) upgrades upright while keeping won/lost.
  const wOld = await PhysXPusherWorld.create({ dynamicCCD: 'speculative' });
  t.after(() => wOld.dispose());
  const legacy = structuredClone(INITIAL_JACKPOT_TABLE);
  legacy.won = 17;
  legacy.lost = 5;
  legacy.built = 1;
  for (let i = 0; i < legacy.disks.length; i += 12) {
    if (legacy.disks[i + 8] === JP_MEGA_TOWER_ID) {
      legacy.disks[i] += 3.5;
      legacy.disks[i + 1] = 0.08;
      legacy.disks[i + 3] = 0.7071;
      legacy.disks[i + 6] = 0.7071;
    }
  }
  legacy.disks.push(1.016, 0.5, 10.25, 0, 0, 0, 1, 1, 0, 0, 0, 0);
  const tOld = new JackpotTable(wOld, () => {}, legacy);
  const upgraded = tOld.snapshot().mega;
  // restore() silently re-settles a calm loaded board, so the upgraded tower settles a few millimetres off 10.25.
  assert.ok(upgraded && Math.abs(upgraded.z - 10.25) < 0.05 && Math.hypot(upgraded.qx, upgraded.qz) < 1e-4, `unexpected upgraded tower ${JSON.stringify(upgraded)}`);
  assert.equal(tOld.disks.filter(c => c.tower === JP_MEGA_TOWER_ID).length, 256);
  assert.equal(tOld.won, 17);
  assert.equal(tOld.lost, 5);

  // 5. T-O-W-E-R lock progression, rising floor-hatch animation & shattering an existing tower on re-summon!
  assert.equal(tDone.lockTowerLetter(0), 'locked');
  assert.equal(tDone.lockTowerLetter(0), 'ignored');
  assert.equal(tDone.lockTowerLetter(2), 'locked');
  const lockSnap = tDone.snapshot();
  assert.equal(lockSnap.towerLocks, 0b00101);
  const wLocks = await PhysXPusherWorld.create({ dynamicCCD: 'speculative' });
  t.after(() => wLocks.dispose());
  const tLocks = new JackpotTable(wLocks, () => {}, lockSnap);
  assert.equal(tLocks.towerLockMask, 0b00101);
  assert.equal(tLocks.lockTowerLetter(1), 'locked');
  assert.equal(tLocks.lockTowerLetter(3), 'locked');
  assert.equal(tLocks.lockTowerLetter(4), 'complete');
  assert.equal(tLocks.isMegaRising, true);
  assert.ok(tLocks.snapshot().mega.y < 0, 'rising tower must start below the floor hatch');
  const rRise = new KoiRun();
  rRise.jackpot = new JackpotState();
  for (let i = 0; i < 95; i++) tLocks.update(1 / 60, rRise);
  assert.equal(tLocks.isMegaRising, false);
  assert.equal(tLocks.towerLockMask, 0);
  const risen = tLocks.snapshot().mega;
  assert.ok(risen && risen.y >= 1.01 && risen.y <= 1.75 && Math.hypot(risen.qx, risen.qz) < 1e-4, `expected risen upright tower resting on deck/coins, got ${JSON.stringify(risen)}`);

  // Re-summoning T-O-W-E-R while a tower already stands MUST explode tower #1 into 256 loose silver coins AND raise tower #2!
  const beforeDouble = tLocks.disks.filter(c => c.tower === 0).length;
  for (let k = 0; k < 4; k++) assert.equal(tLocks.lockTowerLetter(k), 'locked');
  assert.equal(tLocks.lockTowerLetter(4), 'complete');
  assert.equal(tLocks.isMegaRising, true);
  const afterDoubleLoose = tLocks.disks.filter(c => c.tower === 0).length;
  const afterDoubleMega = tLocks.disks.filter(c => c.tower === JP_MEGA_TOWER_ID).length;
  assert.equal(afterDoubleLoose, beforeDouble + 256, 'existing tower must shatter into 256 distinct loose coins');
  assert.equal(afterDoubleMega, 256, 'second hollow tower must spawn and rise right underneath');
  assert.equal(tLocks.towerLockMask, 0);
});
