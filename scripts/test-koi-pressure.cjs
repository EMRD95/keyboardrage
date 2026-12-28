// Long-running release check: node --experimental-vm-modules scripts/test-koi-pressure.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {open,load}=require('../tests/helpers/koi-world');
test('three minutes of sustained expert play clear the full payout backlog after cooldown',async ctx=>{
  const {board:t,r,CAPACITY,FESTIVAL_CAPACITY}=await open(ctx);
  if(process.env.KR_FESTIVAL==='1'){
    r.festival=new (load('lantern').Festival)();r.festival.decorate(t);
  }
  const {Wheel,Slots,PinBoard}=load('koi-sides');
  const Spinner=r.festival?Slots:Wheel;
  const {layout}=load('koi-art'),frame=layout(1440,900);
  const p=new PinBoard();
  let seed=255;
  const w=new Spinner(()=>((seed=Math.imul(seed,1664525)+12345>>>0)/4294967296));
  const ring=t.ring.bind(t);
  let count=0,min=Infinity;
  t.ring=function(...args){
    const n=this.disks.length;
    ring(...args);count++;
    for(const c of this.disks.slice(n)) {
      assert.ok(c.z-.5>this.face);
      for(const d of this.disks)if(c.tower!==d.tower){
        const up=Math.min(1,Math.abs(1-2*(d.qx*d.qx+d.qz*d.qz)));
        if(Math.abs(c.y-d.y)>.08+.08*up+.5*Math.sqrt(1-up*up))continue;
        const dist=Math.hypot(d.x-c.x,d.z-c.z);min=Math.min(min,dist);
        assert.ok(dist>1.007,`new ring overlaps stock: ${dist} at award ${c.tower}, neighbour ${d.id}`);
      }
    }
  };
  const dt=1/60;
  let keyTime=0, keys=0,peak=0,backlog=0;
  const stats=()=>({peak,backlog,pool:t.disks.length,words:r.words,mints:r.mints.length,drops:r.pending,
    balls:r.balls,spins:r.spins,towers:r.towers,building:t.building,finished:[p.scored,w.resolved,t.built],won:t.won,lost:t.lost,bank:r.treasure});
  for(let i=0;i<60*245;i++) {
    r.tick(dt*1000);
    if(i<60*180) {
      keyTime-=dt;
      if(keyTime<=0){
        r.key(true,keys%5+1,5,Math.max(0,(keyTime+dt)*1000));keyTime+=12/160;
        if(++keys%5===0){
          r.focus.x=.5+.12*Math.sin(keys*1.76);
          r.finish(keys%40===0?'gold':keys%15===0?'silver':'common',true,'lake ');
        }
      }
    }
    w.update(dt,r);p.update(dt,r);t.update(dt,r,frame);
    peak=Math.max(peak,t.disks.length);backlog=Math.max(backlog,r.pending);
    if(i%1800===0)console.log(i*dt,stats());
    assert.ok(p.balls.length<=3 && t.disks.length<=(r.festival?FESTIVAL_CAPACITY:CAPACITY) && r.mints.length<3);
  }
  console.log(stats());
  if(r.festival){
    const {opened,lost,album,rounds}=r.festival;
    console.log({opened,lost,album,rounds});assert.ok(opened && lost && rounds);
  }
  assert.equal(r.words,480);assert.ok(r.sprintId>=5);
  assert.deepEqual([r.pending,r.marked,r.balls,r.spins,r.towers,p.balls.length,w.busy],[0,0,0,0,0,0,false]);
  assert.equal(t.building,0);
  assert.equal(count,t.built*8);
  console.log({count,min});
  assert.ok(w.resolved>=70 && p.scored>=180 && t.built>=40);
  assert.ok(t.lost>t.won && t.won>0);
});