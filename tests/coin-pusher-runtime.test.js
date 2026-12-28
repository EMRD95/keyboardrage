const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(document) {
  const file = path.join(__dirname, '../themes/coin-pusher.ts');
  assert.ok(fs.existsSync(file), 'coin-pusher theme adapter exists');
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', 'document', code)(
    () => { throw new Error('Machine must not import eagerly'); }, module, module.exports, document);
  return module.exports;
}

function fixture() {
  const document = { hidden: false, createElement: tag => element(tag) };
  function element(tag) {
    return { tagName: tag.toUpperCase(), style: {}, children: [], ownerDocument: document,
      appendChild(child) { this.children.push(child); child.parentNode = this; return child; },
      insertBefore(child, before) {
        assert.ok(this.children.includes(before));
        this.children.splice(this.children.indexOf(before), 0, child); child.parentNode = this;
      },
      remove() { if (this.parentNode) { const p = this.parentNode; p.children.splice(p.children.indexOf(this), 1); this.parentNode = null; } },
      clientWidth: 1280, clientHeight: 720
    };
  }
  const game = element('div'); game.id = 'game';
  const canvas = element('canvas'); game.appendChild(canvas);
  const machines = []; let imports = 0; const collected = [];
  class Machine {
    constructor(host, onCollect) {
      this.host = host; this.onCollect = onCollect; this.updates = []; this.drops = []; this.events = []; this.disposals = 0; this.sizes = [];
      host.appendChild(element('canvas')); machines.push(this);
    }
    resize() { this.sizes.push([this.host.clientWidth, this.host.clientHeight]); }
    update(dt) { this.updates.push(dt); }
    dropCoin(free) { this.drops.push(free); return true; }
    feedback(event) { this.events.push(event); }
    setCounters(state) { this.counters = {...state}; }
    resetEffects() { this.resets=(this.resets||0)+1; }
    dispose() { this.disposals++; this.host.children[0]?.remove(); }
  }
  const api = load(document);
  const context = { renderer: { domElement: canvas }, onCoinsCollected: n => collected.push(n) };
  const loader = async () => { imports++; return { PusherMachine: Machine }; };
  return { ...api, document, game, canvas, context, loader, Machine, machines, collected, imports: () => imports };
}

test('disposal releases a ready machine once and permanently disables the runtime', async () => {
  const f = fixture(); const r = f.createCoinPusherBackground(f.context, f.loader);
  await r.ready(); r.setVisible(true); const m = f.machines[0];
  r.dispose(); r.dispose(); r.setVisible(true);
  r.update({ deltaTime: 16 }); r.resize({}); r.feedback('word'); m.onCollect(7);
  assert.equal(r.dropCoin(), false); await r.ready();
  assert.equal(m.disposals, 1); assert.equal(m.host.parentNode, null); assert.equal(m.host.hidden, true);
  assert.deepEqual(m.updates, []); assert.deepEqual(m.events, []); assert.deepEqual(f.collected, []);
  assert.equal(f.game.children.length, 1); assert.equal(f.game.children[0], f.canvas);
  assert.equal(f.imports(), 1);
});

test('disposal during import or before readiness cannot construct a late machine or leave a host', async () => {
  const f = fixture(); let resolve; let calls = 0;
  const loader = () => { calls++; return new Promise(done => { resolve = done; }); };
  const r = f.createCoinPusherBackground(f.context, loader); r.setVisible(true);
  const ready = r.ready(); r.dispose(); resolve({ PusherMachine: f.Machine }); await ready;
  assert.equal(f.machines.length, 0); assert.equal(f.game.children.length, 1);
  const neverReady = f.createCoinPusherBackground(f.context, loader);
  neverReady.dispose(); await neverReady.ready();
  assert.equal(calls, 1); assert.equal(f.game.children.length, 1);
});

