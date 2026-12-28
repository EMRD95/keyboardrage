const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const THREE = require('three');

function load() {
  const file = path.join(__dirname, '../public/pusher-word-effects.ts');
  assert.ok(fs.existsSync(file), 'word effects implementation exists');
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(require, module, module.exports);
  return module.exports.PusherWordEffects;
}

function source() {
  // A real Three texture with a DOM-free image, not a mocked texture/material.
  const image = { width: 160, height: 32, data: new Uint8Array(160 * 32 * 4) };
  const texture = new THREE.Texture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.offset.set(.1, .2);
  texture.repeat.set(.8, .7);
  const material = new THREE.SpriteMaterial({ map: texture, color: 0xaaccee, opacity: .85, rotation: .13 });
  const sprite = new THREE.Sprite(material);
  sprite.position.set(230, 350, 2);
  sprite.scale.set(160, 32, 1);
  sprite.center.set(.45, .6);
  return sprite;
}

function complete(effects, sprite, extras = {}) {
  effects.complete({ sprite, tier: 'common', earned: 0, burstTier: null, ...extras });
}

function ghosts(scene) { return scene.children.filter(child => child.isSprite); }

function sparkles(scene) { return scene.children.filter(child => child.isPoints); }

test('each clean completion carries one animated +1 glyph in the shared particle batch',()=>{
 const Effects=load(),scene=new THREE.Scene(),sprite=source(),effects=new Effects(scene);
 complete(effects,sprite);complete(effects,sprite,{tier:'silver',earned:2});
 const batch=sparkles(scene)[0],glyph=batch.geometry.getAttribute('glyph');
 assert.ok(glyph,'a procedural +1 uses the existing shared Points draw, not DOM or a new texture');
 const count=()=>Array.from(glyph.array.slice(0,batch.geometry.drawRange.count)).filter(x=>x===1).length;
 assert.equal(count(),2);const before=Array.from(batch.geometry.getAttribute('position').array);
 effects.update(0);assert.deepEqual(Array.from(batch.geometry.getAttribute('position').array),before);
 effects.update(.1);assert.equal(count(),2);assert.notDeepEqual(Array.from(batch.geometry.getAttribute('position').array),before);
 for(let i=0;i<8;i++)effects.update(.1);assert.equal(sparkles(scene).length,0);effects.dispose();
});

test('minting adds warm celebration and silver/gold bursts have distinct bounded sparkles in one draw', () => {
  const Effects = load(), sprite = source();
  function sample(extras) {
    const scene = new THREE.Scene(), effects = new Effects(scene);
    complete(effects, sprite, extras);
    const batch = sparkles(scene)[0];
    assert.ok(batch instanceof THREE.Points, 'sparkles use a real Points batch');
    assert.equal(sparkles(scene).length, 1);
    assert.ok(batch.geometry.drawRange.count > 0 && batch.geometry.drawRange.count <= 25);
    assert.equal(batch.material.depthTest, false);
    assert.equal(batch.material.depthWrite, false);
    assert.ok(batch.renderOrder > 0);
    const colors = batch.geometry.getAttribute('color');
    const result = { count: batch.geometry.drawRange.count, color: [colors.getX(0), colors.getY(0), colors.getZ(0)] };
    effects.dispose();
    return result;
  }
  const ordinary = sample({});
  const mint = sample({ earned: 1 });
  const silver = sample({ tier: 'silver', earned: 3, burstTier: 'silver' });
  const gold = sample({ tier: 'gold', earned: 10, burstTier: 'gold' });
  assert.ok(mint.count > ordinary.count);
  assert.ok(mint.color[0] > mint.color[2], 'minted coins use a warm gold accent');
  assert.ok(silver.color[2] > silver.color[0], 'silver is cool and readable');
  assert.ok(gold.color[0] > gold.color[2], 'gold is amber, not a white flash');
  assert.ok(silver.count > mint.count && gold.count > silver.count);
  assert.deepEqual(sample({ tier: 'gold', earned: Infinity, burstTier: 'gold' }), gold, 'bad payout cannot scale allocations');
});

