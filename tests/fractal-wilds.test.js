const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
async function world() {
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../themes/fractal-wilds-world.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ES2020, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
}
test('Kleinian volume distance is finite, periodic, nonnegative and render resolution is bounded', async () => {
  const { fractalDistance, renderSize } = await world();
  assert.equal(typeof fractalDistance, 'function');
  for (let i = 0; i < 500; i++) {
    const p = [Math.sin(i * 1.71) * 40, Math.cos(i * .73) * 40, i * .37];
    const d = fractalDistance(p[0],p[1],p[2]);
    assert.ok(Number.isFinite(d) && d >= 0);
    assert.ok(Math.abs(d-fractalDistance(p[0]+100,p[1],p[2])) < 1e-6);
    assert.ok(Math.abs(d-fractalDistance(p[0],p[1],p[2]+100)) < 1e-6);
  }
  for (const [w,h] of [[3840,2160],[390,844],[1,1],[0,0]]) {
    const s=renderSize(w,h,1);
    assert.ok(s.width>=1 && s.height>=1 && s.width*s.height<=921600);
  }
});

test('endless flight advances quickly, stays clear and never resets at tile boundaries', async () => {
  const { flightCenter, worldDistance } = await world();
  assert.equal(typeof flightCenter, 'function');
  assert.equal(typeof worldDistance, 'function');
  for(let i=0;i<4000;i++) {
    const z=i*.73-400;
    const p=flightCenter(z), q=flightCenter(z+.001);
    assert.ok(Math.hypot(q.x-p.x,q.y-p.y)<.001);
    assert.ok(worldDistance(p.x,p.y,z)>1.4,'carved passage remains open');
  }
});
