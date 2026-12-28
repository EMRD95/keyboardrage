const {test}=require('node:test');
const assert=require('node:assert/strict');
const {open,load}=require('./helpers/koi-world');
if (!require('node:vm').SourceTextModule) {
  test('Koi uses real PhysX WASM for the entire pool',()=>{
    const env={...process.env};delete env.NODE_TEST_CONTEXT;
    const run=require('node:child_process').spawnSync(process.execPath,['--experimental-vm-modules','--test',__filename],{encoding:'utf8',timeout:150000,env});
    assert.equal(run.status,0,run.stdout+run.stderr);
    assert.match(run.stdout,/# pass [1-9]\d*\b/);
  });
} else {
  test('every coin in the opening pool and staggered ring towers is a separate supported rigid body',async t=>{
    const {board:b,world,advance,paid}=await open(t);
    const n=b.disks.length;
    assert.equal(n,484);
    // All opening courses are horizontal. They must fit without having to
    // rely on the solver to eject an overlapping neighbour on frame one.
    for(const a of b.disks)for(const d of b.disks) {
      if(a.id>=d.id || Math.abs(a.y-d.y)>=.16)continue;
      assert.ok(Math.hypot(a.x-d.x,a.z-d.z)>=1,`overlap: ${a.id}, ${d.id}`);
    }
    assert.equal(new Set(b.disks.map(c=>c.id)).size,n);
    for(const c of b.disks) {
      const a=world.bodies.get(c.id);
      assert.ok(a.dynamic && !a.kinematic && !a.actor.getRigidDynamicLockFlags().isSet(1));
      assert.ok(!('stack' in c));
    }
    const left=b.disks.filter(c=>c.tower===1);
    assert.ok(left.length>=42 && new Set(left.map(c=>c.y)).size>=7);
    assert.ok(new Set(left.map(c=>c.x)).size>=6);
    const top=Math.max(...left.map(c=>c.y));
    advance(300);
    assert.ok(Math.max(...left.map(c=>c.y))>top-.14,'tower remains upright at rest');
    assert.equal(b.disks.length,n);assert.equal(paid.length,0);
  });

  test('loaded strokes carry the centre tower over the edge, feed the well and lose side returns without paying twice',async t=>{
    const {board:b,r,paid,advance,CAPACITY,EDGE,WIDTH}=await open(t);
    const n=b.disks.length,first=b.disks[6],z=first.z;
    advance(60);
    r.pending=360;r.marked=1;r.towers=2;
    b.update(9,r);assert.equal(r.pending,360);
    const frozen=JSON.stringify(b.disks);
    for(const dt of [0,-1,NaN,Infinity])b.update(dt,r);
    assert.equal(JSON.stringify(b.disks),frozen);
    // A tower may lag its supporting bed, but a release must never shoot
    // it forward past that bed while the stack is still supported.
    const centre=b.disks.filter(c=>c.tower===3);
    const meanZ=cs=>cs.reduce((s,c)=>s+c.z,0)/cs.length;
    const initial=meanZ(centre);
    const support=b.disks.filter(c=>!c.tower && c.y<.32 && Math.hypot(c.x-WIDTH/2,c.z-initial)<1.55);
    assert.ok(support.length>=5);
    const startBed=meanZ(support);
    let early,split=false,carried=0;
    for(let i=0;i<60*30;i++) {
      advance(1);
      if(i===540)early=paid.length;
      if(centre.some(c=>c.z>EDGE && c.y<-.32))split=true;
      if(!split){
        const travelled=meanZ(centre)-initial;
        assert.ok(travelled-(meanZ(support)-startBed)<.25,'tower outran supporting stock');
        if(centre.every(c=>Math.hypot(c.qx,c.qz)<.1))carried=Math.max(carried,travelled);
      }
      assert.ok(b.disks.length<=CAPACITY);
      for(const c of b.disks)assert.ok(Number.isFinite(c.x+c.y+c.z+c.qw) && c.z>-.08,'finite, no rear spill');
      assert.equal(n+360+80,r.pending+r.towers*40+b.building+b.disks.length+paid.length+b.lost);
    }
    assert.ok(first.z>z+.05);
    assert.ok(carried>3.5,`centre tower only travelled ${carried} diameters upright`);
    assert.ok(early>0 && paid.length>early && b.lost>0 && split);
    assert.deepEqual([r.pending,r.marked,r.towers,b.built],[0,0,0,2]);
    assert.equal(r.treasure,20+paid.reduce((a,b)=>a+b,0));
    assert.ok(b.disks.every(c=>c.y>-.6 && c.z<=EDGE+.55 && c.x>=-.55 && c.x<=WIDTH+.55));
  });

  test('a clean Unicode word is the falling body at its exact screen origin, even across a pause; dirty words never mint',async t=>{
    const {board:b,r,advance,world,WIDTH}=await open(t);
    const {layout}=load('koi-art');
    const n=b.disks.length;
    for(const [w,h,x,y] of [[1440,900,.413,.31],[390,844,.56,.27]]) {
      const frame=layout(w,h);
      Object.assign(r.focus,{x,y});r.finish('common',false,'retry ');
      r.finish('common',true,'café ');
      r.focus.x=.5;r.focus.y=.25;
      b.update(0,r,frame);
      assert.equal(r.pending,1);
      b.update(1/120,r,frame);
      const c=b.disks.at(-1);
      assert.equal(c.word,'café');assert.ok(world.bodies.has(c.id));
      assert.equal(r.pending,0);
      assert.ok(Math.abs(frame.x(c.x,c.z)-w*x)<.1);
      assert.ok(Math.abs(frame.y(c.z)-c.y*frame.unit*.84*frame.magnify(c.z)-h*y)<.2);
      const start=c.y,q=c.qx;
      advance(8);
      assert.ok(c.y<start-.2 && Math.abs(c.qx-q)>.04);
      // Portrait has a taller physical drop in coin diameters. Allow for drag.
      advance(Math.ceil((Math.sqrt(2*start/150)+.24)*60));assert.ok(c.y<1.6);
    }
    assert.equal(b.disks.length+b.won+b.lost,n+2);
  });

  test('one word moves the sleeping stock through contact, not a windfall on the first stroke',async t=>{
    const {board:b,r,advance,WIDTH}=await open(t);
    // The loose pack is no longer indexed by row. Pick the first bottom
    // medal in the path of a coin minted on the centreline.
    const front=b.disks.filter(c=>c.y<.15 && Math.abs(c.x-WIDTH/2)<1).sort((a,b)=>a.z-b.z)[0];
    const start=front.z,n=b.disks.length;
    r.finish('common',true,'lake ');
    advance(300);
    assert.ok(front.z>start+.12,'the actual neighbouring medal moves');
    assert.ok(b.won+b.lost<n*.02,`first push spilled ${b.won+b.lost}`);
  });

  test('only the center chute pays, even when a house coin crosses the divider as it falls',async t=>{
    const {board:b,r,advance,world,paid,WIDTH,EDGE,PAY_WIDTH}=await open(t);
    const n=b.disks.length,mid=WIDTH/2,front=EDGE+.8;
    const good=b.add(mid,1,front,0,25);
    const drift=b.add(mid+PAY_WIDTH/2+.42,1,front,0,5);
    world.imports.px_velocity(drift.id,-3,0,0,0,0,0);
    b.add(mid-PAY_WIDTH/2-.42,1,front,0,5);
    for(const x of [-1,WIDTH+1])b.add(x,1,EDGE-1,0,5);
    advance(10); // after crossing the divider but before reaching the bottom
    assert.equal(good.exit,1);assert.equal(drift.exit,-1);
    assert.ok(drift.x<mid+PAY_WIDTH/2 && drift.y> -2.2);
    assert.deepEqual([b.won,b.lost,paid.length,r.treasure],[0,0,0,20]);
    advance(75);
    assert.deepEqual(paid,[25]);
    assert.deepEqual([b.won,b.lost,r.treasure,b.disks.length],[1,4,45,n]);
  });

  test('a sprint releases real airborne coins immediately without stealing a word or wheel credit',async t=>{
    const {board:b,r,advance,world}=await open(t);
    r.key(true,1,5);
    for(let i=0;i<125;i++){r.tick(120);r.key(true,2,5);}
    r.pending++;r.marked++; // a Koi won on the wheel, not part of this sprint
    r.finish('common',true,'gold ');
    const base=b.disks.length;
    advance(0);assert.equal(r.sprintFeed,12);
    advance(1);
    assert.equal(r.sprintFeed,11);assert.equal(r.marked,1);
    assert.ok(b.disks.some(c=>c.word==='gold'));
    const first=b.disks.find(c=>c.value===25);
    assert.ok(first.y>1.8 && first.z>2.5 && world.bodies.has(first.id));
    const start=first.y;
    advance(8);
    assert.ok(first.y<start-.2 && r.sprintFeed>0,'a volley, not an instant lump');
    advance(100);
    assert.equal(r.sprintFeed+r.sprintKoi+r.marked+r.pending,0);
    assert.equal(b.disks.length+b.won+b.lost,base+14);
    assert.equal(b.disks.filter(c=>c.value===25).length,2);
  });

  // Check real coin poses throughout play, not a tower counter at admission.
  function upright(disks,id,count) {
    const cs=disks.filter(c=>c.tower===id);
    if(cs.length!==count)return false;
    const mean=k=>cs.reduce((s,c)=>s+c[k],0)/count;
    const x=mean('x'),z=mean('z'),ys=cs.map(c=>c.y);
    return Math.max(...ys)-Math.min(...ys)>.75 &&
      cs.filter(c=>Math.hypot(c.x-x,c.z-z)<1.2 && Math.hypot(c.qx,c.qz)<.1).length>=.95*count;
  }
  test('three free stacks keep at least 95% of their coins together through repeated ordinary strokes',async t=>{
    const {board:b,r,advance}=await open(t);
    r.pending=120;
    for(let i=1;i<=12;i++){
      advance(60);
      for(const [id,n] of [[1,54],[2,54],[3,30]])assert.ok(upright(b.disks,id,n),`tower ${id} at ${i}s`);
    }
    assert.ok(b.lost+b.won>0);
  });
  test('an award lays new rings behind the stock without activating the existing towers',async t=>{
    const {board:b,r,advance,world}=await open(t);
    advance(30);
    const start=b.disks.filter(c=>c.tower).map(c=>[c,c.x,c.y,c.z]);
    const sizes=new Set(),seen=new Set();
    r.towers=1;
    for(let i=0;i<240 && !b.built;i++) {
      b.update(1/120,r);
      const ring=b.disks.filter(c=>c.tower===4);sizes.add(ring.length);
      for(const c of ring)if(!seen.has(c.id)) {
        seen.add(c.id);
        assert.ok(world.bodies.get(c.id).dynamic && c.z-.5>b.face && c.z<3);
        for(const d of b.disks)if(c!==d && Math.abs(c.y-d.y)<.158) {
          assert.ok(Math.hypot(d.x-c.x,d.z-c.z)>.995,`coin ${c.id} born inside ${d.id}`);
        }
      }
    }
    assert.deepEqual([...sizes],[0,5,10,15,20,25,30,35,40]);
    assert.ok(start.every(([c,x,y,z])=>Math.hypot(c.x-x,c.y-y,c.z-z)<.02));
    assert.equal(b.built,1);assert.equal(r.towers,0);
    assert.ok(upright(b.disks,4,40));
    const cs=b.disks.filter(c=>c.tower===4);
    const startZ=cs.reduce((s,c)=>s+c.z,0)/cs.length,face=b.face;
    for(let i=0;i<130;i++) {
      b.update(1/120,r);
      const shift=cs.reduce((s,c)=>s+c.z,0)/cs.length-startZ;
      assert.ok(shift<=b.face-face+.12,'the new tower cannot outrun the common blade');
      assert.ok(Math.max(...cs.map(c=>c.y))<1.27,'no elevator or kick');
    }
    const z=cs.reduce((s,c)=>s+c.z,0)/cs.length;
    assert.ok(z>3 && cs.filter(c=>Math.abs(c.z-z)<1.2 && Math.hypot(c.qx,c.qz)<.1).length>=36);
    assert.equal(world.joints.size,0);
    assert.equal(b.disks.length+b.won+b.lost,484+40);
  });
}