test('sparkles animate in place with fixed-capacity buffers, freeze on pause, and release their owned draw resources', () => {
  const Effects = load(), scene = new THREE.Scene(), sprite = source(), effects = new Effects(scene);
  const sceneBackground = new THREE.Group(); scene.add(sceneBackground);
  complete(effects, sprite, { tier: 'gold', earned: 10, burstTier: 'gold' });
  const points = sparkles(scene)[0];
  assert.ok(points);
  const geometry = points.geometry, material = points.material;
  const positions = geometry.getAttribute('position'), alpha = geometry.getAttribute('alpha');
  const originalPositions = Array.from(positions.array), originalAlpha = Array.from(alpha.array);
  for (const dt of [0, -1, NaN, Infinity]) effects.update(dt);
  assert.deepEqual(Array.from(positions.array), originalPositions);
  assert.deepEqual(Array.from(alpha.array), originalAlpha);
  effects.update(.1);
  assert.notDeepEqual(Array.from(positions.array), originalPositions);
  assert.ok(alpha.getX(0) < originalAlpha[0]);
  assert.equal(points.geometry, geometry);
  assert.equal(geometry.getAttribute('position'), positions);
  assert.equal(material.map, undefined, 'shader uses procedural dots, not textures');
  for (let i = 0; i < 250; i++) complete(effects, sprite, { earned: 1000000, burstTier: 'gold' });
  assert.equal(sparkles(scene).length, 1, 'all simultaneous sparkles stay in one draw');
  assert.ok(geometry.drawRange.count <= 16 * 25);
  assert.ok(positions.count <= 16 * 25);
  assert.equal(points.geometry, geometry);
  const disposed = disposalCounts([geometry, material]);
  for (let i = 0; i < 8; i++) effects.update(.1);
  assert.equal(effects.activeCount, 0);
  assert.equal(sparkles(scene).length, 0, 'no persistent foreground layer after expiry');
  effects.reset(); effects.reset(); effects.dispose(); effects.dispose();
  assert.equal(disposed.get(geometry), 1); assert.equal(disposed.get(material), 1);
  assert.deepEqual(scene.children, [sceneBackground], 'do not remove other scene contents');
});

function disposalCounts(resources) {
  const counts = new Map(resources.map(resource => [resource, 0]));
  for (const resource of resources) resource.addEventListener('dispose', () => counts.set(resource, counts.get(resource) + 1));
  return counts;
}

test('completion storms reuse at most sixteen ghost sprites and dispose evicted resources exactly once', () => {
  const Effects = load(), scene = new THREE.Scene(), sprite = source(), effects = new Effects(scene);
  complete(effects, sprite);
  const first = ghosts(scene)[0], resources = [first.material, first.material.map];
  const disposed = disposalCounts(resources), identities = new Set([first]);
  for (let i = 0; i < 250; i++) {
    complete(effects, sprite, { tier: 'gold', earned: 1000000, burstTier: 'gold' });
    for (const ghost of ghosts(scene)) identities.add(ghost);
    assert.ok(effects.activeCount <= 16);
    assert.ok(ghosts(scene).length <= 16);
  }
  assert.equal(effects.activeCount, 16);
  assert.ok(identities.size <= 16, 'reuse the bounded sprite pool, not just the active list');
  for (const resource of resources) assert.equal(disposed.get(resource), 1);
  effects.reset(); effects.reset(); effects.dispose(); effects.dispose();
  for (const resource of resources) assert.equal(disposed.get(resource), 1);
});

test('reset and expiry release owned resources once but never source geometry, map, or material', () => {
  const Effects = load(), scene = new THREE.Scene(), sprite = source(), effects = new Effects(scene);
  const sourceResources = [sprite.material, sprite.material.map, sprite.geometry];
  const sourceDisposals = disposalCounts(sourceResources);
  complete(effects, sprite);
  const ghost = ghosts(scene)[0], owned = [ghost.material, ghost.material.map], disposed = disposalCounts(owned);
  effects.reset(); effects.reset();
  assert.equal(effects.activeCount, 0);
  assert.equal(ghosts(scene).length, 0);
  for (const resource of owned) assert.equal(disposed.get(resource), 1);
  complete(effects, sprite);
  const expiring = ghosts(scene)[0], expiredOwned = [expiring.material, expiring.material.map], expired = disposalCounts(expiredOwned);
  for (let i = 0; i < 8; i++) effects.update(.1);
  effects.dispose(); effects.dispose();
  for (const resource of expiredOwned) assert.equal(expired.get(resource), 1);
  for (const resource of sourceResources) assert.equal(sourceDisposals.get(resource), 0);
  assert.equal(scene.children.length, 0);
});

