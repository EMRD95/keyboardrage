const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');

// State-machine unit fixture ONLY. Real PhysX collision tests are separate.
async function fixture(){
 let memory;const bodies=new Map();let next=1;const joints=new Map();let nextJoint=1;
 const body=(x,y,z)=>{const id=next++;bodies.set(id,{p:[x,y,z,0,0,0,1],angular:0,angle:0,damping:.9});return id;};
 const physics={
  px_init(){bodies.clear();joints.clear();next=1;return 1;},
  px_box(x,y,z){return body(x,y,z);},px_coin(x,y,z){return body(x,y,z);},
  px_pose(id,p){new Float32Array(memory.buffer,p,7).set(bodies.get(id).p);},
  px_target(id,x,y,z,qx,qy,qz,qw){const b=bodies.get(id);const old=b.p;b.p=[x,y,z,qx,qy,qz,qw];for(const [_,j]of joints)if(j.a===id){const c=bodies.get(j.b);c.p[0]+=x-old[0];c.p[1]+=y-old[1];c.p[2]+=z-old[2];}},
  px_place(id,...p){bodies.get(id).p=p;},px_velocity(id,vx,vy,vz,ax,ay,az){bodies.get(id).angular=az;},
  px_config(id,locks,ld,ad){bodies.get(id).damping=ad;},px_impulse(){},px_remove(id){bodies.delete(id);},
  px_step(dt){for(const b of bodies.values())if(b.angular){b.angle+=b.angular*dt;b.angular*=Math.exp(-b.damping*dt);b.p[5]=Math.sin(b.angle/2)*Math.SQRT1_2;b.p[6]=Math.cos(b.angle/2)*Math.SQRT1_2;}},
  px_fixed_joint(a,b){const id=nextJoint++;joints.set(id,{a,b});return id;},px_remove_joint(id){joints.delete(id);},px_angular_z(id){return bodies.get(id).angular;}
 };
 const bytes=fs.readFileSync(path.join(__dirname,'../public/native/pusher-machine.wasm'));
 const {instance}=await WebAssembly.instantiate(bytes,{physics});const api=instance.exports;memory=api.memory;api._initialize?.();assert.equal(api.machine_init(12345),1);
 const state=()=>Array.from(new Float32Array(memory.buffer,api.machine_state(),26));
 const step=seconds=>{for(let i=0;i<Math.ceil(seconds*60);i++)api.machine_update(1/60);};
 return {api,state,step,bodies,joints};
}

test('native cabinet provenance verifies C source and actual compiled bytes',()=>{
 const root=path.join(__dirname,'..');const report=JSON.parse(fs.readFileSync(path.join(root,'public/native/pusher-machine.build.json')));
 const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex');
 assert.equal(hash(report.source),report.sourceSha256);assert.equal(hash('public/native/pusher-machine.wasm'),report.wasmSha256);assert.equal(report.unityOrDecompiledCode,false);
});
test('original C state starts with 72 playfield tokens and nine prize-bay items',async()=>{
 const f=await fixture();assert.equal(f.state()[2],81);assert.equal(f.state()[25],1);assert.equal(f.state()[3],0);f.api.machine_dispose();
});
test('C active time rejects invalid deltas and freezes all mechanisms without update',async()=>{
 const f=await fixture();const before=f.state();for(const dt of [0,-1,NaN,Infinity])f.api.machine_update(dt);assert.deepEqual(f.state(),before);
 f.api.machine_update(100);assert.ok(f.state()[0]<=.101,'catch-up bounded to six steps');f.api.machine_dispose();
});
test('C credit queues retain independent claw and spin plays while mechanisms run',async()=>{
 const f=await fixture();assert.equal(f.api.machine_claw(),1);assert.equal(f.api.machine_claw(),1);assert.equal(f.api.machine_spin(),1);
 f.step(.5);const s=f.state();assert.equal(s[21],1);assert.equal(s[22],0);assert.ok(s[5]>0);assert.equal(s[6],1);
 f.step(20);assert.equal(f.state()[21],0);assert.equal(f.state()[5],0);assert.equal(f.state()[6],0);f.api.machine_dispose();
});
test('C body cap rejects new feed without pretending to spawn a token',async()=>{
 const f=await fixture();let accepted=0;while(f.api.machine_drop(0))accepted++;
 assert.equal(f.state()[2],224);assert.equal(accepted,143);assert.equal(f.api.machine_drop(0),0);assert.equal(f.state()[2],224);f.api.machine_dispose();
});
test('C manual tilt and clutch admissions enforce active-time cooldowns',async()=>{
 const f=await fixture();assert.equal(f.api.machine_try_tilt(),1);assert.equal(f.api.machine_try_tilt(),0);
 assert.equal(f.api.machine_try_skill_stop(),1);assert.equal(f.api.machine_try_skill_stop(),0);
 f.step(1);assert.equal(f.state()[1],-1.75);f.step(3.2);assert.equal(f.api.machine_try_tilt(),1);assert.equal(f.api.machine_try_skill_stop(),1);f.api.machine_dispose();
});
test('C skill-stop freezes the motor rather than advancing a paused stroke',async()=>{
 const f=await fixture();f.api.machine_skill_stop(1);const initial=f.state()[1];f.step(1);assert.equal(f.state()[1],initial);f.api.machine_skill_stop(0);f.step(.3);assert.notEqual(f.state()[1],initial);f.api.machine_dispose();
});
