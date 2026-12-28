const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');
const root=path.resolve(__dirname,'..');
if(!vm.SourceTextModule){
 test('real PhysX extension suite in web VM',()=>{
  const env={...process.env};delete env.NODE_TEST_CONTEXT;
  const run=require('node:child_process').spawnSync(process.execPath,['--experimental-vm-modules','--test',__filename],{encoding:'utf8',timeout:60000,env});
  assert.equal(run.status,0,run.stdout+run.stderr);assert.match(run.stdout,/# pass 7\b/);
 });
}else{
async function setup(t,gravity=0){
 const context=vm.createContext({window:{},console,WebAssembly,TextDecoder,TextEncoder,URL,performance,setTimeout,clearTimeout,fetch});
 const pkg=path.join(root,'node_modules/physx-js-webidl');
 const mod=new vm.SourceTextModule(fs.readFileSync(path.join(pkg,'physx-js-webidl.mjs'),'utf8'),{context,initializeImportMeta(m){m.url='file://'+path.join(pkg,'physx-js-webidl.mjs');}});
 await mod.link(()=>{throw Error('unexpected dependency');});await mod.evaluate();
 const factory=async()=>{
  const p=await mod.namespace.default({wasmBinary:fs.readFileSync(path.join(pkg,'physx-js-webidl.wasm'))});
  assert.equal(p.PHYSICS_VERSION,0x050c0000);return p;
 };
 const code=ts.transpileModule(fs.readFileSync(path.join(root,'public/pusher-physx.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText;
 const out={exports:{}};new Function('require','module','exports',code)(()=>factory,out,out.exports);
 const w=await out.exports.PhysXPusherWorld.create();t.after(()=>w.dispose());
 w.setMemory(new WebAssembly.Memory({initial:1}));assert.equal(w.imports.px_init(gravity),1);return w;
}
function pose(w,id){w.imports.px_pose(id,0);return [...new Float32Array(w.memory.buffer,0,7)];}
function steps(w,n){for(let i=0;i<n;i++)w.imports.px_step(1/240);}
function zangle(w,id){const q=pose(w,id);return 2*Math.atan2(q[5],q[6]);}
function pendulum(w,angle=0,lower=-.8,upper=.8){
 const p=w.imports,anchor=p.px_box(0,1,0,.01,.01,.01,0,0);
 const moving=p.px_box(.25*Math.sin(angle),1-.25*Math.cos(angle),0,.035,.25,.05,.02,0);
 p.px_place(moving,.25*Math.sin(angle),1-.25*Math.cos(angle),0,0,0,Math.sin(angle/2),Math.cos(angle/2));
 const joint=p.px_revolute(anchor,moving,0,1,0,0,0,1,lower,upper);
 return {anchor,moving,joint};
}
test('additive native API and invalid handles/geometry/axis are rejected',async t=>{
 const w=await setup(t),p=w.imports;
 for(const key of ['px_attach_box','px_revolute','px_angular_x'])assert.equal(typeof p[key],'function',key);
 assert.equal(p.px_attach_box(999,0,0,0,1,1,1),0);assert.equal(p.px_angular_x(999),0);
 const a=p.px_box(0,0,0,.1,.1,.1,0,0),b=p.px_box(0,1,0,.1,.1,.1,1,0);
 assert.equal(p.px_attach_box(b,0,0,0,-1,1,1),0);
 assert.equal(p.px_attach_box(b,NaN,0,0,1,1,1),0);
 assert.equal(p.px_revolute(a,b,0,0,0,0,0,0,-1,1),0);
 assert.equal(p.px_revolute(a,a,0,0,0,0,0,1,-1,1),0);
});
test('compound shape owns one actor reference, preserves total mass and recomputes real inertia',async t=>{
 const w=await setup(t),p=w.imports,id=p.px_box(0,0,0,.1,.1,.1,2,0),actor=w.bodies.get(id).actor;
 const old=actor.getMassSpaceInertiaTensor().z;
 assert.equal(p.px_attach_box(id,1,0,0,.1,.1,.1),1);
 assert.equal(actor.getNbShapes(),2);assert.equal(w.physics.getNbShapes(),2);
 assert.ok(Math.abs(actor.getMass()-2)<1e-6);assert.ok(actor.getMassSpaceInertiaTensor().z>old*10);
 const refs=new w.p.PxArray_PxShapePtr(1);
 try{
  assert.equal(actor.getShapes(refs.begin(),1,1),1);
  assert.equal(refs.get(0).getReferenceCount(),1);
 }finally{w.p.destroy(refs);}
 p.px_config(id,0,0,0,0);p.px_impulse(id,2,0,0);steps(w,240);
 assert.ok(Math.abs(pose(w,id)[0]-1)<.015,JSON.stringify(pose(w,id)));
 p.px_remove(id);assert.equal(w.physics.getNbShapes(),0);
});
test('rotated local compound peg makes actual contacts away from base geometry',async t=>{
 const w=await setup(t),p=w.imports,base=p.px_box(0,0,0,.1,.1,.1,0,0);
 p.px_place(base,0,0,0,0,0,Math.SQRT1_2,Math.SQRT1_2);
 assert.equal(p.px_attach_box(base,1,0,0,.12,.12,.12),1);
 const coin=p.px_coin(-1,1,0,.08,.05,.1);p.px_config(coin,0,0,0,0);p.px_velocity(coin,2,0,0,0,0,0);
 steps(w,240);assert.ok(pose(w,coin)[0]<-.15,JSON.stringify(pose(w,coin)));
});
test('native pendulum preserves rotated poses and returns under gravity, with bounded joint motion',async t=>{
 const w=await setup(t,-9.81),p=w.imports,{moving,joint}=pendulum(w,.55,-.3,.3);
 assert.ok(joint>0);assert.ok(Math.abs(zangle(w,moving)-.55)<1e-6);
 p.px_config(moving,0,0,.1,1);let crossed=false,max=0;
 for(let i=0;i<800;i++){steps(w,1);const a=zangle(w,moving);if(a<.3)crossed=true;max=Math.max(max,Math.abs(a-.55));const v=pose(w,moving);assert.ok(Math.abs(Math.hypot(v[0],v[1]-1)-.25)<.004);}
 assert.ok(crossed,'gravity must produce return motion');assert.ok(max<.34,`native relative limit ${max}`);
 const entry=w.joints.get(joint);assert.ok(entry.joint.getRevoluteJointFlags().isSet(w.p.PxRevoluteJointFlagEnum.eLIMIT_ENABLED));
 assert.equal(entry.joint.getConstraintFlags().isSet(w.p.PxConstraintFlagEnum.eCOLLISION_ENABLED),false);
});
test('world axis X/-X/oblique hinges retain poses and permit only requested rotation',async t=>{
 const w=await setup(t),p=w.imports;
 for(const axis of [[1,0,0],[-1,0,0],[1,2,3]]){
  const n=Math.hypot(...axis),u=axis.map(v=>v/n),a=p.px_box(0,0,0,.01,.01,.01,0,0),b=p.px_box(0,0,0,.2,.2,.2,1,0);
  p.px_place(a,0,0,0,Math.sin(.25),0,0,Math.cos(.25));
  p.px_place(b,0,0,0,0,Math.sin(.4),0,Math.cos(.4));const before=pose(w,b),anchorBefore=pose(w,a);
  const j=p.px_revolute(a,b,0,0,0,...axis,1,-1);assert.ok(j>0);assert.deepEqual(pose(w,b),before);assert.deepEqual(pose(w,a),anchorBefore);
  p.px_config(b,0,0,0,0);p.px_velocity(b,0,0,0,...u.map(v=>v*2));steps(w,120);
  const av=w.bodies.get(b).actor.getAngularVelocity(),values=[av.x,av.y,av.z];
  for(let i=0;i<3;i++)assert.ok(Math.abs(values[i]-u[i]*2)<.04,`${axis}: ${values}`);
  assert.ok(Math.abs(p.px_angular_x(b)-u[0]*2)<.04);p.px_remove(a);p.px_remove(b);
 }
});
test('hinge release, body removal, reset and disposal release native joints without stale aliases',async t=>{
 const w=await setup(t,-9.81),p=w.imports;
 const first=pendulum(w);assert.equal(w.bodies.get(first.moving).actor.getNbConstraints(),1);
 p.px_remove_joint(first.joint);p.px_remove_joint(first.joint);
 assert.equal(w.bodies.get(first.moving).actor.getNbConstraints(),0);assert.equal(w.bodies.get(first.anchor).actor.getNbConstraints(),0);
 steps(w,120);assert.ok(pose(w,first.moving)[1]<0);
 const next=pendulum(w);p.px_remove(next.anchor);assert.equal(w.joints.size,0);steps(w,1);
 const last=pendulum(w);assert.equal(p.px_init(0),1);assert.equal(w.joints.size,0);assert.equal(w.bodies.size,0);
 const newer=pendulum(w);assert.ok(newer.joint>last.joint);p.px_remove_joint(last.joint);assert.equal(w.joints.size,1);
 w.dispose();w.dispose();assert.equal(w.joints.size,0);assert.equal(p.px_attach_box(newer.moving,0,0,0,1,1,1),0);
});
test('actual wheel compound pegs deflect gravity pendulum and receive contact backreaction',async t=>{
 async function run(pegs){
  const w=await setup(t,-9.81),p=w.imports;
  const wheel=p.px_coin(1.6,3.25,-2.65,.95,.1,.5);
  p.px_place(wheel,1.6,3.25,-2.65,Math.SQRT1_2,0,0,Math.SQRT1_2);
  if(pegs)for(let i=0;i<16;i++){const a=i*Math.PI/8;p.px_attach_box(wheel,.95*Math.cos(a),.10,.95*Math.sin(a),.045,.09,.045);}
  p.px_config(wheel,31,0,0,0);p.px_velocity(wheel,0,0,0,0,0,2);
  const anchor=p.px_box(1.6,4.4,-2.55,.01,.01,.01,0,0),pointer=p.px_box(1.6,4.15,-2.55,.035,.25,.05,.02,0);
  assert.ok(p.px_revolute(anchor,pointer,1.6,4.4,-2.55,0,0,1,-.8,.8)>0);
  let max=0;
  for(let i=0;i<480;i++){steps(w,1);max=Math.max(max,Math.abs(zangle(w,pointer)));}
  return {max,speed:p.px_angular_z(wheel)};
 }
 const control=await run(false),contact=await run(true);t.diagnostic(JSON.stringify({contact,control}));
 assert.ok(control.max<.005,JSON.stringify(control));assert.ok(contact.max>.1,JSON.stringify(contact));
 assert.ok(Math.abs(contact.speed-control.speed)>.05,JSON.stringify({contact,control}));
});
}