test('disposal is terminal and missing word sprites are harmless', () => {
  const Effects = load(), scene = new THREE.Scene(), sprite = source(), effects = new Effects(scene);
  complete(effects, undefined); complete(effects, new THREE.Sprite());
  assert.equal(effects.activeCount, 0);
  effects.dispose(); effects.dispose(); effects.reset();
  complete(effects, sprite); effects.update(.1);
  assert.equal(effects.activeCount, 0);
  assert.equal(scene.children.length, 0);
});

test('rapid completions leave translucent ghosts behind the next active word without mutating its material', () => {
  const Effects = load(), scene = new THREE.Scene(), sprite = source(), effects = new Effects(scene);
  sprite.renderOrder = 10;
  scene.add(sprite);
  const before = sprite.toJSON(), mapVersion = sprite.material.map.version;
  const sourceVersion = sprite.material.map.source.version;
  for (const burstTier of [null, 'silver', 'gold']) {
    complete(effects, sprite, { burstTier });
    for (const ghost of ghosts(scene).filter(child => child !== sprite)) {
      assert.ok(ghost.material.opacity > 0 && ghost.material.opacity <= sprite.material.opacity * .45,
        'overlapping completed words must remain translucent from their first frame');
      assert.ok(ghost.renderOrder <= sprite.renderOrder - 1, 'active word always renders above its ghosts');
      assert.equal(ghost.material.transparent, true);
      assert.notEqual(ghost.material, sprite.material);
    }
    effects.update(.04);
  }
  assert.equal(effects.activeCount, 3);
  assert.deepEqual(sprite.toJSON(), before, 'completion and animation never change the active word');
  assert.equal(sprite.material.map.version, mapVersion);
  assert.equal(sprite.material.map.source.version, sourceVersion);
  effects.dispose();
  assert.deepEqual(sprite.toJSON(), before);
});

test('ghost motion peaks at no more than eight percent growth and gently rises forty pixels', () => {
  const Effects = load();
  for (const burstTier of [null, 'silver', 'gold']) {
    const scene = new THREE.Scene(), sprite = source(), effects = new Effects(scene);
    complete(effects, sprite, { burstTier });
    const ghost = ghosts(scene)[0];
    let peak = 1, lastRise = 0, previousOpacity = ghost.material.opacity;
    for (let step = 1; step <= 40; step++) {
      effects.update(.02);
      assert.equal(effects.activeCount, step * .02 < (burstTier ? .72 : .64) - 1e-9 ? 1 : 0,
        'retain the original .64/.72s lifetime');
      if (!effects.activeCount) break;
      for (const axis of ['x', 'y', 'z']) {
        const growth = ghost.scale[axis] / sprite.scale[axis];
        assert.ok(growth <= 1.08, 'no ghost axis may grow beyond eight percent, including the peak');
        peak = Math.max(peak, growth);
      }
      const rise = ghost.position.y - sprite.position.y;
      assert.ok(rise >= lastRise && rise <= 40, 'drift stays upward and within forty logical pixels');
      assert.ok(ghost.material.opacity <= previousOpacity, 'translucency fades monotonically');
      lastRise = rise;
      previousOpacity = ghost.material.opacity;
    }
    assert.ok(peak > 1, 'retain a subtle completion pop');
    assert.ok(lastRise > 39, 'ease toward forty pixels before expiry');
    assert.equal(effects.activeCount, 0);
    effects.dispose();
  }
});

