const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

class Element {
  constructor(tag, document) { this.tagName = tag; this.ownerDocument = document; this.children = []; this.dataset = {}; this.style = { setProperty() {} }; this.attrs = {}; this.listeners = {}; this.hidden = false; this.writes = 0; this._text = ''; }
  set textContent(value) { this._text = value; this.writes++; }
  get textContent() { return this._text; }
  append(...nodes) { for (const n of nodes) { n.parentNode = this; this.children.push(n); } }
  setAttribute(k, v) { this.attrs[k] = String(v); this.writes++; }
  getAttribute(k) { return this.attrs[k]; }
  addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
  remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(n => n !== this); }
  contains(node) { return this === node || this.children.some(n => n.contains(node)); }
  focus() { this.ownerDocument.activeElement = this; }
  dispatch(type, data = {}) { const event = { target: this, key: '', shiftKey: false, stopPropagation() { this.stopped = true; }, preventDefault() { this.prevented = true; }, ...data }; for (const fn of this.listeners[type] || []) fn(event); return event; }
}
function setup(extra = {}) {
  const document = { createElement(tag) { return new Element(tag, this); }, activeElement: null };
  document.body = new Element('body', document);
  document.getElementById = id => { const walk = n => n.id === id ? n : n.children.map(walk).find(Boolean); return walk(document.body); };
  const timers = new Map(); let next = 0;
  const context = { document, console, exports: {}, setTimeout(fn) { timers.set(++next, fn); return next; }, clearTimeout(id) { timers.delete(id); }, window: {}, Math, Number, ...extra };
  const code = ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname, '../public/arcade-ui.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  vm.runInNewContext(code, context);
  const calls = []; const callbacks = Object.fromEntries(['Replay', 'Exit', 'Pause', 'Resume'].map(k => ['on' + k, () => calls.push(k)]));
  const ui = new context.exports.ArcadeUI(callbacks);
  return { ui, document, get: document.getElementById, timers, calls };
}
const snapshot = overrides => ({ score: 0, combo: 0, bestCombo: 0, heat: 0, feverRemainingMs: 0, fever: false, multiplier: 1, slots: [], words: 0, rareWords: 0, lastReward: '', ...overrides });

test('updates actual symbols, formats score, announces no RAF changes and dirty-checks fever tenths', () => {
  const { ui, get } = setup(); ui.setActive(true);
  const s = snapshot({ score: 1234, combo: 5, multiplier: 2, heat: 40, slots: ['bolt'] });
  ui.update(s, false, { rare: true, symbol: 'star' });
  assert.equal(get('arcade-score').textContent, '1,234');
  assert.equal(get('arcade-combo').textContent, '5');
  assert.equal(get('arcade-multiplier').textContent, '×2');
  assert.deepEqual(get('arcade-slots').children.map(n => n.textContent), ['ϟ', '·', '·']);
  assert.equal(get('arcade-heat').getAttribute('aria-valuenow'), '40');
  const nodes = []; const walk = n => { nodes.push(n); n.children.forEach(walk); }; walk(get('arcade-root'));
  const before = nodes.reduce((sum, n) => sum + n.writes, 0);
  for (let i = 0; i < 100; i++) ui.update({ ...s }, false, { rare: true, symbol: 'star' });
  assert.equal(nodes.reduce((sum, n) => sum + n.writes, 0), before);
  assert.equal(get('arcade-event').textContent, '');
  ui.update(snapshot({ fever: true, feverRemainingMs: 7999 }), false);
  assert.equal(get('arcade-fever').textContent, 'Fever · 8.0s');
  const writes = get('arcade-fever').writes;
  ui.update(snapshot({ fever: true, feverRemainingMs: 7998 }), false);
  assert.equal(get('arcade-fever').writes, writes);
  ui.update(snapshot({ fever: true, feverRemainingMs: 7899 }), true);
  assert.equal(get('arcade-fever').textContent, 'Fever · 7.9s · paused');
});

