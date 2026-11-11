const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const THREE = require('three');
function load(file) {
  assert.ok(fs.existsSync(file), 'standalone test theme exists');
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(
    id => id.startsWith('./fractal-wilds-') ? load(path.join(path.dirname(file), id.replace('.js', '.ts'))) : require(id),
    module, module.exports);
  return module.exports;
}
test('new Fractal Wilds runtime is lazy, bounded, preserves the renderer target and releases its scene', () => {
  const { fractalWildsTheme } = load(path.join(__dirname, '../themes/fractal-wilds.ts'));
  assert.equal(fractalWildsTheme.id, 'fractal-wilds-test');
  const scene = new THREE.Scene();
  const originalTarget = { original: true };
  let currentTarget = originalTarget;
  let calls = 0;
  const renderer = {
    autoClear: false,
    getRenderTarget: () => currentTarget,
    setRenderTarget: t => { currentTarget = t; },
    render: (s, c) => {
      calls++; assert.ok(s.isScene && c.isCamera);
      const volume = s.children.find(o => o.isMesh);
      assert.ok(volume?.material.isShaderMaterial, 'world must be a raymarched fractal, not low-poly scenery');
      assert.match(volume.material.fragmentShader, /kleinianDE/);
      assert.match(volume.material.fragmentShader, /orbitTrap/);
      assert.ok(volume.material.uniforms.uCamera.value.isVector3);
    },
  };
  const runtime = fractalWildsTheme.createBackground({ scene, renderer, logicalWidth: 1280, logicalHeight: 720 });
  const info = { width: 1920, height: 1080, visibleWidth: 1280, visibleHeight: 720, centerX: 640, centerY: 360, pixelRatio: 2 };
  runtime.resize(info);
  runtime.update({ timestamp: 0, deltaTime: 16 });
  assert.equal(calls, 0, 'hidden theme never renders');
  runtime.setVisible(true);
  for (let i = 0; i < 20; i++) runtime.update({ timestamp: i * 16, deltaTime: 16 });
  assert.ok(calls > 0);
  assert.equal(currentTarget, originalTarget);
  assert.equal(renderer.autoClear, false);
  const quad = scene.children[0];
  const target = quad.material.uniforms.uTexture.value;
  assert.match(quad.material.fragmentShader, /#include <colorspace_fragment>/, 'linear render target is converted once for screen output');
  assert.ok(target.image.width * target.image.height <= 921600);
  runtime.setVisible(false);
  const before = calls;
  runtime.update({ timestamp: 3000, deltaTime: 16 });
  assert.equal(calls, before);
  runtime.dispose();
  assert.equal(scene.children.length, 0);
  const flight = fractalWildsTheme.createBackground({ scene, renderer, logicalWidth: 1280, logicalHeight: 720 });
  const start=flight.position.clone();
  let previous=flight.position.clone();
  for(let i=0;i<7200;i++) {
    flight.time+=1/60;flight.fly(1/60);
    assert.ok(flight.position.distanceTo(previous)<.15,'no jumps or tile resets');
    assert.ok(flight.position.z>previous.z,'always progressing into new space');
    previous.copy(flight.position);
  }
  assert.ok(flight.position.z-start.z>500,'fast sustained forward travel');
  flight.dispose();
  const registry = fs.readFileSync(path.join(__dirname, '../themes/registry.ts'), 'utf8');
  assert.match(registry, /fractalWildsTheme,/);
  assert.match(registry, /fractalWorldsTheme,/);
});
