const {test}=require('node:test');
const assert=require('node:assert/strict');
const {open,load}=require('./helpers/koi-world');
function memory(){const data=new Map();return {getItem:k=>data.has(k)?data.get(k):null,setItem:(k,v)=>data.set(k,String(v))};}
test('festival settings persist audio, dark mode, initials and local high scores',()=>{
  const store=memory(),{Festival}=load('lantern'),f=new Festival(store);
  f.setSfx(.35);f.setDark(true);
  assert.equal(f.setInitials('q-7z'),'Q7Z');
  f.submitScore(84);f.submitScore(120);
  const g=new Festival(store);
  assert.equal(g.sfx,.35);assert.equal(g.dark,true);
  assert.equal(g.initials,'Q7Z');
  assert.deepEqual(g.scores,[{name:'Q7Z',value:120}]);
});
test('claw spends ten bank, pays common and rare loot, and three keycards open the vault',async t=>{
  const {r}=await open(t),{Festival}=load('lantern'),f=new Festival();r.festival=f;
  f.random=()=>.8;r.treasure=40;
  assert.equal(f.claw(r),'drops');assert.equal(r.treasure,30);assert.equal(r.pending,4);
  f.random=()=>.3;
  assert.equal(f.claw(r),'rare');assert.equal(r.treasure,20);assert.equal(r.pending,14);
  assert.equal(r.marked,1);assert.equal(r.balls,1);
  f.random=()=>0;r.treasure=50;
  assert.equal(f.claw(r),'keycard');assert.equal(f.cards,1);
  assert.equal(f.claw(r),'keycard');assert.equal(f.cards,3);
  const before=[r.treasure,r.towers,r.spins];
  assert.equal(f.claw(r),'safe');assert.equal(f.cards,0);assert.equal(f.safeWins,1);
  assert.equal(r.treasure,before[0]-10+100);assert.equal(r.towers,before[1]+1);assert.equal(r.spins,before[2]+3);
  r.treasure=5;assert.equal(f.claw(r),'');assert.equal(r.treasure,5);
});
test('hold freezes the common pusher, release resumes it, and tilt has a cooldown',async t=>{
  const {board,advance}=await open(t);
  board.hold(true);const frozen=board.face;advance(30);
  assert.equal(board.face,frozen);
  board.hold(false);advance(30);assert.notEqual(board.face,frozen);
  assert.equal(board.tilt(),true);assert.equal(board.tilt(),false);
  advance(160);assert.equal(board.tilt(),true);
});
