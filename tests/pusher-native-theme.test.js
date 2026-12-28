const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
function fixture(failure=false){
 const doc={hidden:false,createElement(){return {ownerDocument:doc,hidden:true,remove(){this.removed=true;}};}};
 const canvas={ownerDocument:doc,parentNode:{insertBefore(){}}};
 let release;let created;
 class Machine{
  constructor(){created=this;this.disposals=0;this.claws=0;this.spins=0;}
  ready(){return failure?Promise.reject(new Error('native load failed')):new Promise(resolve=>{release=resolve;});}
  dispose(){this.disposals++;}resize(){}update(){}feedback(){}setCounters(){}resetEffects(){}dropCoin(){return true;}
  triggerClaw(){this.claws++;return true;}triggerSpin(){this.spins++;return true;}
 }
 const src=fs.readFileSync(require('node:path').join(__dirname,'../themes/coin-pusher.ts'),'utf8');
 const code=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 const mod={exports:{}};new Function('require','module','exports',code)(()=>{},mod,mod.exports);
 const r=mod.exports.createCoinPusherBackground({renderer:{domElement:canvas}},async()=>({PusherMachine:Machine}));
 return {r,get machine(){return created;},finish(){release();}};
}
test('optional word events are rejected for classic machines and gated for deluxe',async()=>{
 const f=fixture();assert.equal(f.r.wordEvent(0,true,4),false);const p=f.r.ready();await Promise.resolve();await Promise.resolve();f.finish();await p;f.r.setVisible(true);assert.equal(f.r.wordEvent(0,true,4),false);let calls=0;f.machine.wordEvent=()=>{calls++;return true;};assert.equal(f.r.wordEvent(0,true,4),true);f.r.setVisible(false);assert.equal(f.r.wordEvent(-1,false,0),false);f.r.setVisible(true);f.r.dispose();assert.equal(f.r.wordEvent(0,true,4),false);assert.equal(calls,1);
});
test('native readiness awaits actual WASM loading and disposal releases loading machine once',async()=>{
 const f=fixture();let ready=false;const p=f.r.ready().then(()=>{ready=true;});await Promise.resolve();await Promise.resolve();
 assert.equal(ready,false);assert.ok(f.machine);f.r.dispose();assert.equal(f.machine.disposals,1);f.finish();await p;assert.equal(f.machine.disposals,1);
});
test('native failure keeps its explanatory cabinet until explicit retry or disposal',async()=>{
 const f=fixture(true);await assert.rejects(f.r.ready(),/native load failed/);assert.equal(f.machine.disposals,0);
 f.r.dispose();assert.equal(f.machine.disposals,1);await assert.rejects(f.r.ready());assert.equal(f.machine.disposals,1);
});
test('native claw and spin entry points are gated by theme visibility and disposal',async()=>{
 const f=fixture();const p=f.r.ready();await Promise.resolve();await Promise.resolve();f.finish();await p;
 assert.equal(f.r.triggerClaw(),false);f.r.setVisible(true);assert.equal(f.r.triggerClaw(),true);assert.equal(f.r.triggerSpin(),true);
 assert.equal(f.machine.claws,1);assert.equal(f.machine.spins,1);f.r.dispose();assert.equal(f.r.triggerSpin(),false);
});
