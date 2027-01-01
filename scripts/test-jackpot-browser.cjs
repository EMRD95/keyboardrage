// Visual acceptance + real 3D PBR two-deck coin pusher + win-shower stop + frame-time check.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const base = process.env.KR_TEST_URL || 'http://127.0.0.1:3000';
const out = process.env.KR_OUTPUT || path.join(process.env.TMPDIR || require('node:os').tmpdir(), 'kr-jackpot');
fs.mkdirSync(out, { recursive: true });

(async () => {
  const browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=gl'],
  });

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const errors = [], ranked = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('request', req => { if (/\/game\/(start|finish)/.test(req.url())) ranked.push(req.url()); });
    page.on('response', res => { if (res.url().startsWith(base) && res.status() >= 400) errors.push(`${res.status()} ${res.url()}`); });

    await page.route('**/game.js', async route => {
      const response = await route.fetch();
      const body = (await response.text())
        .replace('const safeResume = () => {', 'window.g=game;const safeResume = () => {');
      await route.fulfill({ response, body });
    });
    await page.route('**/koi-machine.js', async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace('const motion = window.matchMedia',
        'window.rig={jackpotTable,jackpotStage,wheel,jackpotCab,sign};const motion = window.matchMedia');
      await route.fulfill({ response, body });
    });

    await page.goto(base + '/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => window.g?.words.length && window.rig?.jackpotStage, null, { timeout: 15000 });
    await page.waitForTimeout(3000);

    const checks = await page.evaluate(() => ({
      theme: g.theme,
      bank: g.koi.treasure,
      won: rig.jackpotTable.won,
      lost: rig.jackpotTable.lost,
      hasJackpot: !!g.koi.jackpot,
      hasShop: !!document.getElementById('kr-shop-modal'),
      hasDupHud: !!document.getElementById('kr-hud'),
      hasPinball: !!g.scene.getObjectByName('koi-pinball'),
      hasReels: !!g.scene.getObjectByName('jackpot-reels'),
      hasStage: !!rig.jackpotStage,
      disks: rig.jackpotTable.disks.length,
      upperStock: rig.jackpotTable.disks.filter(c => c.fromDeck === 1 && !c.dropped && c.y >= 1.28).length,
      upperStacked: rig.jackpotTable.disks.filter(c => c.fromDeck === 1 && !c.dropped && c.y > 1.36).length,
      upperFace: Number(rig.jackpotTable.upperFace.toFixed(2)),
      hopperHalf: Number(rig.jackpotTable.hopperHalf.toFixed(2)),
      canvases: document.querySelectorAll('#game canvas').length,
      layout: {
        marqueeBottom: Math.round(-rig.sign.mesh.position.y + rig.sign.mesh.scale.y * 0.5),
        upperRearY: Math.round(rig.jackpotStage.projectPoint(0, 1.28, 0.2, innerWidth, innerHeight).y),
        upperLipY: Math.round(rig.jackpotStage.projectPoint(0, 1.28, 6.65, innerWidth, innerHeight).y),
        lowerLipY: Math.round(rig.jackpotStage.projectPoint(0, 0, 12.6, innerWidth, innerHeight).y),
        hopperBottomY: Math.round(rig.jackpotStage.projectPoint(0, -1.6, 13.35, innerWidth, innerHeight).y),
      },
    }));
    console.log('V2 checks (after 3s idle soak):', checks);
    assert.equal(checks.bank, 80, `fresh session must stay calm at BANK 80 with zero premature drops, got ${checks.bank}`);
    assert.equal(checks.won, 0, `expected 0 coins dropped during 3s idle, got ${checks.won}`);
    assert.equal(checks.lost, 0, `expected 0 coins lost during 3s idle, got ${checks.lost}`);
    assert.equal(checks.hasShop, false, 'Shop must be completely removed');
    assert.equal(checks.hasDupHud, false, 'Duplicate level HUD must be completely removed');
    assert.equal(checks.hasPinball, false);
    assert.equal(checks.hasReels, true);
    assert.equal(checks.hasStage, true);
    assert.equal(checks.canvases, 1);
    assert.ok(checks.disks >= 750, `expected 750+ coin instances, got ${checks.disks}`);
    assert.ok(checks.upperStock >= 75 && checks.upperStock <= 95, `unexpected opening upper tray stock: ${checks.upperStock}`);
    assert.equal(checks.upperStacked, 0, 'the open tray should start as a single layer');
    assert.equal(ranked.length, 0);

    // Verify flying coins launch straight from exact word positions (L/C/R), capture mid-flight,
    // and hand off cleanly into real PhysX coins on the elevated upper deck!
    const launch = await page.evaluate(() => {
      const t = rig.jackpotTable;
      const before = t.disks.length;
      const exitsBefore = t.won + t.lost;
      const r = g.koi;
      const targets = [];
      for (const [mx, my, tier] of [[0.30, 0.22, 'silver'], [0.50, 0.36, 'gold'], [0.70, 0.16, 'common']]) {
        const tgt = t.wordTarget(mx, false);
        targets.push(Number(tgt.x.toFixed(2)));
        r.mints.push({ x: mx, y: my, width: 0.1, height: 0.05, text: 'test', tier });
        r.pending++;
        t.update(1 / 60, r, false);
      }
      return { before, exitsBefore, flying: rig.jackpotCab.flyingCount, targets };
    });
    console.log('Word coin flying launch:', launch);
    assert.equal(launch.flying, 3);
    const rigPegCheck = await page.evaluate(() => rig.jackpotCab.pegCount);
    assert.ok(rigPegCheck >= 40, `expected >= 40 chrome pegs on slot wall, got ${rigPegCheck}`);
    assert.ok(launch.targets[0] < -5 && Math.abs(launch.targets[1]) < 0.5 && launch.targets[2] > 5);
    await page.waitForTimeout(360);
    await page.screenshot({ path: path.join(out, 'v3-desktop-flying-coins.png') });
    await page.waitForFunction(() => rig.jackpotCab.flyingCount === 0, null, { timeout: 4500 });
    const landed = await page.evaluate(() => ({ flying: rig.jackpotCab.flyingCount, after: rig.jackpotTable.disks.length, exitsAfter: rig.jackpotTable.won + rig.jackpotTable.lost }));
    console.log('Word coin landed:', landed);
    assert.equal(landed.flying, 0);
    assert.ok(landed.after + (landed.exitsAfter - launch.exitsBefore) >= launch.before + 3, 'all 3 pegboard coins must materialize as real PhysX coins on deck 1');

    // 1. Desktop Idle (showing real 3D PBR two-deck coin pusher + angled brass funnel + shadows)
    await page.screenshot({ path: path.join(out, 'v2-desktop-idle.png') });

    // 2. REAL 1,500-COIN 777 JACKPOT CASCADE: all 1,500 coins drop vertically from the top chute
    //    as 100% REAL PhysX coins, follow both decks & towers, and pour off the front lip!
    const bankBefore = await page.evaluate(() => g.koi.treasure);
    await page.evaluate(() => {
      const s = rig.wheel;
      g.koi.pace.wpm = 108; g.koi.pace.average = 108;
      // Exact 7 | 7 | 7 stop indices on JACKPOT_STRIPS: [0, 1, 3]
      s.busy = true; s.stopped = 3; s.position = [0, 1, 3]; s.velocity = [0, 0, 0];
      s.match = [true, true, true]; s.celebrating = true; s.settleLeft = 0.55;
      s.winFlash = 1.0; s.result = '777 +1500'; s.lastMult = 10; s.age = 2.0;
      g.koi.jackpot.showerQueue = 1500;
      g.koi.jackpot.payoutQueue = 1500;
      g.koi.jackpot.celebrating = true;
    });
    await page.waitForTimeout(2600);
    const midCascade = await page.evaluate(() => {
      const ys = rig.jackpotTable.disks.map(d => d.y);
      return {
        bankMid: g.koi.treasure,
        showerQueue: g.koi.jackpot.showerQueue,
        payoutQueue: g.koi.jackpot.payoutQueue,
        disks: rig.jackpotTable.disks.length,
        maxY: Number(Math.max(...ys).toFixed(2)),
        won: rig.jackpotTable.won,
        lost: rig.jackpotTable.lost,
        hasRainMeshes: !!rig.jackpotStage.rainMeshes,
      };
    });
    console.log('Mid 1,500-coin real PhysX cascade:', midCascade);
    assert.equal(midCascade.hasRainMeshes, false, 'fake non-colliding rainMeshes must be removed');
    const cap = await page.evaluate(async () => (await import('/jackpot-table.js')).JP_WORD_CAPACITY);
    assert.ok(midCascade.disks <= cap, `expected real PhysX cap <= ${cap}, got ${midCascade.disks}`);
    assert.ok(midCascade.maxY <= 4.1, `coins must drop straight down from chute (<= 4.1), not shoot skyward: ${midCascade.maxY}`);
    assert.ok(midCascade.showerQueue < 1320, `expected continuous non-stop flow (>180 dropped in 2.6s), got ${1500 - midCascade.showerQueue}`);
    assert.ok(midCascade.bankMid > bankBefore, 'bank must count UP live as real coins drop from chute');
    await page.screenshot({ path: path.join(out, 'v2-desktop-win-shower.png') });

    // Confirm a typed gold word (3 coins) launches IMMEDIATELY even during a full jackpot cascade!
    const wordDuringJackpot = await page.evaluate(() => {
      const beforeMints = g.koi.mints.length;
      g.koi.focus = { ...g.koi.focus, x: 0.5, y: 0.25 };
      g.koi.finish('gold', true, 'gold ');
      return { beforeMints, queued: g.koi.mints.length };
    });
    assert.equal(wordDuringJackpot.queued - wordDuringJackpot.beforeMints, 3, 'gold word must enqueue 3 silver coins');
    await page.waitForTimeout(80);
    const wordLaunched = await page.evaluate(() => ({ queuedLeft: g.koi.mints.length, flying: rig.jackpotCab.flyingCount }));
    assert.equal(wordLaunched.queuedLeft, 0, 'gold word coins must launch immediately even mid-jackpot');
    console.log('Word coins during jackpot:', { wordDuringJackpot, wordLaunched });

    // 3. Let the real PhysX avalanche run on: the constant-speed shelf rakes the upper pile over its
    //    lip at a steady pace instead of shaking it off, so the first front-lip payouts arrive a few
    //    seconds later. Poll until the cascade pays, asserting the pour never stalls in between.
    let flowCheck = null, droppedMore = 0;
    for (let waited = 0; waited < 20000; waited += 1000) {
      await page.waitForTimeout(1000);
      flowCheck = await page.evaluate(() => ({
        celebrating: rig.wheel.celebrating,
        winFlash: rig.wheel.winFlash,
        match: rig.wheel.match,
        bankNow: g.koi.treasure,
        showerQueue: g.koi.jackpot.showerQueue,
        payoutQueue: g.koi.jackpot.payoutQueue,
        won: rig.jackpotTable.won,
        lost: rig.jackpotTable.lost,
        disks: rig.jackpotTable.disks.length,
      }));
      droppedMore = midCascade.showerQueue - flowCheck.showerQueue;
      if (flowCheck.won + flowCheck.lost > 100) break;
    }
    console.log('Peak flow + flash calm check:', flowCheck);
    assert.equal(flowCheck.celebrating, false, 'slot strobe must calm down after 4.5s even during huge pour');
    assert.equal(flowCheck.winFlash, 0, 'flashing must stop cleanly');
    console.log('Non-stop coins dropped in poll window:', droppedMore);
    assert.ok(droppedMore >= 200, `expected continuous non-stop avalanche (no batch pauses!), got only ${droppedMore}`);
    assert.ok(flowCheck.won + flowCheck.lost > 100, `real PhysX coins must cascade off front lip, got won=${flowCheck.won} lost=${flowCheck.lost}`);
    assert.ok(flowCheck.bankNow > midCascade.bankMid, 'bank must keep climbing as more real coins drop');
    await page.screenshot({ path: path.join(out, 'v2-desktop-cascade-flow.png') });

    // Verify FULL coin + machine state persistence across a real browser refresh mid-avalanche!
    const snapBytes = await page.evaluate(() => (localStorage.getItem('kr_machine_v6') || '').length);
    const beforeReload = await page.evaluate(() => ({
      bank: g.koi.treasure,
      disks: rig.jackpotTable.disks.length,
      won: rig.jackpotTable.won,
      lost: rig.jackpotTable.lost,
      showerQueue: g.koi.jackpot.showerQueue,
      payoutQueue: g.koi.jackpot.payoutQueue,
      upperFace: Number(rig.jackpotTable.upperFace.toFixed(2)),
    }));
    console.log('Before mid-avalanche reload:', { ...beforeReload, snapKB: +(snapBytes / 1024).toFixed(1) });
    assert.ok(snapBytes > 1000 && snapBytes < 200000, `expected compact kr_machine_v6 snapshot, got ${snapBytes}B`);
    await page.reload();
    await page.waitForFunction(() => window.g?.words.length && window.rig?.jackpotStage, null, { timeout: 15000 });
    const afterReload = await page.evaluate(() => ({
      bank: g.koi.treasure,
      disks: rig.jackpotTable.disks.length,
      won: rig.jackpotTable.won,
      lost: rig.jackpotTable.lost,
      showerQueue: g.koi.jackpot.showerQueue,
      payoutQueue: g.koi.jackpot.payoutQueue,
      upperFace: Number(rig.jackpotTable.upperFace.toFixed(2)),
    }));
    console.log('After mid-avalanche reload:', afterReload);
    assert.ok(Math.abs(afterReload.showerQueue - beforeReload.showerQueue) <= 25, `showerQueue must resume cleanly (${beforeReload.showerQueue} -> ${afterReload.showerQueue})`);
    assert.ok(afterReload.won >= beforeReload.won && afterReload.won - beforeReload.won <= 20, `won counter must resume cleanly (${beforeReload.won} -> ${afterReload.won})`);
    assert.ok(afterReload.lost >= beforeReload.lost && afterReload.lost - beforeReload.lost <= 20, `lost counter must resume cleanly (${beforeReload.lost} -> ${afterReload.lost})`);
    assert.ok(afterReload.bank >= beforeReload.bank && afterReload.bank - beforeReload.bank <= 140, `BANK must resume without phantom jump (${beforeReload.bank} -> ${afterReload.bank})`);

    // Flush remaining queue cleanly (testing unload safety) and verify exact balance + localStorage!
    const postWin = await page.evaluate(() => {
      g.koi.jackpot.flushPayout(g.koi);
      return {
        bank: g.koi.treasure,
        savedCoins: Number(localStorage.getItem('kr_coins_v1')),
        payoutQueue: g.koi.jackpot.payoutQueue,
        showerQueue: g.koi.jackpot.showerQueue,
        disks: rig.jackpotTable.disks.length,
      };
    });
    console.log('Post-flush state:', postWin);
    assert.equal(postWin.payoutQueue, 0);
    assert.equal(postWin.showerQueue, 0);
    assert.ok(postWin.bank >= bankBefore + 1500, `expected >= 1500 coins credited, got ${postWin.bank - bankBefore}`);
    assert.equal(postWin.savedCoins, postWin.bank, 'localStorage kr_coins_v1 must match live bank');
    await page.screenshot({ path: path.join(out, 'v2-desktop-after-win.png') });

    // 4. Mobile 390x844
    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    mobile.on('pageerror', e => errors.push('mobile:' + e));
    await mobile.goto(base + '/?pusher=5');
    await mobile.waitForFunction(() => document.body.classList.contains('koi-jackpot'), null, { timeout: 15000 });
    await mobile.waitForTimeout(1200);
    await mobile.screenshot({ path: path.join(out, 'v2-mobile.png') });
    await mobile.close();

    // 5. Real PBR 3D frame-time benchmark (4s active loop)
    const bp = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await bp.route('**/game.js', async route => {
      const response = await route.fetch();
      const body = (await response.text())
        .replace('const safeResume = () => {', 'window.g=game;const safeResume = () => {')
        .replace('this._boundAnimate = this.animate.bind(this);',
          'this._boundAnimate = t => { const s=performance.now(); this.animate(t); if(window.measuring) window.cpu.push(performance.now()-s); };');
      await route.fulfill({ response, body });
    });
    await bp.goto(base + '/?pusher=5');
    await bp.waitForFunction(() => window.g?.words.length, null, { timeout: 15000 });
    await bp.waitForTimeout(1000);
    const metrics = await bp.evaluate(async () => {
      window.cpu = [];
      const frames = []; let last;
      g.koi.spins = 2;
      if (g.koi.jackpot) { g.koi.jackpot.queueStreak(95); g.koi.jackpot.queueStreak(95); }
      const start = performance.now(); window.measuring = true;
      await new Promise(resolve => {
        function tick(now) {
          if (last !== undefined) frames.push(now - last); last = now;
          if (now - start < 4000) requestAnimationFrame(tick); else resolve();
        }
        requestAnimationFrame(tick);
      });
      window.measuring = false;
      const stat = a => { a.sort((x, y) => x - y); return { n: a.length, meanMs: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2), p95Ms: +a[Math.floor(a.length * 0.95)].toFixed(2) }; };
      return { frame: stat(frames), cpu: stat(window.cpu) };
    });
    console.log('V2 PBR 3D benchmark:', JSON.stringify(metrics, null, 2));
    await bp.close();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
