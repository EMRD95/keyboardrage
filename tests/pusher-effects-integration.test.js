const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');
function realEngine(saved){
 const context={exports:{}};
 const source=fs.readFileSync(path.join(__dirname,'../public/pusher-engine.ts'),'utf8');
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,context);
 return new context.exports.PusherEngine(()=>{throw Error('No reward RNG');},saved,Date.now());
}
test('real engine thresholds feed existing paid queue and separate claw/spin queues',()=>{
 const f=fixture(),g=f.g;g.pusher=realEngine();f.setAccept(false);
 for(const tier of ['silver','gold','common','silver','gold','common'])g.completePusherWord({pusherTier:tier},true);
 g.pusher.typo();g.completePusherWord({pusherTier:'silver'},false);g.completePusherWord({pusherTier:'gold'},false);
 assert.equal(g.pusher.snapshot().silverProgress,2);assert.equal(g.pusher.snapshot().goldProgress,2);
 for(const tier of ['silver','gold','common','common','common'])g.completePusherWord({pusherTier:tier},true);
 assert.equal(g.pusher.snapshot().wallet,31);assert.equal(g.pusherPaid,1);assert.equal(g.pusherClaw,1);assert.equal(g.pusherSpin,1);
 for(let i=0;i<10;i++)g.tickPusher(50);
 assert.equal(g.pusher.snapshot().wallet,31);assert.equal(g.pusherPaid,1);
 f.setAccept(true);for(let i=0;i<10;i++)g.tickPusher(50);
 assert.deepEqual(f.drops,[false]);assert.deepEqual(f.mechanisms,['claw','spin']);
 assert.equal(g.pusher.snapshot().wallet,30);assert.equal(g.pusher.snapshot().totalSpent,1);assert.equal(g.pusher.snapshot().totalCollected,0);
 g.pusher.collectCoins(4);assert.equal(g.pusher.snapshot().wallet,34);assert.equal(g.pusher.snapshot().totalCollected,4);
});
test('restart preserves unaccepted earned credits without wiping wallet or stats',async()=>{
 const f=fixture(),g=f.g;g.pusher=realEngine();g.pusher.collectCoins(4);
 Object.assign(g,{pusherClaw:7,pusherSpin:9,pusherPaid:3,startSequence:1,pusherEffects:{reset(){}},arcade:{reset(){}},arcadeUI:{reset(){}},clearWords(){},fetchWords:async()=>{},waitForThemeBeforeWords:async()=>{}});
 const before=g.pusher.snapshot();g.restart(40);await Promise.resolve();
 assert.equal(g.pusherClaw,7);assert.equal(g.pusherSpin,9);assert.equal(g.pusherPaid,3);
 g.tickPusher(100);assert.deepEqual(f.mechanisms,['claw','spin']);assert.deepEqual(f.drops,[]);
 assert.equal(g.pusherClaw,6);assert.equal(g.pusherSpin,8); // accepted work is not requeued
 g.restart(40);assert.equal(g.pusherClaw,6);assert.equal(g.pusherSpin,8);
 assert.equal(g.pusher.snapshot().wallet,before.wallet);assert.equal(g.pusher.snapshot().totalCollected,4);
 const reload=realEngine(JSON.parse(JSON.stringify(g.pusher.serialize())));
 assert.equal(reload.snapshot().wallet,34);assert.equal(Object.hasOwn(reload.serialize(),'pusherClaw'),false);
});
// Execute real Game boundary methods without bootstrapping WebGL or shipping test hooks.
function fixture(){
 const file=ts.createSourceFile('game.ts',fs.readFileSync(path.join(__dirname,'../public/game.ts'),'utf8'),ts.ScriptTarget.Latest,true);
 const cls=file.statements.find(n=>ts.isClassDeclaration(n)&&n.name.text==='Game');
 const names=['tickPusher','completePusherWord','animate','beginActiveWord','restart'];
 const code=cls.members.filter(m=>names.includes(m.name?.getText(file))).map(m=>m.getText(file)).join('\n');
 const context={console,Date,performance,LOGICAL_HEIGHT:1000,requestAnimationFrame:()=>1};vm.runInNewContext(ts.transpileModule('class Harness{'+code+'};globalThis.Harness=Harness;',{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText,context);
 const g=new context.Harness(),drops=[],effects=[],feedback=[],mechanisms=[];let accept=true,spent=0,persisted=0;
 const runtime={update(){},triggerClaw(){if(!accept)return false;mechanisms.push('claw');return true;},triggerSpin(){if(!accept)return false;mechanisms.push('spin');return true;},dropCoin(free){if(!accept)return false;drops.push(free);return true;},feedback(e){feedback.push(e);}};
 Object.assign(g,{theme:'coin-pusher',pusherFree:0,pusherPaid:0,pusherClaw:0,pusherSpin:0,pusherDropClock:0,pusherBurstClock:0,pusherDailyCheck:Date.now(),WPM:40,timeElapsed:0,lastTimestamp:0,pause:false,isGameOver:false,words:[],renderer:{render(){}},syncWordSprite(){},removeWord(){},generateWords(){},gameOver(){},
   pusher:{snapshot:()=>({wallet:30}),spendCoin:()=>{spent++;return true;},refill:()=>0,typo(){},completeWord:()=>({earned:0,bonus:true,freeDrops:0,mechanism:'claw',burstTier:'silver'})},
   threeThemeInstances:new Map([['coin-pusher',runtime]]),pusherEffects:{complete:x=>effects.push(x),update(){}},reducedMotion:false,
   persistPusher:()=>persisted++,updateWordTexture:()=>{},updateHud:()=>{}});
 return{g,drops,effects,feedback,mechanisms,setAccept:x=>accept=x,spent:()=>spent,persisted:()=>persisted};
}
test('startup and busy machine retain every queued mechanism until acceptance',()=>{
 const f=fixture(),g=f.g;f.setAccept(false);
 for(let i=0;i<180;i++)g.completePusherWord({pusherTier:'silver'},true);
 g.pusher.completeWord=()=>({earned:0,bonus:true,freeDrops:0,mechanism:'spin',burstTier:'gold'});
 for(let i=0;i<180;i++)g.completePusherWord({pusherTier:'gold'},true);
 assert.equal(g.pusherClaw,180);assert.equal(g.pusherSpin,180);
 const runtime=g.threeThemeInstances.get('coin-pusher');g.threeThemeInstances.clear();g.tickPusher(50);
 g.threeThemeInstances.set('coin-pusher',runtime);g.tickPusher(50);
 assert.equal(g.pusherClaw,180);assert.equal(g.pusherSpin,180);assert.deepEqual(f.mechanisms,[]);
 f.setAccept(true);g.tickPusher(50);
 assert.deepEqual(f.mechanisms,['claw','spin']);assert.equal(g.pusherClaw,179);assert.equal(g.pusherSpin,179);
 for(let i=0;i<179;i++)g.tickPusher(50);
 g.tickPusher(50);assert.equal(f.mechanisms.length,360);assert.equal(g.pusherClaw,0);assert.equal(g.pusherSpin,0);
 assert.deepEqual(f.drops,[]);assert.equal(f.spent(),0);
});
test('more than 128 earned paid credits survive backpressure and empty wallet',()=>{
 const f=fixture(),g=f.g;f.setAccept(false);
 g.pusher.completeWord=()=>({earned:1,mechanism:null,burstTier:null});
 for(let i=0;i<180;i++)g.completePusherWord({pusherTier:'common'},true);
 assert.equal(g.pusherPaid,180);
 g.pusher.snapshot=()=>({wallet:0});g.tickPusher(500);g.tickPusher(500);g.tickPusher(500);g.tickPusher(500);g.tickPusher(500);
 assert.equal(g.pusherPaid,180);assert.equal(f.spent(),0);
});
test('blocked paid drops retain coin credit without debiting wallet',()=>{
 const f=fixture();f.setAccept(false);f.g.pusherPaid=2;
 for(let i=0;i<12;i++)f.g.tickPusher(50);
 assert.equal(f.g.pusherPaid,2);assert.equal(f.spent(),0);
 f.setAccept(true);for(let i=0;i<10;i++)f.g.tickPusher(50);
 assert.deepEqual(f.drops,[false]);assert.equal(f.spent(),1);assert.equal(f.g.pusherPaid,1);
});
test('queued rewards retry only from active coin-pusher frames',()=>{
 for(const state of [{pause:true},{isGameOver:true},{theme:'classic'}]){
  const f=fixture();Object.assign(f.g,{pusherClaw:1,pusherSpin:1,pusherPaid:1},state);
  f.g.tickPusher(500);assert.deepEqual(f.mechanisms,[]);assert.deepEqual(f.drops,[]);
  f.g.animate(16);assert.deepEqual(f.mechanisms,[]);assert.deepEqual(f.drops,[]);
 }
});
test('typo then missed word resets per-word input before a clean next completion',()=>{
 const f=fixture(),g=f.g;
 const missed={text:'lost ',originalText:'lost ',y:1001,speed:0},next={text:'a ',originalText:'a ',y:100,speed:0};
 g.words=[missed,next];g.activeWordStartedAt=123;g.activeWordKeystrokes=2;g.activeWordTypos=1;g.typos=1;
 g.animate(16);
 assert.equal(g.words[0],next);assert.equal(g.activeWordStartedAt,0);assert.equal(g.activeWordKeystrokes,0);assert.equal(g.activeWordTypos,0);
 g.beginActiveWord(next);
 let clean;g.pusher.completeWord=(_tier,value)=>{clean=value;return{earned:0,freeDrops:0,mechanism:null,burstTier:null};};
 g.completePusherWord(next,g.activeWordTypos===0);assert.equal(clean,true);
});
test('dirty word completion never emits positive visual feedback',()=>{
 const f=fixture();f.g.pusher.completeWord=()=>({earned:0,bonus:false,freeDrops:0,mechanism:null,burstTier:null});
 f.g.completePusherWord({pusherTier:'gold',sprite:{fixture:true}},false);
 assert.deepEqual(f.feedback,[]);assert.deepEqual(f.effects,[]);assert.equal(f.persisted(),1);
});
test('clean words celebrate even before any coin or tier threshold is earned',()=>{
 const f=fixture();f.g.pusher.completeWord=()=>({earned:0,bonus:false,freeDrops:0,mechanism:null,burstTier:null});
 f.g.completePusherWord({pusherTier:'common',sprite:{fixture:true}},true);
 assert.equal(f.effects.length,1);assert.deepEqual(f.feedback,['word']);
});
test('word rewards drive typed-word effects and tier-specific machine feedback',()=>{
 const f=fixture(),sprite={fixture:true};f.g.completePusherWord({pusherTier:'silver',sprite},true);
 assert.equal(f.g.pusherFree,0);assert.equal(f.g.pusherPaid,0);assert.equal(f.g.pusherClaw,1);assert.deepEqual(f.feedback,['silver']);
 assert.equal(f.effects.length,1);assert.equal(f.effects[0].sprite,sprite);assert.equal(f.effects[0].burstTier,'silver');assert.equal(f.persisted(),1);
});
