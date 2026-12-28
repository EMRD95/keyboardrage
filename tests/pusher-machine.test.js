const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const CANNON=require('cannon-es');
function load(three=require('three')) {
 const file=require('node:path').join(__dirname,'../public/pusher-machine.ts');
 assert.ok(fs.existsSync(file),'pusher-machine implementation exists');
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 const module={exports:{}};
 new Function('require','module','exports',code)(id=>id.includes('cannon-es')?CANNON:id.includes('three')?three:require(id),module,module.exports);
 return module.exports;
}
test('real Cannon world seeds 72 cylindrical coins on both levels with a hard active cap',()=>{
 const {PusherPhysics}=load(); const p=new PusherPhysics(()=>{});
 assert.ok(p.world instanceof CANNON.World);
 assert.equal(p.stats().coins,72);
 assert.ok(p.coins.some(c=>c.body.position.y>.6));
 assert.ok(p.coins.some(c=>c.body.position.y<.3));
 const shape=p.coins[0].body.shapes[0];
 assert.ok(shape instanceof CANNON.Cylinder);
 const ys=shape.vertices.map(v=>v.y); assert.ok(Math.max(...ys)-Math.min(...ys)<.1,'cylinder thickness is along Y');
 assert.equal(p.burst(500),88); assert.equal(p.dropCoin(),false); assert.equal(p.stats().coins,160);
});
test('coin SAT tests each edge direction once, without changing the contact hull',()=>{
 const {PusherPhysics}=load();const p=new PusherPhysics(()=>{});
 const shape=p.coins[0].body.shapes[0];
 assert.equal(shape.numSegments,16,'keep the original round collision silhouette');
 assert.ok(p.coins.every(c=>c.body.shapes[0]===shape),'reuse the same immutable collision hull');
 assert.equal(shape.radiusTop,.235);assert.equal(shape.height,.075);
 assert.ok(shape.uniqueEdges.length<=9,'antiparallel edges produce the same SAT axis, not extra work');
 for(const body of p.world.bodies)for(const s of body.shapes)if(s instanceof CANNON.Box)
  assert.equal(s.convexPolyhedronRepresentation.uniqueEdges.length,3,'deck and slab also test each edge direction once');
 // Differential geometry check against the unoptimized Cannon hull over tilted
 // and separated configurations. No fake contact or collection substitutes.
 const original=new CANNON.Cylinder(.235,.235,.075,16),box=new CANNON.Box(new CANNON.Vec3(.3,.1,.4)).convexPolyhedronRepresentation;
 let seed=249;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let i=0;i<300;i++){
  const a=new CANNON.Quaternion(),b=new CANNON.Quaternion();a.setFromEuler(rand()*3,rand()*3,rand()*3);b.setFromEuler(rand()*3,rand()*3,rand()*3);
  const pa=new CANNON.Vec3(),pb=new CANNON.Vec3((rand()-.5)*.8,(rand()-.5)*.3,(rand()-.5)*.8);
  const other=i%2?original:box,n1=new CANNON.Vec3(),n2=new CANNON.Vec3();
  const hit=original.findSeparatingAxis(other,pa,a,pb,b,n1);
  assert.equal(shape.findSeparatingAxis(other,pa,a,pb,b,n2),hit);
  if(hit)assert.ok(Math.abs(original.testSepAxis(n1,other,pa,a,pb,b)-shape.testSepAxis(n2,other,pa,a,pb,b))<1e-7,'same penetration depth');
 }
});
test('fixed stepping clamps stalls, holds coins on the real deck, and transfers pusher momentum',()=>{
 const {PusherPhysics}=load(); const p=new PusherPhysics(()=>{});
 const initial=p.world.time;
 p.update(100); assert.ok(p.world.time-initial<=.101,'long stalls never catch up unbounded');
 const a=p.coins[50].body;
 for(let i=0;i<90;i++)p.update(1/60);
 assert.ok(a.position.y>-.15,'real collision keeps deck coins supported');
 for(const c of [...p.coins]){p.world.removeBody(c.body);} p.coins.length=0;
 p.elapsed=0;p.pusher.position.z=-1.75;p.pusher.velocity.setZero();
 p.dropCoin();const b=p.coins[0].body;
 b.position.set(0,.04,.35); b.velocity.setZero();b.angularVelocity.setZero();b.quaternion.set(0,0,0,1);b.sleep();
 const z=b.position.z;
 for(let i=0;i<360;i++)p.update(1/60);
 assert.ok(b.position.z>z+.35,'kinematic front face physically pushes lower-tray coin');
 assert.ok(p.pusher.velocity.length()>0,'kinematic velocity drives contacts');
});
test('quiet coins stay asleep until an actual contact wakes them',()=>{
 const {PusherPhysics}=load();const p=new PusherPhysics(()=>{});
 const b=p.coins[50].body;b.position.set(-2,.04,1.5);b.velocity.setZero();b.angularVelocity.setZero();b.sleep();
 p.update(1/60);
 assert.equal(b.sleepState,CANNON.Body.SLEEPING,'unrelated pusher motion must not wake the whole tray');
 assert.equal(b.velocity.length(),0);
});
test('only physical front exits collect once; sides lose once, corners remain side losses',()=>{
 const {PusherPhysics}=load();let paid=0,lost=0;
 const p=new PusherPhysics(n=>paid+=n,n=>lost+=n);
 const front=p.coins[0].body,side=p.coins[1].body,corner=p.coins[2].body;
 front.position.set(0,-.4,3.65);side.position.set(3.3,-.4,1);corner.position.set(-3.4,-.4,3.7);
 p.update(1/60);
 assert.equal(paid,1);assert.equal(lost,2);assert.deepEqual(p.stats(),{coins:69,collected:1,lost:2});
 p.update(1/60);assert.equal(paid,1);assert.equal(lost,2);
 assert.ok(!p.world.bodies.includes(front),'collected body removed');
});
test('first unsupported physical edge remains authoritative if a falling side coin drifts forward',()=>{
 const {PusherPhysics}=load();let paid=0,lost=0;const p=new PusherPhysics(n=>paid+=n,n=>lost+=n);
 const b=p.coins[0].body;b.position.set(2.91,-.05,1);b.velocity.setZero();
 p.update(1/60);b.position.set(2.7,-.4,3.6);b.velocity.setZero();p.update(1/60);
 assert.equal(paid,0);assert.equal(lost,1);
});
test('invalid and inactive time do not advance physics; disposal is idempotent and prevents spawning',()=>{
 const {PusherPhysics}=load();const p=new PusherPhysics(()=>{});
 const time=p.world.time;for(const dt of [0,-1,NaN,Infinity])p.update(dt);
 assert.equal(p.world.time,time);assert.equal(p.burst(Infinity),0);assert.equal(p.burst(-3),0);
 p.dispose();p.dispose();assert.equal(p.world.bodies.length,0);assert.equal(p.dropCoin(),false);assert.equal(p.stats().coins,0);
});
test('untouched startup remains stable on both fixed decks over several complete strokes',()=>{
 const {PusherPhysics}=load();const p=new PusherPhysics(()=>{}),upper=p.coins.filter(c=>c.body.position.y>.6).map(c=>c.body);
 for(let i=0;i<720;i++)p.update(1/60);
 assert.ok(upper.every(b=>b.position.y>.6),'starting the motor must not empty the upper deck without new drops');
 assert.deepEqual(p.stats(),{coins:72,collected:0,lost:0},'seed placement is stable, not initially overhanging or intersecting the stroke');
 assert.ok(p.world.contactmaterials.every(m=>m.friction>0),'both levels use real friction, no frictionless upper conveyor');
 p.dispose();
});
test('front collection requires actual added pressure, not pre-overhanging startup coins',()=>{
 const {PusherPhysics}=load();let paid=0;const p=new PusherPhysics(n=>paid+=n);
 for(const c of p.coins)p.world.removeBody(c.body);p.coins.length=0;
 for(let i=0;i<4;i++)p.spawn(0,.04,1.71+i*.47);
 for(let i=0;i<240;i++)p.update(1/60);
 assert.equal(paid,0,'initial row settles without a fabricated startup payout');
 p.spawn(0,.04,1.24); // controlled extra coin, ahead of the retracted real face
 for(let i=0;i<240;i++)p.update(1/60);
 assert.ok(paid>0,'one extra coin transmits actual pressure through the lower pile');
 assert.equal(p.stats().lost,0);p.dispose();
});
test('upper seeded and newly dropped coins genuinely cascade forward onto the lower tray',()=>{
 const {PusherPhysics}=load();const p=new PusherPhysics(()=>{}),upper=p.coins.filter(c=>c.body.position.y>.6).map(c=>c.body),incoming=[],fallen=new Set(),rearSpills=new Set();
 const random=Math.random;let seed=195;
 Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 try{
  for(let i=0;i<720;i++)p.update(1/60);
  for(let i=0;i<3600;i++){
   if(i%6===0 && incoming.length<80 && p.dropCoin())incoming.push(p.coins[p.coins.length-1].body);
   p.update(1/60);
   for(const body of [...upper,...incoming]){if(body.position.y<.4 && body.position.z>1.3)fallen.add(body);if(body.position.y<.4 && body.position.z<-.45)rearSpills.add(body);}
  }
  assert.ok(upper.filter(b=>fallen.has(b)).length>=5,'added coins cause gradual forward transfer, not a startup dump');
  assert.equal(rearSpills.size,0,'nothing falls through the back of either supported deck');
  assert.ok(p.stats().collected>0,'sustained new input yields real front collections, not only cosmetic upper movement');
  assert.ok(incoming.some(b=>fallen.has(b)),'new paid/free input must also feed the lower shelf');
  assert.ok(p.stats().coins<=160);
 }finally{Math.random=random;p.dispose();}
});
test('entry gate defers unsafe drops until the real pusher retracts',()=>{
 const {PusherPhysics}=load();let paid=0;const p=new PusherPhysics(n=>paid+=n);
 const random=Math.random;let seed=195;
 Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 try {
  for(let i=0;i<60;i++)p.update(1/60);
  const before=p.stats().coins;
  assert.equal(p.dropCoin(),false,'closed feed cannot put a coin behind the moving face');
  assert.equal(p.stats().coins,before);
  for(let i=0;i<180;i++)p.update(1/60);
  assert.equal(p.dropCoin(),true,'deferred credit can enter when the feed opens');
  assert.equal(paid,0,'motor startup alone never creates a payout');
  assert.ok(p.stats().coins<=160);assert.equal(p.stats().collected,paid);
 } finally { Math.random=random; }
});
// Renderer boundary only: real Three geometry/matrices + real Cannon; no WebGL claim.
test('renderer boundary renders immediately, instances actual bodies, resizes and releases resources',()=>{
 const THREE=require('three');let renders=0,freed=false,lastScene,lastCamera;
 const children=[];
 const canvas={style:{},setAttribute(key,value){this[key]=value;},remove(){children.splice(children.indexOf(this),1);},getContext(){return new Proxy({createRadialGradient:()=>({addColorStop(){}}),measureText:()=>({width:100})},{get:(o,k)=>o[k]||(()=>{})});}};
 const previous=global.document;
 global.document={createElement:()=>({...canvas,style:{}})};
 class Renderer{
  constructor(){this.domElement={...canvas,style:{}};this.shadowMap={};}
  setPixelRatio(){} setSize(w,h){this.width=w;this.height=h;}
  render(s,c){renders++;lastScene=s;lastCamera=c;}
  dispose(){freed=true;}
 }
 try{
  const {PusherMachine,PUSHER_LAYOUT}=load({...THREE,WebGLRenderer:Renderer});
  const host={clientWidth:900,clientHeight:650,appendChild(c){children.push(c);}};
  const machine=new PusherMachine(host,()=>{});
  assert.equal(typeof machine.feedback,'function','background supports reactions to gameplay events');
  assert.equal(typeof machine.setCounters,'function','counters live on the cabinet');
  machine.setCounters({wallet:42,cleanProgress:2,silverProgress:2,goldProgress:1,queuedDrops:12,totalCollected:7});
  const display=lastScene.getObjectByName('pusher-counters');
  assert.ok(display?.isMesh && display.material.map?.isCanvasTexture,'counters are a textured 3D machine panel, not a separate DOM window');
  assert.match(children[0]['aria-label'],/Normal 2 of 3/,'cabinet announces the real three-normal-word goal');
  const version=display.material.map.version;
  machine.setCounters({wallet:42,cleanProgress:2,silverProgress:2,goldProgress:1,queuedDrops:12,totalCollected:7});
  assert.equal(display.material.map.version,version,'identical counters never upload a new texture');
  assert.equal(children.length,1,'only the original machine canvas is mounted');
  const flashes=['normal','silver','gold'].map(t=>lastScene.getObjectByName('pusher-meter-flash-'+t));
  assert.ok(flashes.every(x=>x?.isMesh),'threshold flashes are part of the cabinet');
  for(const [i,event] of ['mint','silver','gold'].entries()){
   machine.resetEffects();machine.feedback(event);
   assert.ok(flashes[i].visible && flashes[i].material.opacity>0,'completed meter flashes once');
   assert.ok(flashes.every((x,j)=>j===i||!x.visible),'unrelated meters do not flash');
   const opacity=flashes[i].material.opacity;machine.update(0);assert.equal(flashes[i].material.opacity,opacity);
  }
  machine.resetEffects();machine.feedback('gold');
  machine.update(1/60);
  const sparks=lastScene.getObjectByName('pusher-sparks');
  assert.ok(sparks?.isInstancedMesh && sparks.count>0 && sparks.count<=96,'one bounded instanced celebration batch');
  const particleCount=sparks.count;
  machine.update(0);assert.equal(sparks.count,particleCount,'pause freezes celebration');
  machine.resetEffects();assert.equal(sparks.count,0);
  machine.feedback('bonus');
  assert.equal(lastCamera.position.x,0,'responsive background camera is centered');
  assert.equal(renders,2);assert.equal(children.length,1);
  for(const dt of [0,-1,NaN,Infinity])machine.update(dt);
  assert.equal(renders,2,'paused/invalid ticks must not redraw a full-screen WebGL scene');
  assert.ok(lastScene.isScene);assert.equal(lastCamera.aspect,900/650);
  for(const [name,support] of [['fixed-lower-deck',PUSHER_LAYOUT.lowerDeck],['fixed-upper-deck',PUSHER_LAYOUT.upperDeck]]){
   const mesh=lastScene.getObjectByName(name),shape=support.half,position=support.position;
   assert.deepEqual(mesh.position.toArray(),position,'visible support uses collider position');
   assert.deepEqual([mesh.geometry.parameters.width,mesh.geometry.parameters.height,mesh.geometry.parameters.depth],shape.map(x=>x*2),'no unsupported visible edge or hidden moving floor');
  }
  const instances=[];lastScene.traverse(o=>{if(o.isInstancedMesh && o.name!=='pusher-sparks')instances.push(o);});
  assert.ok(instances.length>=2,'edge and engraved face layers are instanced');
  assert.ok(instances.every(o=>o.count===72));
  assert.equal(machine.dropCoin(),true);assert.equal(machine.burst(2),2);
  machine.update(1/60);assert.ok(instances.every(o=>o.count===75));
  const matrix=new THREE.Matrix4();instances[0].getMatrixAt(0,matrix);
  const pos=new THREE.Vector3().setFromMatrixPosition(matrix);
  assert.ok(pos.distanceTo(new THREE.Vector3(-2.34,.69,.15))<.2,'render transforms follow bodies');
  machine.setReducedMotion(true);machine.feedback('gold');machine.update(1/60);assert.equal(machine.stats().coins,75);
  assert.ok(flashes.every(x=>!x.visible && x.material.opacity===0),'reduced motion suppresses meter flashes');
  machine.setReducedMotion(false);machine.feedback('mint');
  for(let i=0;i<6;i++)machine.update(.1);
  assert.ok(flashes.every(x=>!x.visible && x.material.opacity===0),'threshold flashes expire, not persistent panels');
  host.clientWidth=380;host.clientHeight=400;machine.resize();assert.equal(lastCamera.aspect,.95);
  machine.dispose();machine.dispose();assert.equal(children.length,0);assert.ok(freed);assert.equal(machine.dropCoin(),false);
 }finally{global.document=previous;}
});
