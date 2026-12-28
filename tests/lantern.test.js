const {test}=require('node:test');
const assert=require('node:assert/strict');
const {open,load}=require('./helpers/koi-world');
function start(){const r=new (load('koi-engine').KoiRun)();r.festival=new (load('lantern').Festival)();return r;}
test('festival uses clean words and never replaces an earned word coin',()=>{
  const r=start();r.finish('gold',false,'ink');
  for(let i=0;i<4;i++)r.finish('common',true,'lake');
  assert.equal(r.mints.length,4);assert.deepEqual(r.mints.map(m=>m.gift),[undefined,undefined,undefined,0]);
  r.finish('gold',true,'night');r.finish('silver',true,'lit');assert.equal(r.mints[5].gift,1);
  assert.equal(r.festival.album,0);
});
test('centre opens each gift, duplicate compensation, four trios and complete album',()=>{
 const r=start(),f=r.festival;
 f.land(r,0,false);assert.equal(f.album,0);assert.equal(r.treasure,20);
 f.land(r,0,true);assert.equal(r.pending,6);f.land(r,0,true);assert.equal(r.pending,12);assert.equal(f.duplicates,1);
 for(let i=1;i<12;i++)f.land(r,i,true);
 assert.equal(f.album,4095);assert.equal(f.sets,15);assert.equal(f.finals,1);
 f.land(r,11,true);assert.equal(f.finals,1);assert.equal(f.duplicates,2);
});
test('on-board events follow clean words, centre landings, pinball and wheel, no timer carry across pause/reset',()=>{
 const r=start(),f=r.festival;
 for(let i=0;i<6;i++)r.finish('common',true,'a');
 assert.equal(f.stage,1);assert.equal(f.left,18000);r.tick(0);assert.equal(f.left,18000);
 f.signal(r,3);assert.equal(f.progress,0);
 for(let i=0;i<8;i++)f.signal(r,1);
 assert.equal(f.stage,2);f.signal(r,2);f.signal(r,2);assert.equal(f.stage,3);
 f.signal(r,3);assert.equal(f.rounds,1);assert.equal(f.stage,0);assert.equal(r.towers,1);
 for(let i=0;i<6;i++)r.finish('common',true,'a');r.tick(18000);assert.equal(f.stage,0);assert.equal(f.rounds,1);
 f.land(r,1,true);r.reset();assert.equal(f.album,2);assert.equal(f.progress,0);assert.equal(f.left,0);
});
test('simultaneous events retain the latest six receipts without pooling payouts',()=>{
 const r=start(),f=r.festival;
 for(let i=0;i<7;i++)f.land(r,0,false);
 f.land(r,1,true);f.land(r,2,true);
 assert.equal(f.history.length,6);assert.match(f.history[0],/Kite/);assert.match(f.history[1],/Bell/);
 assert.equal(r.balls,2);assert.equal(r.spins,1);
 r.reset();assert.equal(f.history.length,0);
});
test('four voyage finales rotate without compounding the tower queue',()=>{
 const r=start(),f=r.festival;
 for(let j=0;j<4;j++){
   for(const source of [0,1,2,3]){const goal=f.target;for(let i=0;i<goal;i++)f.signal(r,source);}
   assert.equal(f.rounds,j+1);assert.equal(r.towers,1);assert.ok(f.tide>0);
   f.tick(20000);
 }
 assert.equal(r.marked,6);
});
test('stored album is validated and never pays again on restore',()=>{
 let data='-1';const store={getItem:()=>data,setItem:(k,v)=>{data=v;}};
 const {Festival}=load('lantern'),r=start(),f=new Festival(store);assert.equal(f.album,0);
 for(let i=0;i<12;i++)f.land(r,i,true);
 const restored=new Festival(store);assert.equal(restored.sets,15);restored.land(r,0,true);assert.equal(restored.finals,0);
});
if(require('node:vm').SourceTextModule)test('real PhysX gifts obey the centre, gutter and clean mint boundaries',async t=>{
 const {board:b,r,WIDTH,EDGE,advance}=await open(t);r.festival=start().festival;
 const c=b.add(WIDTH/2,0,EDGE+1),d=b.add(2,0,EDGE+1);c.gift=1;d.gift=2;
 advance(30);assert.equal(r.balls,2);assert.equal(r.spins,0);assert.equal(r.festival.lost,1);
 advance(30);assert.equal(r.festival.opened,1);
 for(let i=0;i<4;i++){r.finish('common',true,'lake');advance(22);}
 assert.ok(b.disks.some(c=>c.gift===0));
});
if(require('node:vm').SourceTextModule)test('a fresh festival cabinet marks 12 existing discs, never extra actors',async t=>{
 const {board:b}=await open(t);assert.equal(b.disks.filter(c=>c.gift!=null).length,0);
 const ids=b.disks.map(c=>c.id);start().festival.decorate(b);
 assert.deepEqual(b.disks.map(c=>c.id),ids);
 assert.deepEqual(b.disks.filter(c=>c.gift!=null).map(c=>c.gift).sort((a,b)=>a-b),Array.from({length:12},(_,i)=>i));
});
if(require('node:vm').SourceTextModule)test('festival reserves the entire stack before the next physics step',async t=>{
 const {board:b,r}=await open(t);r.festival=start().festival;r.towers=1;
 b.phase=.46;b.loadTowers(r);
 assert.equal(r.towers,0);assert.equal(b.building,0);
 const stack=b.disks.filter(c=>c.tower===4);
 assert.equal(stack.length,40);assert.equal(new Set(stack.map(c=>c.y)).size,8);
});
test('a wish only changes the next minted seal, never the chute or the album',()=>{
 const r=start(),f=r.festival;
 assert.equal(f.wish(12),false);assert.equal(f.wish(8),true);
 assert.equal(f.next,8);assert.equal(f.mint('gold'),undefined);assert.equal(f.mint('common'),8);
 assert.equal(f.next,1);assert.equal(f.album,0);assert.equal(f.wish(9),false);
 f.land(r,8,false);assert.equal(f.album,0);
 for(const source of [0,1,2,3]){const goal=f.target;for(let i=0;i<goal;i++)f.signal(r,source);}
 assert.equal(f.wish(7),true);assert.equal(f.next,7);
});