test('rewards stay bounded, use text only, clear on pause/reset and never sound by default', () => {
  const { ui, get, timers } = setup(); ui.setActive(true);
  for (let i = 0; i < 100; i++) ui.reward({ points: 20, label: '<img onerror=oops>', rare: true, matched: false, feverStarted: false }, -20, 200);
  assert.equal(get('arcade-rewards').children.length, 8);
  assert.equal(timers.size, 8);
  assert.equal(get('arcade-event').textContent, '<img onerror=oops>');
  assert.equal(get('arcade-rewards').children[0].textContent, '+20');
  for (const fn of [...timers.values()]) fn();
  assert.equal(get('arcade-rewards').children.length, 0);
  ui.reward({ points: 5, label: 'Clean', rare: false }, 50, 50);
  ui.update(snapshot(), true);
  assert.equal(get('arcade-rewards').children.length, 0);
  ui.reset();
  assert.equal(get('arcade-event').textContent, '');
  ui.dispose(); assert.equal(get('arcade-root'), undefined);
});

test('rules pause/resume once, keyboard events are isolated and summary has focus and callbacks', () => {
  const { ui, get, document, calls } = setup(); ui.setActive(true);
  get('arcade-rules').focus(); get('arcade-rules').dispatch('click');
  assert.equal(get('arcade-rules-dialog').hidden, false);
  assert.equal(get('arcade-root').dataset.modal, 'true');
  assert.equal(get('arcade-hud').inert, true);
  assert.equal(get('arcade-pause').disabled, true);
  get('arcade-pause').dispatch('click');
  assert.deepEqual(calls, ['Pause']);
  assert.equal(get('arcade-rules').getAttribute('aria-expanded'), 'true');
  const key = get('arcade-root').dispatch('keydown', { key: 'a' }); assert.equal(key.stopped, true);
  get('arcade-rules-close').dispatch('click');
  assert.deepEqual(calls, ['Pause', 'Resume']);
  assert.equal(document.activeElement, get('arcade-rules'));
  ui.finish(snapshot({ score: 321, bestCombo: 8, words: 20, rareWords: 3 }), 400, false);
  assert.equal(get('arcade-summary').hidden, false);
  assert.equal(get('arcade-summary').getAttribute('aria-modal'), 'true');
  assert.equal(document.activeElement, get('arcade-replay'));
  assert.equal(get('arcade-summary-score').textContent, '321');
  assert.equal(get('arcade-summary-best').textContent, '400');
  get('arcade-replay').dispatch('click'); get('arcade-exit').dispatch('click');
  assert.deepEqual(calls, ['Pause', 'Resume', 'Replay', 'Exit']);
  ui.reset(); assert.equal(get('arcade-summary').hidden, true);
  ui.update(snapshot(), true); get('arcade-rules').dispatch('click'); get('arcade-rules-close').dispatch('click');
  assert.deepEqual(calls, ['Pause', 'Resume', 'Replay', 'Exit']);
});

test('audio requires a trusted opt-in, caps concurrent voices, and stops tails when paused', () => {
  let audio; const voices = [];
  class AudioContext {
    constructor() { audio = this; this.currentTime = 0; this.state = 'running'; }
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
    createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {} }; }
    createOscillator() { const voice = { frequency: { setValueAtTime() {} }, connect() {}, disconnect() {}, start() {}, stop(at) { if (at === undefined) this.stopped = true; } }; voices.push(voice); return voice; }
  }
  const { ui, get } = setup({ AudioContext }); ui.setActive(true);
  const r = { points: 20, label: 'Clean', rare: false };
  ui.reward(r, 50, 50); assert.equal(audio, undefined);
  get('arcade-sound').dispatch('click'); assert.equal(audio, undefined);
  get('arcade-sound').dispatch('click', { isTrusted: true });
  assert.equal(get('arcade-sound').getAttribute('aria-pressed'), 'true');
  for (let i = 0; i < 100; i++) { audio.currentTime += 0.1; ui.reward(r, 50, 50); }
  assert.equal(voices.length, 2);
  ui.update(snapshot(), true); assert.ok(voices.every(v => v.stopped));
  ui.setActive(false);
});

test('mounts inactive, sound off, sets active dataset and hides all UI on exit', () => {
  const { ui, get, document } = setup();
  assert.equal(get('arcade-hud').hidden, true);
  assert.equal(get('arcade-sound').getAttribute('aria-pressed'), 'false');
  ui.setActive(true);
  assert.equal(document.body.dataset.arcade, 'true');
  assert.equal(get('arcade-hud').hidden, false);
  ui.setActive(false);
  assert.equal(document.body.dataset.arcade, undefined);
  assert.equal(get('arcade-hud').hidden, true);
});
