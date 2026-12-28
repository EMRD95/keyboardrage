const{test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');const ts=require('typescript');const root=path.resolve(__dirname,'..');
if(!vm.SourceTextModule){test('reference-behavior regressions execute actual C and PhysX',()=>{const env={...process.env};delete env.NODE_TEST_CONTEXT;const r=require('node:child_process').spawnSync(process.execPath,['--experimental-vm-modules','--test',__filename],{env,encoding:'utf8',timeout:180000});assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/# pass [1-9]\d*\b/);});}else{
async function fixture(t,seed=12345){
 const pkg=path.join(root,'node_modules/physx-js-webidl'),context=vm.createContext({window:{},console,WebAssembly,TextDecoder,TextEncoder,URL,performance,setTimeout,clearTimeout,fetch});
 const vendor=new vm.SourceTextModule(fs.readFileSync(path.join(pkg,'physx-js-webidl.mjs'),'utf8'),{context,initializeImportMeta(m){m.url='file://'+path.join(pkg,'physx-js-webidl.mjs');}});await vendor.link(()=>{throw Error('unexpected vendor import');});await vendor.evaluate();const factory=()=>vendor.namespace.default({wasmBinary:fs.readFileSync(path.join(pkg,'physx-js-webidl.wasm'))});
 const js=ts.transpileModule(fs.readFileSync(path.join(root,'public/pusher-physx.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,mod={exports:{}};new Function('require','module','exports',js)(()=>factory,mod,mod.exports);
 const world=await mod.exports.PhysXPusherWorld.create({dynamicCCD:'speculative'});const coinIds=new Set(),coin=world.imports.px_coin;world.imports.px_coin=(...args)=>{const id=coin(...args);coinIds.add(id);return id;};const boxes=[],box=world.imports.px_box;world.imports.px_box=(...args)=>{const id=box(...args);boxes.push({id,args});return id;};t.after(()=>world.dispose());const{instance}=await WebAssembly.instantiate(fs.readFileSync(path.join(root,'public/native/pusher-deluxe.wasm')),{physics:world.imports});const a=instance.exports;world.setMemory(a.memory);a._initialize?.();assert.equal(a.machine_init(seed),1);
 const state=()=>Array.from(new Float32Array(a.memory.buffer,a.machine_state(),70));const poses=()=>{const p=a.machine_poses();return Array.from({length:a.machine_pose_count()},(_,i)=>Array.from(new Float32Array(a.memory.buffer,p+i*36,9)));};
 return{a,world,boxes,coinIds,state,poses,step(n){for(let i=0;i<n;i++)a.machine_update(1/60);}};
}
test('word receipts do not launch stock, accelerate the motor or mint invented combo mechanisms',async t=>{
 const f=await fixture(t),control=await fixture(t);for(let i=0;i<20;i++)assert.equal(f.a.machine_word(0,1,8),1);
 assert.equal(f.state()[20],0,'typing is not an automatic tower foundry');assert.equal(f.state()[35],0,'reels require physical machine events, not an arbitrary word milestone');assert.equal(f.state()[39],0,'motor remains at reference cadence');
 for(let i=0;i<3;i++){f.a.machine_word(1,1,5);f.a.machine_word(2,1,5);}
 assert.equal(f.state()[19],0,'silver word receipts do not fabricate a shield independently of collected prizes');assert.equal(f.state()[23],0,'base normal coins remain owned by Game admission');
 let flap=0;for(let i=0;i<120;i++){f.step(1);flap=Math.max(flap,Math.abs(f.state()[38]));control.step(1);}assert.equal(flap,0,'there is no automatic flipper kicking stock into the air');assert.deepEqual(f.state().slice(2,5),control.state().slice(2,5),'word receipts do not alter natural idle transfer or payout');
});
test('seed stock has individually oriented coins rather than a rigid stamped grid',async t=>{const f=await fixture(t),coins=f.poses().filter(p=>p[1]===0);assert.ok(coins.filter(p=>Math.abs(p[6])>.2).length>20,'initial coin faces have varied physical yaw');f.step(960);assert.ok(f.state()[2]>=180);assert.equal(f.state()[2]+f.state()[3]+f.state()[4],250);});
test('moving shelf has physical clearance instead of passing through a solid rear wall',async t=>{
 const f=await fixture(t),shelf=f.boxes.find(b=>Math.abs(b.args[1]-.57)<.001&&b.args[7]),rear=f.boxes.filter(b=>!b.args[7]&&Math.abs(b.args[2]+3.48)<.001&&b.args[3]>3);assert.ok(shelf);assert.ok(rear.length);f.step(120);const p=f.world.bodies.get(shelf.id).actor.getGlobalPose().p,center=[p.x,p.y,p.z];for(const b of rear){const overlap=[0,1,2].map(i=>Math.min(center[i]+shelf.args[i+3],b.args[i]+b.args[i+3])-Math.max(center[i]-shelf.args[i+3],b.args[i]-b.args[i+3]));assert.ok(!overlap.every(v=>v>1e-5),'the physical shelf is intersecting a solid rear-case collider: '+overlap);}
});
test('initial lower stock does not begin embedded in the moving front face',async t=>{
 const f=await fixture(t),face=f.boxes.find(b=>Math.abs(b.args[1]-.325)<.001&&b.args[7]);assert.ok(face);const front=face.args[2]+face.args[5],lower=f.poses().filter(p=>p[1]===0&&p[3]<.1);assert.equal(lower.length,105);for(const p of lower)assert.ok(p[4]-.15>=front+.002,'lower coin starts inside the pusher face, causing solver ejection: '+p[4]);
});
test('paid drops never sink deeply into the moving plate over sixty seconds',async t=>{
 const{coinPenetratesBox}=require('./helpers/pusher-contact-sat');for(const seed of [12345,42,98765,2026]){
  const f=await fixture(t,seed),shelf=f.boxes.find(b=>Math.abs(b.args[1]-.57)<.001&&b.args[7]);let nativeSteps=0,pending=0,accepted=0;
  const fetch=f.world.scene.fetchResults.bind(f.world.scene);f.world.scene.fetchResults=(...args)=>{const result=fetch(...args);nativeSteps++;const sp=f.world.bodies.get(shelf.id).actor.getGlobalPose().p,z=sp.z;
   for(const id of f.coinIds){const body=f.world.bodies.get(id);if(!body)continue;const tr=body.actor.getGlobalPose(),v=tr.p,q=tr.q,p=[id,0,v.x,v.y,v.z,q.x,q.y,q.z,q.w];if(Math.abs(p[2])>3.03||Math.abs(p[4]-z)>2.535)continue;const ny=1-2*(p[5]*p[5]+p[7]*p[7]),hy=.15*Math.sqrt(Math.max(0,1-ny*ny))+.0275*Math.abs(ny);if(p[3]-hy>=.635||p[3]+hy<=.505)continue;assert.equal(coinPenetratesBox(p,[0,.57,z],[2.85,.08,2.355],.015),false,`deep shelf penetration, seed=${seed}, nativeStep=${nativeSteps}, id=${id}, pose=${p}`);}return result;};
  for(let frame=1;frame<=3600;frame++){if(frame%60===1){assert.equal(f.a.machine_word(0,1,6),1);pending++;}if(pending&&f.a.machine_drop(0)){pending--;accepted++;}f.step(1);}assert.equal(pending+accepted,60);assert.ok(accepted>=50,'backpressure must permit sustained real inputs');
  assert.equal(nativeSteps,7200,'audit every native120Hz step, not only60Hz render snapshots');t.diagnostic(`seed=${seed}: ${nativeSteps} native steps without >.015 solid penetration`);f.world.dispose();
 }
});
test('paid inlet rejects births overlapping an existing physical coin',async t=>{
 const f=await fixture(t),p=f.world.p,shape=id=>p.SupportFunctions.prototype.PxActor_getShape(f.world.bodies.get(id).actor,0);let accepted=0;
 for(let frame=0;frame<600;frame++){if(frame%6===0){const before=f.poses();if(f.a.machine_drop(0)){accepted++;const old=new Set(before.map(p=>p[0])),coin=f.poses().find(p=>!old.has(p[0]));assert.ok(coin);for(const other of before){if(Math.hypot(coin[2]-other[2],coin[3]-other[3],coin[4]-other[4])>.5)continue;const a=f.world.transform(...coin.slice(2)),b=f.world.transform(...other.slice(2));let overlap;try{overlap=p.PxGeometryQuery.prototype.overlap(shape(coin[0]).getGeometry(),a,shape(other[0]).getGeometry(),b);}finally{p.destroy(a);p.destroy(b);}assert.equal(overlap,false,`paid birth inside existing body: frame=${frame}, new=${coin[0]}, existing=${other[0]}`);}}}f.step(1);}assert.ok(accepted>=20,'backpressure must still admit physically available input');
});
test('upper shelf itself reciprocates with a flush front rather than two detached pushing walls',async t=>{
 const f=await fixture(t),shelf=[...f.world.bodies.values()].find(b=>{const p=b.actor.getGlobalPose().p;return Math.abs(p.y-.57)<.001&&Math.abs(p.z+1.005)<.001;});assert.ok(shelf);assert.equal(shelf.kinematic,true,'upper floor must be the actual moving rigid body');
 const read=()=>{const p=shelf.actor.getGlobalPose().p;return[p.x,p.y,p.z];};const start=read();f.step(120);const back=read();assert.ok(Math.abs(back[1]-.57)<.001);assert.ok(back[2]<start[2]-1.3);assert.ok(Math.abs(f.state()[69]-back[2])<.001,'renderer reads the real shelf location');f.step(120);assert.ok(Math.abs(read()[2]-start[2])<.01);
});
test('tower reward waits for the moving shelf to support its spawn footprint',async t=>{
 const f=await fixture(t);f.step(120);assert.ok(f.state()[69]+2.355<.93,'start retracted');const prize=f.poses().find(p=>p[1]===7);assert.ok(prize);f.world.imports.px_place(prize[0],0,-.4,3.6,0,0,0,1);f.step(1);assert.equal(f.state()[20],15);
 const before=new Set(f.poses().map(p=>p[0]));let waited=0;while(f.state()[69]+2.355<.93&&waited++<240){assert.equal(f.state()[20],15,'unsupported tower coins stay queued');f.step(1);}assert.ok(waited>30&&waited<240);if(f.state()[20]===15)f.step(1);assert.equal(f.state()[20],14,'tower feed resumes on a supported phase');assert.ok(f.state()[69]+2.355>.93);assert.ok(f.poses().some(p=>!before.has(p[0])&&p[1]===0&&Math.abs(p[2]-1.65)<.01&&Math.abs(p[4]-.75)<.02),'actual tower coin is present at the supported feed');
});
test('paid coins enter a real pegboard and fall forward onto the upper deck',async t=>{
 const f=await fixture(t),before=new Set(f.poses().map(p=>p[0]));assert.equal(f.a.machine_drop(0),1);const coin=f.poses().find(p=>!before.has(p[0]));assert.ok(coin);assert.ok(coin[3]>4,'coin starts at the top of the original-style peg field, not invisibly above the tray');
 let reachedDeck=false,deflection=0;for(let i=0;i<600;i++){f.step(1);const p=f.poses().find(p=>p[0]===coin[0]);if(!p)break;deflection=Math.max(deflection,Math.abs(p[2]-coin[2]));if(p[3]<1.2&&p[4]>.10){reachedDeck=true;break;}}
 assert.ok(reachedDeck,'gravity carries the coin out of the peg field onto the actual upper bed');assert.ok(deflection>.06,'real peg contacts deflect a coin emitted with zero horizontal velocity');t.diagnostic('physical lateral deflection='+deflection);assert.equal(f.state()[56],0,'pegboard crossing is acknowledged exactly once');assert.ok(f.state()[50]>=0&&f.state()[50]<5,'actual lateral exit selects one BONUS lane');
});
test('right-hand prize tray and claw deliver a physical prize onto the bed',async t=>{
 const f=await fixture(t),prizes=f.poses().filter(p=>p[1]>0),ids=new Set(prizes.map(p=>p[0]));assert.equal(prizes.length,9);assert.ok(prizes.every(p=>p[2]>3),'prizes occupy the side tray, not an overhead cache blocking the central board');
 f.step(60);assert.equal(f.state()[4],0,'side tray prizes are not misclassified as main-bed side losses');assert.equal(f.a.machine_claw(),1);let lifted=false,released=false;
 for(let i=0;i<600;i++){f.step(1);for(const p of f.poses())if(ids.has(p[0])){lifted ||= p[3]>3.1;released ||= Math.abs(p[2])<2.8&&p[4]>.1&&p[3]<1.7;}}
 assert.ok(lifted);assert.ok(released,'a real fixed joint carries and releases the original prize into the physical coin bed');
});
test('automatic claw follows the short reference cycle rather than a seven-second crane tour',async t=>{
 const f=await fixture(t);assert.equal(f.a.machine_claw(),1);let releaseFrame=-1;
 for(let i=0;i<135;i++){f.step(1);if(f.state()[5]===6&&releaseFrame<0)releaseFrame=i;}
 assert.ok(releaseFrame>=0&&releaseFrame<90,'release occurs around1.25seconds');assert.equal(f.state()[5],0,'cycle completes around2seconds');
});
test('wheel uses a real gold ball falling through a horizontal six-hole dish',async t=>{
 const f=await fixture(t);assert.equal(f.a.machine_spin(),1);f.step(1);assert.equal(f.state()[51],1,'SPIN releases a real sphere above the left horizontal wheel');assert.ok(f.state()[52]<-3);assert.ok(f.state()[53]>1.2);
 let crossed=false,resolved=false;for(let i=0;i<3600;i++){f.step(1);const s=f.state();if(s[51]&&s[53]<1.05)crossed=true;if(!s[6]){resolved=true;break;}}
 assert.ok(crossed,'the ball traverses a real opening before any payout');assert.ok(resolved,'the physically entered hole ends the paid spin');assert.ok(f.state()[55]>=0&&f.state()[55]<6,'measured wheel-relative crossing selects one of six holes');assert.ok(f.state()[20]>0||f.state()[23]>0||f.state()[24]>0);
});
test('BONUS requires the highlighted sensor and starts five independently stopping reels',async t=>{
 const f=await fixture(t);
 const sensor=bin=>{const ids=new Set(f.poses().map(p=>p[0]));assert.equal(f.a.machine_drop(0),1);const p=f.poses().find(p=>!ids.has(p[0]));f.world.imports.px_place(p[0],(bin-2)*1.06,1.60,.20,0,0,0,1);f.step(1);};
 sensor(2);assert.equal(f.state()[49],0,'a coin in an unhighlighted lane must not light a BONUS letter');
 for(let bin=0;bin<5;bin++){let waited=0;while(f.state()[63]!==bin&&waited++<1000)f.step(1);assert.ok(waited<1000);f.step(3);sensor(bin);}
 f.step(1); // Completed sensors are consumed by the next fixed-step controller tick.
 assert.ok(f.state()[35]>0||f.state()[36]>0,'all five timed letters queue the fruit machine');f.step(1);const expected=[...f.state().slice(12,15),f.state()[61],f.state()[62]];assert.equal(expected.length,5);
 let active=0;for(let i=0;i<1200;i++){f.step(1);if(f.state()[36])active++;else if(active)break;}assert.ok(active>0);assert.equal(f.state()[36],0);
 const angles=[...f.state().slice(32,35),f.state()[59],f.state()[60]];for(let i=0;i<5;i++){const sector=((Math.round(angles[i]/(Math.PI/2))%4)+4)%4;assert.equal(sector,expected[i],'native drum physically stops at its preselected face');}
});
}
