// Local, deterministic browser benchmark. Instrumentation is never shipped.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
  const base = process.env.KR_TEST_URL || 'http://localhost:3000';
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: !process.env.DISPLAY, args: ['--no-sandbox', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/pusher-machine.js', async route => {
      const response = await route.fetch();
      let body = (await response.text()).replace('this.buildEnvironment();', 'window.__machine = this; this.buildEnvironment();');
      assert.ok(body.includes('window.__machine'));
      if (process.env.KR_PERF_BASELINE === '1') {
        // Reproduce only the pre-optimization paths in the fetched test copy.
        for (const call of ['deduplicateHullEdges(this.cylinder);', 'deduplicateHullEdges(shape.convexPolyhedronRepresentation);']) {
          assert.ok(body.includes(call)); body = body.replaceAll(call, '');
        }
        assert.ok(body.includes('this.world.step(dt);'));
        body = body.replace('this.world.step(dt);', 'for (const c of this.coins) c.body.wakeUp(); this.world.step(dt);');
        body = body.replace('if (dt === 0)\n            return;', '');
      }
      await route.fulfill({ response, body });
    });
    await page.route('**/game.js', async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace('const safeResume = () => {', 'window.__game = game; const safeResume = () => {');
      await route.fulfill({ response, body });
    });
    await page.addInitScript(() => {
      let seed = 195;
      Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      localStorage.clear();
      localStorage.setItem('language', 'english');
      localStorage.setItem('WPM', '40');
    });
    await page.goto(base + '/?pusher=1', { waitUntil: 'networkidle' });
    await page.bringToFront();
    await page.waitForFunction(() => window.__machine && window.__game?.words.length);
    const celebration = process.env.KR_PERF_CELEBRATION === '1';
    const result = await page.evaluate(async celebration => {
      const m = window.__machine, g = window.__game;
      g.pauseGame(); // Isolated work below, then resume the real game's RAF.
      const { PusherPhysics } = await import('/pusher-machine.js');
      // Fresh identical board and drop RNG, independent of page-load timing.
      m.physics.dispose();
      m.physics = new PusherPhysics(() => {});
      let seed = 195;
      Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      const gl = m.renderer.getContext();
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      const summarize = values => {
        values.sort((a, b) => a - b);
        return { mean: values.reduce((a, b) => a + b, 0) / values.length, p50: values[Math.floor(values.length * .5)], p95: values[Math.floor(values.length * .95)] };
      };
      const physics = [];
      m.physics.world.doProfiling = true;
      const profile = {};
      for (let i = 0; i < 360; i++) {
        if (i % 6 === 0) m.dropCoin();
        const start = performance.now();
        m.physics.update(1 / 60);
        physics.push(performance.now() - start);
        for (const [key, value] of Object.entries(m.physics.world.profile)) profile[key] = (profile[key] || 0) + value / 360;
      }
      m.physics.world.doProfiling = false;
      m.sync(); m.resize();
      const render = { ...m.renderer.info.render };
      const samples = [], update = [], physicsLive = [], renderLive = [];
      const originalUpdate = m.update.bind(m), originalPhysics = m.physics.update.bind(m.physics), originalRender = m.renderer.render.bind(m.renderer);
      m.update = dt => { const start = performance.now(); originalUpdate(dt); if (dt > 0) update.push(performance.now() - start); };
      m.physics.update = dt => { const start = performance.now(); originalPhysics(dt); if (dt > 0) physicsLive.push(performance.now() - start); };
      m.renderer.render = (...args) => { const start = performance.now(); originalRender(...args); renderLive.push(performance.now() - start); };
      for (const w of g.words) w.y = -10000;
      // Drain the RAF timestamp queued before the synchronous physics fixture.
      // Otherwise its stale timestamp contaminates the live frame interval.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (celebration) {
        m.feedback('gold'); g.pusherFree = 32;
        const w = g.words[0];
        w.y = 170; g.syncWordSprite(w);
        g.pusherEffects.complete({ sprite: w.sprite, tier: 'gold', earned: 5, burstTier: 'gold' });
      }
      g.resumeGame();
      await new Promise(resolve => {
        let previous, start;
        function frame(t) {
          start ??= t;
          if (previous !== undefined) samples.push(t - previous);
          previous = t;
          if (t - start >= 5000) resolve(); else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
      g.pauseGame();
      return { celebration, pendingFreeDrops: g.pusherFree, gpu, viewport: [innerWidth, innerHeight], pixelRatio: m.renderer.getPixelRatio(), render, stats: m.stats(), isolatedPhysicsMs: summarize(physics), cannonProfileMeanMs: profile, realGame: { frames: samples.length, frameMs: summarize(samples), machineUpdateMs: summarize(update), physicsMs: summarize(physicsLive), renderSubmitMs: summarize(renderLive) } };
    }, celebration);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify(result, null, 2));
    if (process.env.KR_PERF_OUTPUT) fs.writeFileSync(process.env.KR_PERF_OUTPUT, JSON.stringify(result, null, 2));
    if (process.env.KR_PERF_SCREENSHOT) await page.screenshot({ path: process.env.KR_PERF_SCREENSHOT });
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
