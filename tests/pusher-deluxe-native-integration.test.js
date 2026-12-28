const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');const ts=require('typescript');
const root=path.resolve(__dirname,'..');
if(!vm.SourceTextModule){
 test('full original C + actual PhysX integration subprocess',()=>{const env={...process.env};delete env.NODE_TEST_CONTEXT;const r=require('node:child_process').spawnSync(process.execPath,['--experimental-vm-modules','--test',__filename],{env,encoding:'utf8',timeout:90000});assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/# pass 8\b/);});
}else{
async function fixture(t){
 const pkg=path.join(root,'node_modules/physx-js-webidl');const context=vm.createContext({window:{},console,WebAssembly,TextDecoder,TextEncoder,URL,performance,setTimeout,clearTimeout,fetch});
 const vendor=new vm.SourceTextModule(fs.readFileSync(path.join(pkg,'physx-js-webidl.mjs'),'utf8'),{context,initializeImportMeta(m){m.url='file://'+path.join(pkg,'physx-js-webidl.mjs');}});await vendor.link(()=>{throw Error('unexpected vendor import');});await vendor.evaluate();
 const factory=()=>vendor.namespace.default({wasmBinary:fs.readFileSync(path.join(pkg,'physx-js-webidl.wasm'))});
 const source=ts.transpileModule(fs.readFileSync(path.join(root,'public/pusher-physx.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText;const mod={exports:{}};new Function('require','module','exports',source)(()=>factory,mod,mod.exports);
 const world=await mod.exports.PhysXPusherWorld.create({dynamicCCD:'speculative'});t.after(()=>world.dispose());const bytes=fs.readFileSync(process.env.DELUXE_WASM||path.join(root,'public/native/pusher-deluxe.wasm'));
 let impulses=0;const imports={...world.imports,px_impulse:(...args)=>{impulses++;return world.imports.px_impulse(...args);}};
 const {instance}=await WebAssembly.instantiate(bytes,{physics:imports});const a=instance.exports;world.setMemory(a.memory);a._initialize?.();assert.equal(a.machine_init(12345),1);
 const state=()=>Array.from(new Float32Array(a.memory.buffer,a.machine_state(),70));
 const poses=()=>{const p=a.machine_poses();return Array.from({length:a.machine_pose_count()},(_,i)=>Array.from(new Float32Array(a.memory.buffer,p+i*36,9)));};
 const step=(n,visit)=>{for(let i=0;i<n;i++){a.machine_update(1/60);if(i%30===0)assert.ok(state().every(Number.isFinite),'all 70 snapshot fields finite');if(visit)visit(i);}};
 return {a,world,state,poses,step,impulseCount:()=>impulses};
}
test('deluxe moving shelf transfers seed stock naturally without a startup dump',async t=>{
 const f=await fixture(t);assert.equal(f.state()[2],250);assert.ok(f.poses().filter(p=>p[1]===0&&p[3]>1).length>=3,'startup includes genuine stacked towers');const upper=new Set(f.poses().filter(p=>p[1]===0&&p[3]>.6).map(p=>p[0]));f.step(1);assert.equal(f.state()[2],250);f.step(959);const retained=f.poses().filter(p=>upper.has(p[0])&&p[3]>.6).length;assert.ok(retained>upper.size/2,'shelf retains a substantial upper pool across four cycles');assert.ok(retained<upper.size,'upper pool transfers naturally, unlike the fixed-deck control');assert.ok(f.state()[2]>=180);assert.equal(f.state()[2]+f.state()[3]+f.state()[4],250);assert.equal(f.state()[46],500);assert.equal(f.impulseCount(),0);t.diagnostic(JSON.stringify({upperStart:upper.size,upperRetained:retained,alive:f.state()[2],collected:f.state()[3],lost:f.state()[4]}));
});
test('deluxe word receipts preserve explicit earned commands without inventing milestones',async t=>{
 const f=await fixture(t);assert.equal(f.a.machine_word(3,1,5),0);
 for(let i=0;i<10;i++)assert.equal(f.a.machine_word(0,1,8),1);
 let s=f.state();assert.equal(s[23],0);assert.equal(s[35],0);assert.equal(s[20],0);assert.equal(s[41],10);
 assert.equal(f.a.machine_claw(),1);assert.equal(f.a.machine_spin(),1);assert.equal(f.a.machine_word(-2,0,0),1);
 s=f.state();assert.equal(s[30],0);assert.equal(s[21],1);assert.equal(s[22],1);
 f.a.machine_word(2,0,200);assert.equal(f.state()[31],0);assert.equal(f.state()[20],0);
});

test('deluxe loaded input actually transports upper stock and pays only front exits',async t=>{
 const f=await fixture(t),ids=new Set(f.poses().filter(p=>p[3]>.6&&p[1]===0).map(p=>p[0]));let accepted=0,transfer=false,rear=false;const origins=[];
 f.step(5400,i=>{if(i%6===0&&accepted<90){const before=new Set(f.poses().map(p=>p[0]));if(f.a.machine_drop(0)){accepted++;const item=f.poses().find(p=>!before.has(p[0]));assert.ok(item);origins.push(item[2]);}}if(i%30===0){const p=f.poses();transfer ||= p.some(p=>ids.has(p[0])&&p[3]<.4&&p[4]>1.3);const bad=p.find(p=>p[1]===0&&p[3]<-.1&&p[4]<-3.4);if(bad&&!rear)t.diagnostic('first rear candidate '+JSON.stringify({frame:i,pose:bad,initialUpper:ids.has(bad[0])}));rear ||= !!bad;}});
 assert.ok(accepted>=50,accepted);assert.ok(transfer);assert.ok(f.state()[3]>0,JSON.stringify(f.state()));assert.equal(rear,false);assert.ok(Math.max(...origins)-Math.min(...origins)>2);assert.equal(f.impulseCount(),0);t.diagnostic(JSON.stringify({accepted,frontCollections:f.state()[3],losses:f.state()[4],upperTransfer:transfer,rearSpill:rear,hopperMin:Math.min(...origins),hopperMax:Math.max(...origins)}));
});
test('deluxe horizontal wheel resolves three real sphere-through-hole spins',async t=>{
 const f=await fixture(t);
 for(let round=0;round<3;round++){
  assert.equal(f.a.machine_spin(),1);f.step(1);assert.equal(f.state()[51],1);let crossed=false,active=true;
  for(let i=0;i<3600&&active;i++){f.step(1);const s=f.state();crossed ||= !!s[51]&&s[53]<1.05;active=!!s[6];}
  assert.equal(active,false);assert.ok(crossed);assert.ok(f.state()[55]>=0&&f.state()[55]<6);
 }
});

test('deluxe actual claw lifts and releases an original prize',async t=>{
 const f=await fixture(t),ids=new Set(f.poses().filter(p=>p[1]>0).map(p=>p[0]));let lifted=false,delivered=false;f.a.machine_claw();f.step(600,()=>{for(const p of f.poses())if(ids.has(p[0])){lifted ||= p[3]>3.1;delivered ||= p[4]>0&&p[3]<1.7;}});assert.ok(lifted);assert.ok(delivered);
});
test('deluxe instantaneous full-cap admission fixture never accepts a phantom drop',async t=>{
 const f=await fixture(t);for(let i=0;i<250;i++){const before=new Set(f.poses().map(p=>p[0]));assert.equal(f.a.machine_drop(0),1);const born=f.poses().find(p=>!before.has(p[0]));assert.ok(born);f.world.imports.px_place(born[0],20+i*.32,10,0,0,0,0,1);}assert.equal(f.state()[2],500);assert.equal(f.a.machine_drop(0),0);assert.equal(f.a.machine_drop(1),0);assert.equal(f.poses().length,500);
 f.a.machine_claw();f.a.machine_spin();f.a.machine_word(-2,0,0);assert.equal(f.state()[21],1);assert.equal(f.state()[22],1);
 // Admission-only: manually relocated, unstepped off-board bodies fill the native pool. This does not certify board stability.
});
test('collected gold sphere requests a free physical spin, never a word milestone',async t=>{
 const f=await fixture(t);for(let i=0;i<20;i++)assert.equal(f.a.machine_word(i<3?1:i<6?2:0,1,1),1);
 assert.equal(f.state()[22],0);assert.equal(f.state()[39],0);assert.equal(f.state()[19],0);
 const gold=f.poses().find(p=>p[1]===2);assert.ok(gold);
 f.world.imports.px_place(gold[0],0,-.4,3.6,0,0,0,1);f.a.machine_update(1/120);assert.equal(f.state()[22],1);
 f.step(1);assert.equal(f.state()[51],1);assert.equal(f.impulseCount(),0);
});

test('explicit collector fixture: RGB, shield, tower and collection receipts',async t=>{
 const f=await fixture(t);for(const kind of [3,4,5,7,8]){const p=f.poses().find(p=>p[1]===kind);assert.ok(p);f.world.imports.px_place(p[0],0,-.4,3.6,0,0,0,1);f.step(1);}assert.ok(f.state()[23]>=36);assert.equal(f.state()[20],15);assert.ok(f.state()[19]>11);assert.equal(f.a.machine_collections(),5);assert.equal(f.a.machine_collections(),0);
});
}