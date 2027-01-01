const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = new URL('/?pusher=5', process.env.KR_TEST_URL || 'http://127.0.0.1:3000');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=gl'] });
  try {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport });
      const errors = [];
      page.on('pageerror', e => errors.push(String(e)));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      await page.route('**/koi-machine.js', async route => {
        const response = await route.fetch();
        const at = 'const motion = window.matchMedia';
        const source = await response.text();
        assert.ok(source.includes(at));
        await route.fulfill({ response, body: source.replace(at, 'window.cab=jackpotCab;' + at) });
      });
      await page.goto(url.href);
      await page.waitForFunction(() => window.cab?.rect);
      const results = await page.evaluate(async () => {
        const c = window.cab;
        const { towerNotch } = await import('/jackpot.js');
        const { rect: r, coinR } = c;
        const left = r.cx - r.winW / 2;
        const { center, halfWidth } = towerNotch(2, r.winW, coinR);
        const x = left + center, margin = halfWidth - coinR;
        const bottom = r.winBottom - 2;
        const top = bottom - (2 * coinR + 8);
        c.setChaserIdxForTest(2);
        function fall(startX, vx, y = top - .8) {
          const coin = { x: startX, y, px: startX, py: y, vx, vy: 150, age: 0, tier: 'common', isJackpot: false, value: 1 };
          c.flying.push(coin);
          let contained = 0, reflected = false, landed = -2;
          for (let i = 0; i < 80 && c.flying.includes(coin); i++) {
            c.updateFlying(1 / 120, (...args) => { landed = args[6]; return true; });
            if (coin.y - coinR >= top && coin.y + coinR <= bottom && Math.abs(coin.x - x) <= margin + 1e-6) contained++;
            if (coin.vx < 0) reflected = true;
          }
          return { contained, reflected, landed };
        }
        const graze = fall(x + margin + 1, 0);
        const straight = fall(x, 0);
        const bank = fall(x, 54);
        const lastRow = c.pegs.filter(p => p.row === 4);
        const startY = lastRow[0].y - coinR - c.pegR - .5;
        const lanes = Array.from({ length: 5 }, (_, slot) => {
          c.setChaserIdxForTest(slot);
          const mid = left + towerNotch(slot, r.winW, coinR).center;
          return fall(mid, 0, startY).landed;
        });
        return { graze, straight, bank, lanes };
      });
      console.log(viewport, results);
      assert.deepEqual(results.lanes, [0, 1, 2, 3, 4], 'each pipe must have a clear approach through the bottom peg row');
      assert.equal(results.graze.landed, -1);
      assert.ok(results.straight.contained > 0, 'full disc must be visible inside both rails before validation');
      assert.equal(results.straight.landed, 2);
      assert.ok(results.bank.reflected && results.bank.contained > 0, 'a coin entering at an angle must bounce off the inside wall');
      assert.equal(results.bank.landed, 2);
      await page.evaluate(() => {
        const c = window.cab;
        const { rect: r, coinR } = c;
        const y = r.winBottom - 2 - coinR - 4;
        c.flying.push({ x: r.cx, y, px: r.cx, py: y, vx: 0, vy: 150, age: 0,
          tier: 'common', isJackpot: false, value: 1 });
        c.updateFlying(0, () => true);
        c.updateFlying = () => {};
        const sync = c.syncTowerBar.bind(c);
        c.syncTowerBar = dt => sync(dt, [false, true, true, false, false], false, false);
      });
      if (process.env.KR_OUTPUT) await page.screenshot({ path: path.join(process.env.KR_OUTPUT, `rails-${viewport.width}.png`) });
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
