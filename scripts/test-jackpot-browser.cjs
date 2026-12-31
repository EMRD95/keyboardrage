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

    await page.goto(base + '/?pusher=5');
    await page.waitForFunction(() => window.g?.words.length && window.rig?.jackpotStage, null, { timeout: 15000 });
    await page.waitForTimeout(1200);

    const checks = await page.evaluate(() => ({
      theme: g.theme,
      bank: g.koi.treasure,
      hasJackpot: !!g.koi.jackpot,
      hasPinball: !!g.scene.getObjectByName('koi-pinball'),
      hasReels: !!g.scene.getObjectByName('jackpot-reels'),
      hasStage: !!rig.jackpotStage,
      disks: rig.jackpotTable.disks.length,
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
    console.log('V2 checks:', checks);
    assert.equal(checks.hasPinball, false);
    assert.equal(checks.hasReels, true);
    assert.equal(checks.hasStage, true);
    assert.equal(checks.canvases, 1);
    assert.ok(checks.disks >= 950, `expected 950+ REAL live small PhysX coins, got ${checks.disks}`);
    assert.equal(ranked.length, 0);

    // Verify flying coins launch straight from exact word positions (L/C/R), capture mid-flight,
    // and hand off cleanly into real PhysX coins on the elevated upper deck!
    const launch = await page.evaluate(() => {
      const t = rig.jackpotTable;
      const before = t.disks.length;
      const r = g.koi;
      const targets = [];
      for (const [mx, my, tier] of [[0.30, 0.22, 'silver'], [0.50, 0.36, 'gold'], [0.70, 0.16, 'common']]) {
        const tgt = t.wordTarget(mx, false);
        targets.push(Number(tgt.x.toFixed(2)));
        r.mints.push({ x: mx, y: my, width: 0.1, height: 0.05, text: 'test', tier });
        r.pending++;
        t.update(1 / 60, r, false);
      }
      return { before, flying: rig.jackpotCab.flyingCount, targets };
    });
    console.log('Word coin flying launch:', launch);
    assert.equal(launch.flying, 3);
    assert.ok(launch.targets[0] < -5 && Math.abs(launch.targets[1]) < 0.5 && launch.targets[2] > 5);
    await page.waitForTimeout(95);
    await page.screenshot({ path: path.join(out, 'v3-desktop-flying-coins.png') });
    await page.waitForTimeout(420);
    const landed = await page.evaluate(() => ({ flying: rig.jackpotCab.flyingCount, after: rig.jackpotTable.disks.length }));
    console.log('Word coin landed:', landed);
    assert.equal(landed.flying, 0);
    assert.ok(landed.after >= launch.before + 3, 'all 3 flying coins must materialize as real PhysX coins');

    // 1. Desktop Idle (showing real 3D PBR two-deck coin pusher + angled brass funnel + shadows)
    await page.screenshot({ path: path.join(out, 'v2-desktop-idle.png') });

    // 2. Real Win Celebration: 777 fountain shower pouring real PhysX coins off the brass chute onto the upper deck!
    await page.evaluate(() => {
      const s = rig.wheel;
      g.koi.pace.wpm = 108; g.koi.pace.average = 108;
      s.busy = true; s.stopped = 3; s.position = [0, 0, 0]; s.velocity = [0, 0, 0];
      s.match = [true, true, true]; s.celebrating = true; s.settleLeft = 0.5;
      s.winFlash = 1.0; s.result = '777 +960'; s.lastMult = 8; s.age = 2.0;
      g.koi.treasure = 1010;
      g.koi.jackpot.showerQueue = 42;
      g.koi.jackpot.celebrating = true;
    });
    await page.waitForTimeout(750);
    await page.screenshot({ path: path.join(out, 'v2-desktop-win-shower.png') });

    // 3. Verify flashing stops cleanly once shower coins finish!
    await page.waitForFunction(() => !rig.wheel.celebrating && rig.wheel.winFlash === 0 && rig.wheel.match.every(v => !v), null, { timeout: 8000 });
    await page.waitForTimeout(250);
    const postWin = await page.evaluate(() => ({
      celebrating: rig.wheel.celebrating,
      busy: rig.wheel.busy,
      winFlash: rig.wheel.winFlash,
      match: rig.wheel.match,
      showerQueue: g.koi.jackpot.showerQueue,
      disks: rig.jackpotTable.disks.length,
    }));
    console.log('Post-win quiet state:', postWin);
    assert.equal(postWin.celebrating, false);
    assert.equal(postWin.busy, false);
    assert.equal(postWin.winFlash, 0);
    assert.deepEqual(postWin.match, [false, false, false]);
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