test('runtime gates gameplay and collection, clamps milliseconds, and resizes from the real host', async () => {
  const f = fixture(); const r = f.createCoinPusherBackground(f.context, f.loader);
  assert.equal(r.dropCoin(), false);
  r.feedback('word'); r.update({ deltaTime: 16 }); r.resize({ width: 1, height: 1 });
  await r.ready(); const m = f.machines[0];
  assert.equal(r.dropCoin(), false); m.onCollect(2); assert.deepEqual(f.collected, []);
  r.setVisible(true);
  assert.equal(r.dropCoin(), true); assert.equal(r.dropCoin(true), true);
  assert.deepEqual(m.drops, [false, true]);
  m.onCollect(3); assert.deepEqual(f.collected, [3]);
  for (const event of ['word', 'bonus', 'collect']) r.feedback(event);
  assert.deepEqual(m.events, ['word', 'bonus', 'collect']);
  for (const deltaTime of [16, 1000, 0, -10, NaN, Infinity]) r.update({ deltaTime });
  assert.deepEqual(m.updates, [.016, .05, 0, 0, 0, 0], 'zero dt still reaches render without physics time');
  m.host.clientWidth = 1500; m.host.clientHeight = 850;
  r.resize({ width: 100, height: 100 }); assert.deepEqual(m.sizes.at(-1), [1500, 850]);
  f.document.hidden = true; r.update({ deltaTime: 16 }); assert.equal(m.updates.length, 6);
  f.document.hidden = false; r.setVisible(false);
  r.update({ deltaTime: 16 }); r.feedback('bonus'); m.onCollect(9);
  assert.equal(r.dropCoin(), false); assert.equal(m.updates.length, 6);
  assert.deepEqual(m.events, ['word', 'bonus', 'collect']); assert.deepEqual(f.collected, [3]);
  r.setVisible(true); r.update({ deltaTime: 20 }); assert.equal(m.updates.at(-1), .02);
});

test('counter state survives lazy loading and hidden machine effects reset without a second HUD', async () => {
  const f=fixture(),r=f.createCoinPusherBackground(f.context,f.loader);
  const s={wallet:37,cleanProgress:2,silverProgress:2,goldProgress:2,queuedDrops:32,totalCollected:5};
  r.setCounters(s);s.wallet=999;
  await r.ready();const m=f.machines[0];
  assert.equal(m.counters.wallet,37,'adapter retains a state copy until import resolves');
  r.setVisible(true);r.feedback('gold');assert.equal(m.events.at(-1),'gold');
  r.setVisible(false);assert.equal(m.resets,1,'switching away clears old fireworks');
  r.resetEffects();assert.equal(m.resets,2);
  r.dispose();r.setCounters({...s,wallet:10});assert.equal(m.counters.wallet,37);
});

test('custom theme is inert until readiness and owns only a hidden background before the word canvas', async () => {
  const f = fixture();
  assert.equal(f.coinPusherTheme.id, 'coin-pusher');
  assert.equal(f.coinPusherTheme.label, 'Coin Pusher · PhysX (C/WASM)');
  assert.equal(f.coinPusherTheme.kind, 'three');
  assert.equal(f.coinPusherTheme.backgroundType, 'custom');
  assert.equal(f.coinPusherTheme.renderOrder, -95);
  assert.equal(typeof f.coinPusherTheme.createBackground, 'function');
  assert.equal(f.game.children.length, 1, 'module import does not create DOM');
  const runtime = f.createCoinPusherBackground(f.context, f.loader);
  const host = f.game.children[0];
  assert.equal(host.className, 'coin-pusher-background');
  assert.equal(host.hidden, true);
  assert.equal(f.game.children[1], f.canvas);
  assert.equal(f.imports(), 0);
  assert.equal(f.machines.length, 0);
  const ready = runtime.ready();
  assert.equal(runtime.ready(), ready, 'concurrent readiness shares one promise');
  await ready; await runtime.ready();
  assert.equal(f.imports(), 1); assert.equal(f.machines.length, 1);
  assert.equal(host.children.length, 1); assert.equal(host.children[0].tagName, 'CANVAS');
  assert.equal(host.hidden, true);
  runtime.setVisible(true); assert.equal(host.hidden, false);
});
