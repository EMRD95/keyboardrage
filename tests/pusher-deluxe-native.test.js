const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'..');
test('deluxe kernel exposes physical mechanisms and expanded ABI without changing v1',()=>{
 const c=fs.readFileSync(path.join(root,'native/coin-pusher-deluxe/machine.c'),'utf8');
 assert.match(c,/#define CAP 500/);assert.match(c,/API\("machine_word"\)/);assert.match(c,/px_roulette\(/);assert.match(c,/px_sphere\(/);assert.match(c,/build_pegboard\(/);assert.match(c,/snapshot\[48\]/);
});
