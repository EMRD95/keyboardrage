const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');const ts=require('typescript');
const root=path.resolve(__dirname,'..');
if(!vm.SourceTextModule){
 test('full original C + actual PhysX integration subprocess',()=>{const env={...process.env};delete env.NODE_TEST_CONTEXT;const r=require('node:child_process').spawnSync(process.execPath,['--experimental-vm-modules','--test',__filename],{env,encoding:'utf8',timeout:90000});assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/# pass 7\b/);});
}else{
async function fixture(t){
 const pkg=path.join(root,'node_modules/physx-js-webidl');const context=vm.createContext({window:{},console,WebAssembly,TextDecoder,TextEncoder,URL,performance,setTimeout,clearTimeout,fetch});
 const vendor=new vm.SourceTextModule(fs.readFileSync(path.join(pkg,'physx-js-webidl.mjs'),'utf8'),{context,initializeImportMeta(m){m.url='file://'+path.join(pkg,'physx-js-webidl.mjs');}});await vendor.link(()=>{throw Error('unexpected vendor import');});await vendor.evaluate();
 const factory=()=>vendor.namespace.default({wasmBinary:fs.readFileSync(path.join(pkg,'physx-js-webidl.wasm'))});
 const source=ts.transpileModule(fs.readFileSync(path.join(root,'public/pusher-physx.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText;const mod={exports:{}};new Function('require','module','exports',source)(()=>factory,mod,mod.exports);
 const world=await mod.exports.PhysXPusherWorld.create();t.after(()=>world.dispose());const bytes=fs.readFileSync(path.join(root,'public/native/pusher-machine.wasm'));
 const {instance}=await WebAssembly.instantiate(bytes,{physics:world.imports});const a=instance.exports;world.setMemory(a.memory);a._initialize?.();assert.equal(a.machine_init(12345),1);
 const state=()=>Array.from(new Float32Array(a.memory.buffer,a.machine_state(),26));
 const poses=()=>{const p=a.machine_poses();return Array.from({length:a.machine_pose_count()},(_,i)=>Array.from(new Float32Array(a.memory.buffer,p+i*36,9)));};
 const step=(n,visit)=>{for(let i=0;i<n;i++){a.machine_update(1/60);if(visit)visit(i);}};
 return {a,world,state,poses,step};
}
test('full moving C cabinet startup stays stable with 72 board and nine prize tokens',async t=>{
 const f=await fixture(t);const initial=f.poses();f.step(960);const s=f.state();const diagnostic={state:s,upper:f.poses().filter(p=>p[1]===0&&p[3]>.6).length,frontSeeds:initial.filter(p=>p[1]===0&&p[4]>3).map(p=>({before:p,after:f.poses().find(x=>x[0]===p[0])})),upperSeedFinal:initial.filter(p=>p[1]===0&&p[3]>.6&&p[2]<-2).map(p=>f.poses().find(x=>x[0]===p[0]))};assert.equal(s[2],81,JSON.stringify(diagnostic));assert.equal(s[3],0);assert.equal(s[4],0);assert.equal(f.poses().filter(p=>p[1]===0&&p[3]>.6).length,30);
});
test('C drop input produces genuine PhysX upper transport and later front collection',async t=>{
 const f=await fixture(t);const seed=f.poses().filter(p=>p[1]===0&&p[3]>.6).map(p=>p[0]);let accepted=0,transported=false,rearSpill=false;
 f.step(5400,i=>{if(i%6===0&&accepted<80&&f.a.machine_drop(0))accepted++;if(i%30===0){const poses=f.poses();transported||=poses.some(p=>seed.includes(p[0])&&p[3]<.4&&p[4]>1.3);rearSpill||=poses.some(p=>p[1]===0&&p[3]<-.1&&p[4]<-3.4);}});
 assert.ok(accepted>=40,accepted);assert.equal(transported,true);assert.ok(f.state()[3]>0,JSON.stringify(f.state()));assert.equal(rearSpill,false);
});
test('C claw genuinely lifts a rigid prize with a PhysX joint then releases it over board',async t=>{
 const f=await fixture(t);const original=new Set(f.poses().filter(p=>p[1]>0).map(p=>p[0]));let lifted=false,delivered=false;
 assert.equal(f.a.machine_claw(),1);f.step(600,()=>{for(const p of f.poses())if(original.has(p[0])){if(p[3]>3.1)lifted=true;if(p[4]>0&&p[3]<1.7)delivered=true;}});
 assert.equal(lifted,true);assert.equal(delivered,true);assert.equal(f.state()[5],0);
});
test('native manual clutch freezes only motor and tilt applies real PhysX impulses',async t=>{
 const f=await fixture(t);f.step(120);const before=f.poses().filter(row=>row[1]===0);const motor=f.state()[1];
 assert.equal(f.a.machine_try_skill_stop(),1);assert.equal(f.a.machine_try_skill_stop(),0);
 assert.equal(f.a.machine_try_tilt(),1);assert.equal(f.a.machine_try_tilt(),0);f.step(30);
 assert.equal(f.state()[1],motor);
 assert.ok(f.poses().some(row=>{const b=before.find(x=>x[0]===row[0]);return b&&row[4]>b[4]+.01;}),'real dynamic token motion from tilt');
});
test('C rotor spins under actual PhysX angular damping and settles to a published sector',async t=>{
 const f=await fixture(t);f.a.machine_spin();f.step(60);assert.equal(f.state()[6],1);assert.ok(Math.abs(f.state()[7])>.1);f.step(800);assert.equal(f.state()[6],0);assert.equal(f.state()[24],1);
});
test('controlled C collector fixtures exercise RGB vault, tower, shield, slots, silver trail and bomb',async t=>{
 const f=await fixture(t),p=f.world.imports;
 const collectKind=kind=>{const item=f.poses().find(row=>row[1]===kind);assert.ok(item,'available prize kind '+kind);p.px_place(item[0],0,-.4,3.6,0,0,0,1);f.step(1);};
 collectKind(3);assert.equal(f.state()[17],1);collectKind(4);assert.equal(f.state()[17],3);collectKind(5);assert.ok(f.state()[18]>0);assert.equal(f.state()[17],0);assert.ok(f.state()[23]>=36);
 collectKind(7);assert.equal(f.state()[20],15);collectKind(8);assert.ok(f.state()[19]>11);assert.ok(f.state()[15]>0,'five collector hits start slots');
 const bomb=f.poses().find(row=>row[1]===6);p.px_place(bomb[0],0,1.1,.6,0,0,0,1);f.step(250);assert.ok(!f.poses().some(row=>row[0]===bomb[0]),'timed overclock puck detonated and removed');
 let silvers=0;
 for(let round=0;round<8&&silvers<7;round++){
  while(silvers<7&&f.poses().some(row=>row[1]===1)){const before=f.state()[24];collectKind(1);silvers++;if(silvers===7){assert.equal(f.state()[16],0);assert.ok(f.state()[24]>before,'seventh silver grants actual native jackpot credit');}}
  if(silvers<7){f.a.machine_claw();f.step(500);}
 }
 assert.equal(silvers,7);assert.equal(f.state()[15],0);assert.ok(f.state()[20]<15,'tower queue physically feeds pieces instead of only showing an animation');
});
test('controlled physical pressure fixture requires an added token before C collection callback',async t=>{
 const f=await fixture(t),p=f.world.imports;
 // Explicit test fixture: remove the ordinary board through real loss exits.
 for(const row of f.poses())p.px_place(row[0],-10,-6,-10,0,0,0,1);f.step(1);assert.equal(f.state()[2],0);
 const add=z=>{for(let i=0;i<260&&!f.a.machine_drop(0);i++)f.step(1);const rows=f.poses();const last=rows[rows.length-1];p.px_place(last[0],0,.04,z,0,0,0,1);};
 for(let i=0;i<4;i++)add(1.71+i*.47);f.step(480);const before=f.state()[3];assert.equal(before,0,'fixture must not pay for untouched overhang');
 add(1.24);f.step(600);assert.ok(f.state()[3]>before,JSON.stringify(f.state()));assert.equal(f.a.machine_collections(),f.state()[3]);assert.equal(f.a.machine_collections(),0);
});
}
