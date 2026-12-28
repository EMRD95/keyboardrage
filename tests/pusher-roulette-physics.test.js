const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
if(!vm.SourceTextModule){
 test('real roulette WASM suite',()=>{
  const env={...process.env};delete env.NODE_TEST_CONTEXT;
  const r=require('node:child_process').spawnSync(process.execPath,['--experimental-vm-modules','--test',__filename],{env,encoding:'utf8',timeout:120000});
  assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/# pass 4\b/);
 });
}else{
async function setup(t){
 const context=vm.createContext({window:{},console,WebAssembly,TextDecoder,TextEncoder,URL,performance,setTimeout,clearTimeout,fetch});
 const pkg=path.join(root,'node_modules/physx-js-webidl');
 const mod=new vm.SourceTextModule(fs.readFileSync(path.join(pkg,'physx-js-webidl.mjs'),'utf8'),{context,initializeImportMeta(m){m.url='file://'+path.join(pkg,'physx-js-webidl.mjs');}});
 await mod.link(()=>{throw Error('unexpected import');});await mod.evaluate();
 const factory=()=>mod.namespace.default({wasmBinary:fs.readFileSync(path.join(pkg,'physx-js-webidl.wasm'))});
 const code=ts.transpileModule(fs.readFileSync(path.join(root,'public/pusher-physx.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText;
 const out={exports:{}};new Function('require','module','exports',code)(()=>factory,out,out.exports);
 const w=await out.exports.PhysXPusherWorld.create();t.after(()=>w.dispose());
 w.setMemory(new WebAssembly.Memory({initial:1}));assert.equal(w.imports.px_init(-9.81),1);return {w,...out.exports};
}
function pose(w,id){w.imports.px_pose(id,0);return [...new Float32Array(w.memory.buffer,0,7)];}
function steps(w,n){for(let i=0;i<n;i++)w.imports.px_step(1/240);}
test('shared convex plate geometry has six true empty holes and native compound owns all shapes',async t=>{
 const {w,roulettePlateGeometry,ROULETTE_GEOMETRY:g}=await setup(t),p=w.imports;
 assert.equal(typeof roulettePlateGeometry,'function');
 const pieces=roulettePlateGeometry(1.15,6,.24,.73);
 assert.ok(pieces.length>50 && pieces.length<500);
 assert.ok(pieces.some(prism=>prism[prism.length/2+1]>.08),'physical annular dish must guide balls away from flat rim traps');
 for(const prism of pieces){
  const n=prism.length/6;assert.ok(n===3 || n===4);
  for(let k=0;k<6;k++){
   const hx=.73*Math.cos(k*Math.PI/3),hz=.73*Math.sin(k*Math.PI/3);
   // Each convex polygon is separated from the hole center by at least its
   // inscribed polygon apothem; no triangle may bridge an opening.
   let inside=true,distance=Infinity;
   for(let i=0;i<n;i++){
    const j=(i+1)%n,ax=prism[i*3],az=prism[i*3+2],dx=prism[j*3]-ax,dz=prism[j*3+2]-az;
    if(dx*(hz-az)-dz*(hx-ax)<-1e-10)inside=false;
    const u=Math.max(0,Math.min(1,((hx-ax)*dx+(hz-az)*dz)/(dx*dx+dz*dz)));
    distance=Math.min(distance,Math.hypot(hx-ax-u*dx,hz-az-u*dz));
   }
   assert.ok(!inside && distance>.23,`piece fills hole ${k}: ${distance}`);
  }
 }
 assert.equal(g.thickness,.1);
 const id=p.px_roulette(-4.2,1.05,.25,1.15,6,.24,.73,1.2);assert.ok(id>0);
 const actor=w.bodies.get(id).actor;assert.equal(actor.getNbShapes(),pieces.length+48);
 t.diagnostic(JSON.stringify({platePrisms:pieces.length,rimPrisms:48,nativeShapes:actor.getNbShapes()}));
 assert.ok(Math.abs(actor.getMass()-1.2)<1e-6);
 assert.equal(p.px_roulette(0,0,0,1,6,.4,.2,1),0);
 p.px_config(id,47,0,0,0);p.px_velocity(id,0,0,0,0,3,0);steps(w,120);
 assert.ok(Math.abs(p.px_angular_y(id)-3)<.01);for(const [i,v] of [-4.2,1.05,.25].entries())assert.ok(Math.abs(pose(w,id)[i]-v)<1e-5);
 p.px_remove(id);assert.equal(w.physics.getNbShapes(),0);
});
test('seeded rotating snapshots fall through actual moving holes under gravity alone',async t=>{
 const {w}=await setup(t),p=w.imports;
 assert.equal(typeof p.px_roulette,'function');
 let seed=0x61f3a2;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const results=[];
 for(let run=0;run<48;run++){
  const dt=run%2?1/120:1/240;
  const wheel=p.px_roulette(-4.2,1.05,.25,1.15,6,.24,.73,1.2);
  const initial=random()*Math.PI*2,speed=2+3*random(),angle=random()*Math.PI*2,orbit=.70+.06*random();
  p.px_place(wheel,-4.2,1.05,.25,0,Math.sin(initial/2),0,Math.cos(initial/2));
  p.px_config(wheel,47,0,.05,0);p.px_velocity(wheel,0,0,0,0,speed,0);
  const ball=p.px_sphere(-4.2+orbit*Math.cos(angle),2,.25+orbit*Math.sin(angle),.13,.04);
  let crossing=null,below=false,maxRadius=0,lastY=2;
  // No pose writes, impulses, deletion or scripted attraction after release.
  for(let frame=0;frame<60/dt;frame++){
   p.px_step(dt);const b=pose(w,ball),q=pose(w,wheel),a=2*Math.atan2(q[4],q[6]);
   const dx=b[0]-q[0],dz=b[2]-q[2],lx=Math.cos(a)*dx-Math.sin(a)*dz,lz=Math.sin(a)*dx+Math.cos(a)*dz;
   if(b[1]>=1.05)maxRadius=Math.max(maxRadius,Math.hypot(dx,dz));
   if(lastY>1.05 && b[1]<=1.05){
    const distances=Array.from({length:6},(_,k)=>Math.hypot(lx-.73*Math.cos(k*Math.PI/3),lz-.73*Math.sin(k*Math.PI/3)));
    const distance=Math.min(...distances);crossing={distance,sector:distances.indexOf(distance),seconds:(frame+1)*dt};
    assert.ok(distance<.24,`crossed solid plate: ${JSON.stringify(crossing)}`);
   }
   if(b[1]<.75){below=true;break;}lastY=b[1];
  }
  results.push({run,speed,crossing,below,maxRadius,final:pose(w,ball).slice(0,3),omega:p.px_angular_y(wheel)});
  assert.ok(w.bodies.has(ball),'falling body remains native, not erased');
  p.px_remove(ball);p.px_remove(wheel);
 }
 t.diagnostic(JSON.stringify({trials:results.length,falls:results.filter(r=>r.below&&r.crossing).length,
  seconds:[Math.min(...results.map(r=>r.crossing?.seconds??Infinity)),Math.max(...results.map(r=>r.crossing?.seconds??Infinity))],
  late:results.filter(r=>(r.crossing?.seconds??Infinity)>5).map(r=>({run:r.run,seconds:r.crossing?.seconds})),
  sectors:[...new Set(results.filter(r=>r.crossing).map(r=>r.crossing.sector))].sort(),maxRadius:Math.max(...results.map(r=>r.maxRadius))}));
 assert.equal(results.filter(r=>r.below && r.crossing).length,48,'every seeded release must physically fall through');
 assert.ok(results.every(r=>r.maxRadius<1.08),'lip contains all trials');
});
test('failed compound creation releases all native partial shapes and does not publish an actor',async t=>{
 const {w}=await setup(t),p=w.imports;
 for(const fault of ['shape','cook']){
  const nativeP=w.p;
  const target=fault==='shape'?w.physics:Object.create(nativeP),key=fault==='shape'?'createShape':'CreateConvexMesh';
  if(fault==='cook')w.p=target;
  const original=target[key];let calls=0;
  const own=Object.getOwnPropertyDescriptor(target,key);
  Object.defineProperty(target,key,{value:function(...args){return ++calls===7?{ptr:0}:original.apply(this,args);},configurable:true});
  try{assert.equal(p.px_roulette(0,0,0,1.15,6,.24,.73,1.2),0);}finally{w.p=nativeP;if(own)Object.defineProperty(target,key,own);else delete target[key];}
  assert.equal(calls,7);assert.equal(w.bodies.size,0);assert.equal(w.physics.getNbShapes(),0);
 }
 const id=p.px_roulette(0,0,0,1.15,6,.24,.73,1.2);assert.ok(id>0);
 const actor=w.bodies.get(id).actor,refs=new w.p.PxArray_PxShapePtr(1);
 try{actor.getShapes(refs.begin(),1,0);assert.equal(refs.get(0).getReferenceCount(),1);}finally{w.p.destroy(refs);}
 p.px_remove(id);assert.equal(w.physics.getNbShapes(),0);
});
test('native sphere geometry, mass, gravity and CCD are real and additive',async t=>{
 const {w}=await setup(t),p=w.imports;
 assert.equal(typeof p.px_sphere,'function');assert.equal(p.px_sphere(0,0,0,-1,1),0);
 const ball=p.px_sphere(0,2,0,.13,.04);assert.ok(ball>0);
 assert.ok(Math.abs(w.bodies.get(ball).actor.getMass()-.04)<1e-6);
 p.px_box(0,0,0,1,.01,1,0,0);steps(w,360);
 assert.ok(Math.abs(pose(w,ball)[1]-.14)<.005);
 p.px_config(ball,0,0,0,0);p.px_place(ball,0,1,0,0,0,0,1);p.px_velocity(ball,0,-300,0,0,0,0);p.px_step(1/60);
 assert.ok(pose(w,ball)[1]>0,'sphere uses sweep CCD');
});
}