test('completion pops then floats upward, fades, and expires within eight tenths of a second', () => {
  const Effects = load(), scene = new THREE.Scene(), sprite = source(), effects = new Effects(scene);
  complete(effects, sprite);
  const ghost = ghosts(scene)[0], map = ghost.material.map;
  effects.update(.08);
  assert.ok(ghost.scale.x > sprite.scale.x && ghost.scale.x <= sprite.scale.x * 1.08);
  assert.ok(ghost.position.y > sprite.position.y, 'positive Y is upward in the game orthographic scene');
  assert.ok(ghost.material.opacity > 0 && ghost.material.opacity < sprite.material.opacity * .45);
  assert.equal(ghost.material.map, map, 'no per-frame textures');
  assert.deepEqual(sprite.scale.toArray(), [160, 32, 1]);
  for (let i = 0; i < 8; i++) effects.update(.1);
  assert.equal(effects.activeCount, 0);
  assert.equal(ghosts(scene).length, 0);
  effects.dispose();
});

test('paused or invalid deltas freeze effects and large finite deltas clamp to one tenth', () => {
  const Effects = load(), scene = new THREE.Scene(), sprite = source(), effects = new Effects(scene);
  complete(effects, sprite);
  const ghost = ghosts(scene)[0];
  const state = () => [ghost.position.toArray(), ghost.scale.toArray(), ghost.material.opacity, effects.activeCount];
  const before = state();
  for (const dt of [0, -1, NaN, Infinity, -Infinity]) effects.update(dt);
  assert.deepEqual(state(), before);
  effects.update(99);
  assert.equal(effects.activeCount, 1, 'a stalled frame cannot instantly expire the word');
  assert.ok(ghost.position.y > sprite.position.y);
  const comparisonScene = new THREE.Scene(), comparison = new Effects(comparisonScene);
  complete(comparison, sprite); comparison.update(.1);
  const other = ghosts(comparisonScene)[0];
  assert.deepEqual(ghost.position.toArray(), other.position.toArray());
  assert.deepEqual(ghost.scale.toArray(), other.scale.toArray());
  assert.equal(ghost.material.opacity, other.material.opacity);
  effects.dispose(); comparison.dispose();
});

test('completion preserves the rendered word in an independent sprite without mutating its source', () => {
  const Effects = load();
  const scene = new THREE.Scene(), sprite = source(), effects = new Effects(scene);
  scene.add(sprite);
  const originalMaterial = sprite.material, originalMap = originalMaterial.map;
  const before = sprite.toJSON();
  const mapVersion = originalMap.version, sourceVersion = originalMap.source.version;
  complete(effects, sprite);
  const ghost = ghosts(scene).find(child => child !== sprite);
  assert.ok(ghost instanceof THREE.Sprite);
  assert.equal(effects.activeCount, 1);
  assert.notEqual(ghost.material, originalMaterial);
  assert.notEqual(ghost.material.map, originalMap);
  assert.equal(ghost.material.map.image, originalMap.image, 'actual rendered pixels survive source disposal');
  assert.deepEqual(ghost.position.toArray(), sprite.position.toArray());
  assert.deepEqual(ghost.scale.toArray(), sprite.scale.toArray());
  assert.deepEqual(ghost.center.toArray(), sprite.center.toArray());
  assert.equal(ghost.material.rotation, originalMaterial.rotation);
  assert.deepEqual(ghost.material.map.offset.toArray(), originalMap.offset.toArray());
  assert.deepEqual(ghost.material.map.repeat.toArray(), originalMap.repeat.toArray());
  assert.equal(ghost.material.map.colorSpace, originalMap.colorSpace);
  assert.ok(ghost.renderOrder <= sprite.renderOrder - 1);
  assert.equal(ghost.material.depthTest, false);
  assert.equal(ghost.material.depthWrite, false);
  assert.deepEqual(sprite.toJSON(), before);
  assert.equal(originalMap.version, mapVersion);
  assert.equal(originalMap.source.version, sourceVersion);
  scene.remove(sprite); originalMaterial.dispose(); originalMap.dispose();
  assert.equal(ghost.material.map.image.width, 160);
  effects.dispose();
});
