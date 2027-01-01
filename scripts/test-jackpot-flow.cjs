// Real browser jackpot admission, hard-cap and conservation regression.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const output = process.env.KR_OUTPUT;
const base = new URL(process.env.KR_TEST_URL || 'http://127.0.0.1:3000');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname));
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=gl'] });
  try {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
      const errors = [];
      page.on('pageerror', e => errors.push(String(e)));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      for (const [file, at, hook] of [
        ['game', 'const safeResume = () => {', 'window.g=game;'],
        ['koi-machine', 'const motion = window.matchMedia', 'window.rig={jackpotTable,jackpotStage,jackpotCab};'],
      ]) {
        await page.route(`**/${file}.js`, async route => {
          const response = await route.fetch();
          const source = await response.text();
          assert.ok(source.includes(at));
          await route.fulfill({ response, body: source.replace(at, hook + at) });
        });
      }
      await page.goto(new URL('/?pusher=5', base).href);
      await page.waitForFunction(() => window.g?.words.length && window.rig?.jackpotCab);
      if (output) {
        fs.mkdirSync(output, { recursive: true });
        await page.screenshot({ path: path.join(output, `notches-${viewport.width}.png`) });
      }
      const trace = await page.evaluate(async () => {
        const { jackpotTable: t, jackpotCab: c } = rig;
        let seed = 8721;
        Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
        const { JP_CAPACITY, JP_WORD_CAPACITY } = await import('/jackpot-table.js');
        const j = g.koi.jackpot, initial = t.disks.length + t.won + t.lost;
        const stage = rig.jackpotStage;
        const origin = stage.projectPoint(0, 0, 12.6, innerWidth, innerHeight);
        const canvas = document.querySelector('#game canvas');
        const gl = canvas.getContext('webgl2');
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unavailable';
        // This fixture isolates the 777 feed from independent T-O-W-E-R awards.
        t.lockTowerLetter = () => 'ignored';
        const cpu = { step: 0, table: 0, scene: 0 };
        for (const [obj, method, key] of [[t.px, 'px_step', 'step'], [t, 'update', 'table'], [rig.jackpotStage, 'render', 'scene']]) {
          const original = obj[method];
          obj[method] = function (...args) {
            const before = performance.now();
            try { return original.apply(this, args); }
            finally { cpu[key] += performance.now() - before; }
          };
        }
        j.showerQueue = j.payoutQueue = 1500;
        let peak = 0, peakBoard = 0, maxGap = 0, underCapGap = 0, lastQueue = 1500, lastDrop = performance.now(), lastFrame = lastDrop;
        let minCreated = 1500, maxCreated = 0, cameraDrift = 0;
        const frames = [];
        const start = lastDrop, deadline = start + 45000;
        await new Promise(resolve => {
          function frame(now) {
            frames.push(now - lastFrame); lastFrame = now;
            const fixed = stage.projectPoint(0, 0, 12.6, innerWidth, innerHeight);
            cameraDrift = Math.max(cameraDrift, Math.hypot(fixed.x - origin.x, fixed.y - origin.y));
            const board = c.jackpotFlyingCount, population = t.disks.length + board;
            peak = Math.max(peak, population); peakBoard = Math.max(peakBoard, board);
            const created = population + t.won + t.lost - initial + j.showerQueue;
            minCreated = Math.min(minCreated, created); maxCreated = Math.max(maxCreated, created);
            if (j.showerQueue !== lastQueue || j.showerQueue > 0) {
              const gap = now - lastDrop;
              maxGap = Math.max(maxGap, gap);
              if (population < JP_CAPACITY) underCapGap = Math.max(underCapGap, gap);
              if (j.showerQueue !== lastQueue) { lastDrop = now; lastQueue = j.showerQueue; }
            }
            if ((!j.showerQueue && !board) || now >= deadline) resolve();
            else requestAnimationFrame(frame);
          }
          requestAnimationFrame(frame);
        });
        frames.sort((a,b) => a-b);
        return { gpu, peak, peakBoard, maxGap, underCapGap, minCreated, maxCreated, cameraDrift, rest: j.showerQueue,
          flying: c.jackpotFlyingCount, won: t.won, lost: t.lost, cap: JP_WORD_CAPACITY,
          seconds: (lastFrame - start)/1000, p95: frames[Math.floor(frames.length * .95)],
          cpuMsPerFrame: Object.fromEntries(Object.entries(cpu).map(([k, v]) => [k, +(v / frames.length).toFixed(2)])) };
      });
      console.log(viewport, trace);
      assert.deepEqual(errors, []);
      // Controlled screen-space paths, not a random-odds claim. The first handoff is rejected
      // by the receiver and retried at the same outlet, with no second grant or reroll.
      const gates = await page.evaluate(async () => {
        const { jackpotCab: c } = rig;
        const { towerNotch } = await import('/jackpot.js');
        c.setChaserIdxForTest(2);
        const { rect: r, coinR } = c;
        const { center, halfWidth } = towerNotch(2, r.winW, coinR);
        const mid = r.cx - r.winW / 2 + center;
        function fall(x) {
          const y = r.winBottom - 2 - (2 * coinR + 8) - .8;
          c.flying.push({ x, y, px: x, py: y, vx: 0, vy: 160, age: 0, tier: 'common', isJackpot: false, value: 1 });
          const hits = [];
          for (let i = 0; i < 30 && c.flying.length; i++) c.updateFlying(1 / 120, (...args) => {
            hits.push(args[6]);
            return hits.length === 2;
          });
          return hits;
        }
        return { edge: fall(mid + halfWidth - coinR + 1), center: fall(mid), remaining: c.flying.length };
      });
      assert.deepEqual(gates, { edge: [-1, -1], center: [2, 2], remaining: 0 });
      await page.close();
      assert.equal(trace.rest + trace.flying, 0, 'all admitted jackpot coins must drain');
      assert.ok(trace.maxGap <= 250, `jackpot stopped spawning for ${trace.maxGap.toFixed(0)}ms`);
      assert.ok(trace.peak > 1750 && trace.peak <= trace.cap, 'render more simultaneous coins without exceeding the reserve');
      assert.equal(trace.minCreated, 1500, 'no dropped coin can disappear before its recorded exit');
      assert.equal(trace.maxCreated, 1500, 'do not mint extra coins to hide a stall');
      assert.ok(trace.cameraDrift < .01, 'tower movement must not shake the whole cabinet');
    }
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
