const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');
const root=path.resolve(__dirname,'..');
if (!vm.SourceTextModule) {
 test('real PhysX WASM suite (web-only vendor build in VM subprocess)',()=>{
  const env={...process.env};delete env.NODE_TEST_CONTEXT;
  const run=require('node:child_process').spawnSync(process.execPath,['--experimental-vm-modules','--test',__filename],{encoding:'utf8',timeout:60000,env});
  assert.equal(run.status,0,(run.stdout||'')+(run.stderr||''));
  assert.match(run.stdout,/# pass 10\b/,'subprocess must actually execute all native tests');
 });
} else {
// Published 2.9.1 is a WEB-only Emscripten build. Run its unchanged source in
// an isolated web-like realm, feeding the actual installed WASM bytes, not mocks.
async function load(){
 const context=vm.createContext({window:{},console,WebAssembly,TextDecoder,TextEncoder,URL,performance,setTimeout,clearTimeout,fetch});
 const pkg=path.join(root,'node_modules/physx-js-webidl');
 const mod=new vm.SourceTextModule(fs.readFileSync(path.join(pkg,'physx-js-webidl.mjs'),'utf8'),{context,initializeImportMeta(m){m.url='file://'+path.join(pkg,'physx-js-webidl.mjs');}});
 await mod.link(()=>{throw Error('unexpected dependency');});await mod.evaluate();
 const factory=async()=>{
  const p=await mod.namespace.default({wasmBinary:fs.readFileSync(path.join(pkg,'physx-js-webidl.wasm'))});
  assert.deepEqual([p.PHYSICS_VERSION>>>24,(p.PHYSICS_VERSION>>>16)&255,(p.PHYSICS_VERSION>>>8)&255],[5,12,0]);
  return p;
 };
 const file=path.join(root,'public/pusher-physx.ts');
 assert.ok(fs.existsSync(file),'PhysX adapter must exist');
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText;
 const out={exports:{}};
 new Function('require','module','exports',code)(id=>{assert.match(id,/physx-js-webidl/);return factory;},out,out.exports);
 return out.exports.PhysXPusherWorld;
}
async function world(t){const C=await load();const w=await C.create();t.after(()=>w.dispose());w.setMemory(new WebAssembly.Memory({initial:1,maximum:4}));assert.equal(w.imports.px_init(-9.81),1);return w;}
function pose(w,id){w.imports.px_pose(id,16);return [...new Float32Array(memoryOf(w).buffer,16,7)];}
const memories=new WeakMap();
function memoryOf(w){return memories.get(w);}
async function setup(t){const w=await world(t);const m=new WebAssembly.Memory({initial:1,maximum:4});w.setMemory(m);memories.set(w,m);return w;}
function steps(w,n){for(let i=0;i<n;i++)w.imports.px_step(1/120);}
test('deluxe CCD is opt-in while the original world retains swept CCD',async t=>{
 const C=await load();for(const mode of [undefined,'speculative']){const speculative=!!mode,w=await C.create(mode?{dynamicCCD:mode}:{});t.after(()=>w.dispose());w.imports.px_init(-9.81);const id=w.imports.px_coin(0,2,0,.15,.055,.012),flags=w.bodies.get(id).actor.getRigidBodyFlags(),p=w.p;assert.equal(flags.isSet(p.PxRigidBodyFlagEnum.eENABLE_SPECULATIVE_CCD),speculative);assert.equal(flags.isSet(p.PxRigidBodyFlagEnum.eENABLE_CCD),mode!=='speculative');const k=w.imports.px_box(0,0,0,1,.1,1,0,1),kf=w.bodies.get(k).actor.getRigidBodyFlags();assert.equal(kf.isSet(p.PxRigidBodyFlagEnum.eENABLE_SPECULATIVE_CCD),true);assert.equal(kf.isSet(p.PxRigidBodyFlagEnum.eENABLE_CCD),false);}
});
test('pinned package provenance and fingerprints match the actual exercised binaries',()=>{
 const crypto=require('node:crypto'),pkg=path.join(root,'node_modules/physx-js-webidl');
 assert.equal(JSON.parse(fs.readFileSync(path.join(pkg,'package.json'))).version,'2.9.1');
 for(const [file,hash] of Object.entries({'physx-js-webidl.mjs':'ac2baef9bbd359163c69a343238345e74968cab291419ee173103932c5374a55','physx-js-webidl.wasm':'f3f658feb6ebd2bccb32c155509f0178abd946538912b07cfa165f9ca4472108'}))
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(pkg,file))).digest('hex'),hash);
 const notices=fs.readFileSync(path.join(root,'docs/physx-vendor-notices.md'),'utf8');
 for(const text of ['9f355ca9246febc4da9dd1b012f0dc7dec6ce0bf','Apache License','MIT License','BSD 3-Clause License','Copyright (c) 2021 Max Thiele'])assert.ok(notices.includes(text),text);
});
test('frozen imports write seven floats across memory growth and reset without stale-handle aliasing',async t=>{
 const w=await setup(t),p=w.imports;
 assert.deepEqual(Object.keys(p).sort(),['px_init','px_box','px_coin','px_pose','px_target','px_place','px_velocity','px_config','px_impulse','px_remove','px_step','px_fixed_joint','px_remove_joint','px_angular_z','px_attach_box','px_revolute','px_angular_x','px_sphere','px_roulette','px_angular_y'].sort());
 const id=p.px_coin(1,2,3,.235,.075,.035),m=memoryOf(w);m.grow(1);
 const values=new Float32Array(m.buffer);values.fill(123,3,12);p.px_pose(id,16);
 assert.deepEqual([...values.slice(4,11)],[1,2,3,0,0,0,1]);assert.equal(values[3],123);assert.equal(values[11],123);
 assert.throws(()=>p.px_pose(id,3),RangeError);assert.throws(()=>p.px_pose(id,m.buffer.byteLength-4),RangeError);
 p.px_remove(id);p.px_pose(id,16);assert.equal(p.px_angular_z(id),0);
 assert.equal(p.px_init(0),1);const newer=p.px_coin(0,1,0,.235,.075,.035);assert.ok(newer>id);
 steps(w,120);assert.equal(pose(w,newer)[1],1);w.dispose();w.dispose();assert.equal(p.px_init(-9.81),0);assert.equal(p.px_coin(0,0,0,.2,.1,1),0);
});
test('stationary contract decks hold all 72 seeded tokens without artificial support',async t=>{
 const w=await setup(t),p=w.imports,ids=[];
 p.px_box(0,-.13,-.105,2.85,.13,3.255,0,0);p.px_box(0,.57,-1.005,2.85,.08,2.355,0,0);
 for(let row=0;row<3;row++)for(let col=0;col<10;col++)ids.push([p.px_coin(-2.34+col*.52,.69,.15+row*.5,.235,.075,.035),.6875]);
 for(let row=0;row<4;row++)for(let col=0;col<10+row%2;col++)ids.push([p.px_coin(-(9+row%2)*.25+col*.5,.04,1.9+row*.4,.235,.075,.035),.0375]);
 assert.equal(ids.length,72);steps(w,1200);
 for(const [id,y]of ids){const a=pose(w,id);assert.ok(a.every(Number.isFinite));assert.ok(Math.abs(a[1]-y)<.008,JSON.stringify(a));}
});
test('worlds have independent gravity, reset and lifetime',async t=>{
 const C=await load(),a=await C.create(),b=await C.create();t.after(()=>{a.dispose();b.dispose();});
 for(const w of [a,b]){const m=new WebAssembly.Memory({initial:1});w.setMemory(m);memories.set(w,m);}
 a.imports.px_init(-9.81);b.imports.px_init(0);
 const x=a.imports.px_coin(0,2,0,.235,.075,.035),y=b.imports.px_coin(0,2,0,.235,.075,.035);
 steps(a,60);steps(b,60);assert.ok(pose(a,x)[1]<1);assert.equal(pose(b,y)[1],2);
 a.dispose();steps(b,60);assert.equal(pose(b,y)[1],2);
});
test('swept CCD stops a high-speed token crossing a thin wall in one tick',async t=>{
 const w=await setup(t),p=w.imports;
 p.px_box(0,0,0,2,2,.01,0,0);
 const id=p.px_coin(0,0,-1,.235,.075,.035);
 p.px_config(id,0,0,0,0);p.px_velocity(id,0,0,300,0,0,0);p.px_step(1/60);
 assert.ok(pose(w,id)[2]<0,JSON.stringify(pose(w,id)));
});
test('fixed joint preserves relative pose, lifts dynamic prize, then releases to gravity',async t=>{
 const w=await setup(t),p=w.imports;
 assert.equal(typeof p.px_fixed_joint,'function');
 const head=p.px_box(0,2,0,.18,.1,.18,1,1),coin=p.px_coin(.15,1.6,.1,.235,.075,.035);
 const before=pose(w,coin);const joint=p.px_fixed_joint(head,coin);assert.ok(joint>0);
 assert.deepEqual(pose(w,coin),before,'joint creation must not teleport');
 for(let i=0;i<120;i++){p.px_target(head,0,2+(i+1)/120,0,0,0,0,1);p.px_step(1/120);}
 const held=pose(w,coin);assert.ok(Math.abs(held[1]-2.6)<.03,JSON.stringify(held));assert.ok(Math.abs(held[0]-.15)<.02);
 p.px_remove_joint(joint);steps(w,120);assert.ok(pose(w,coin)[1]<1);
 p.px_remove(coin);p.px_remove(coin);p.px_remove_joint(joint);
});
test('rigid-body controls honor gravity toggle, lock bits, impulse and angular query',async t=>{
 const w=await setup(t),p=w.imports;
 assert.equal(typeof p.px_config,'function');
 const id=p.px_coin(0,2,0,.235,.075,.035);
 p.px_place(id,1,2,3,0,0,0,1);assert.deepEqual(pose(w,id).slice(0,3),[1,2,3]);
 p.px_config(id,1|2|4|8|16,0,0,0);
 p.px_velocity(id,0,0,0,0,0,4);steps(w,120);
 assert.ok(Math.abs(p.px_angular_z(id)-4)<.01);
 assert.deepEqual(pose(w,id).slice(0,3),[1,2,3]);
 p.px_config(id,0,0,0,0);p.px_velocity(id,0,0,0,0,0,0);
 p.px_impulse(id,.035,0,0);steps(w,120);
 assert.ok(Math.abs(pose(w,id)[0]-2)<.02);
 p.px_config(id,0,0,0,1);steps(w,60);assert.ok(pose(w,id)[1]<1);
});
test('kinematic face transfers momentum to a real convex token',async t=>{
 const w=await setup(t),p=w.imports;
 assert.equal(typeof p.px_target,'function');
 p.px_box(0,-.13,0,2.85,.13,3.255,0,0);
 const head=p.px_box(0,.23,-.5,1,.23,.12,1,1),coin=p.px_coin(0,.04,0,.235,.075,.035);
 for(let i=0;i<240;i++){p.px_target(head,0,.23,-.5+i/240,0,0,0,1);p.px_step(1/120);}
 assert.ok(pose(w,coin)[2]>.7,JSON.stringify(pose(w,coin)));
});
test('actual PhysX gravity and convex Y cylinder collide with a fixed deck',async t=>{
 const w=await setup(t),p=w.imports;
 p.px_box(0,-.13,0,2.85,.13,3.255,0,0);
 const id=p.px_coin(0,1,0,.235,.075,.035);assert.ok(id>0);
 steps(w,600);const a=pose(w,id);
 assert.ok(a[1]>.03&&a[1]<.05,JSON.stringify(a));assert.ok(Math.abs(a[6])>.99);
});
}
