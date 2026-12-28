const {test}=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./helpers/koi-world');
function setup(){
 const r=new (load('koi-engine').KoiRun)();r.festival=new (load('lantern').Festival)();
 const {Slots}=load('koi-sides');return {r,s:new Slots(()=>0)};
}
test('manual spin consumes a single credit, locks reels left to right and pays the visible line once',()=>{
 const {s,r}=setup();r.festival.auto=false;r.spins=2;s.update(.05,r);assert.equal(r.spins,2);
 assert.ok(s.start(r));assert.equal(s.start(r),false);assert.equal(r.spins,1);
 const stops=new Set();for(let i=0;i<220;i++){s.update(1/60,r);stops.add(s.stopped);}
 assert.deepEqual([...stops],[0,1,2,3]);assert.equal(s.resolved,1);assert.equal(r.spins,1);
 assert.deepEqual(s.line,[0,0,0]);assert.equal(r.towers,1);assert.equal(r.treasure,70);
});
test('auto drains credits, triggers stage four on last reel only, and ignores frozen time',()=>{
 const {s,r}=setup();r.festival.stage=3;r.spins=3;r.festival.turbo=true;
 s.update(0,r);assert.equal(r.spins,3);s.update(.01,r);assert.equal(r.festival.rounds,0);
 for(let i=0;i<360;i++)s.update(1/60,r);
 assert.equal(r.spins,0);assert.equal(s.resolved,3);assert.equal(r.festival.rounds,1);assert.equal(s.busy,false);
});test('all stop combinations settle on the displayed symbols with exactly one award',()=>{
 const {Slots,STRIPS}=load('koi-sides');const {KoiRun}=load('koi-engine');
 for(let i=0;i<12;i++)for(let j=0;j<12;j++)for(let k=0;k<12;k++){
   const stops=[i,j,k];let count=0;
   const s=new Slots(()=>(stops[count++]+.5)/12);
   const r=new KoiRun();r.spins=1;assert.ok(s.start(r));
   for(let step=0;step<40;step++)s.update(.065,r);
   assert.equal(s.resolved,1);assert.equal(count,3);assert.deepEqual(s.position,stops);
   const line=stops.map((n,col)=>STRIPS[col][n]);assert.deepEqual(s.line,line);
   const different=new Set(line).size;
   const prize=different===3?[0,0,0,0,0]:different===2?[3,0,0,0,0]:
     [[50,1,0,0,0],[0,0,2,0,0],[0,0,0,6,0],[20,0,0,0,0],[0,1,0,0,0],[0,0,0,1,1]][line[0]];
   assert.deepEqual([r.treasure-20,r.towers,r.balls,r.pending,r.marked],prize);
 }
});
