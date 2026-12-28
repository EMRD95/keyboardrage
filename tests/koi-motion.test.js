const {test}=require('node:test');
const assert=require('node:assert/strict');
const {open}=require('./helpers/koi-world');
if (!require('node:vm').SourceTextModule) {
  test('Koi medal motion uses the real PhysX SDK',()=>{
    const env={...process.env};delete env.NODE_TEST_CONTEXT;
    const run=require('node:child_process').spawnSync(process.execPath,['--experimental-vm-modules','--test',__filename],{encoding:'utf8',timeout:150000,env});
    assert.equal(run.status,0,run.stdout+run.stderr);
    assert.match(run.stdout,/# pass [1-9]\d*\b/);
  });
} else {
  test('a free medal has solid cylinder inertia, finite descent and grip on another medal',async t=>{
    const {board:b,r,world:w,THICK:h}=await open(t),p=w.imports;
    p.px_box(50,-.25,50,12,.25,6,0,0);
    const drop=b.add(42,3,50),lo=b.add(46,h/2+.001,50),hi=b.add(46,1.5*h+.002,50);
    const col=Array.from({length:12},(_,i)=>b.add(52,(h+.001)*(i+.5),50));
    const inertia=w.bodies.get(drop.id).actor.getMassSpaceInertiaTensor();
    assert.ok(Math.abs(inertia.y-.035*.5*.5/2)<1e-7,'axial inertia');
    assert.ok(Math.abs(inertia.x-.035*(.25/4+h*h/12))<1e-7,'diametral inertia');
    let hit=0;
    for(let i=0;i<240;i++){
      if(i===90)p.px_velocity(lo.id,2,0,0,0,0,0);
      b.update(1/120,r);
      if(!hit && drop.y<.09)hit=(i+1)/120;
    }
    assert.ok(hit>.16 && hit<.26 && Math.abs(drop.y-h/2)<.01);
    assert.ok(Math.abs(hi.x-lo.x)<.06);
    assert.ok(col[11].y>11*h);
  });
  test('the tower travels with its neighbours under ordinary feed, without a tower award',async t=>{
    const {board:b,r,world:w,THICK}=await open(t);
    const tower=b.disks.filter(c=>c.tower===1);
    const mean=(cs,k)=>cs.reduce((s,c)=>s+c[k],0)/cs.length;
    const x=mean(tower,'x'),z=mean(tower,'z');
    const around=b.disks.filter(c=>!c.tower && c.y<THICK && Math.hypot(c.x-x,c.z-z)<2.7);
    const z0=mean(around,'z');
    r.pending=120;
    let best=0;
    for(let i=0;i<1200;i++){
      b.update(1/120,r);
      const dz=mean(tower,'z')-z;
      if(dz<.5)continue;
      const cx=mean(tower,'x'),cz=z+dz;
      const upright=tower.filter(c=>Math.hypot(c.x-cx,c.z-cz)<1.17 && Math.hypot(c.qx,c.qz)<.10);
      if(upright.length>=tower.length*.9 && Math.max(...upright.map(c=>c.y))>1.2 &&
        Math.abs(mean(around,'z')-z0-dz)<.55)best=Math.max(best,dz);
    }
    assert.ok(best>=1,`upright travel with stock: ${best} diameters`);
    assert.equal(w.joints.size,0);
    assert.equal([...w.bodies.values()].filter(c=>c.kinematic).length,1,'only the common blade');
  });
  test('loaded stock breaks over the edge individually, not a simultaneous rank',async t=>{
    const {board:b,r,EDGE}=await open(t);
    const seen=new Set(),falls=[];
    for(let i=0;i<1440;i++){
      if(i===120){r.pending=256;r.towers=2;}
      b.update(1/120,r);
      for(const c of b.disks)if(c.z>=EDGE && c.y<-.32 && !seen.has(c.id)){
        seen.add(c.id);falls.push(i);
      }
    }
    let peak=0;
    for(const frame of falls)peak=Math.max(peak,falls.filter(f=>f>=frame&&f<frame+6).length);
    assert.ok(peak<=8,`${peak} front falls in 50 ms`);
    assert.ok(falls.length>=75 && b.won && b.lost,`only ${falls.length} front falls`);
    assert.equal(b.built,2);
    assert.equal(b.disks.length+b.won+b.lost+r.pending,820);
  });
  test('a typed coin actually flips in flight, then lands by contact',async t=>{
    const {board:b,r,HEIGHT,THICK}=await open(t);
    r.finish('common',true,'lake ');
    let inverted=false;
    for(let i=0;i<60;i++){
      b.update(1/120,r);
      const c=b.disks.at(-1);
      if(c.y>1.3 && 1-2*(c.qx*c.qx+c.qz*c.qz)<-.7)inverted=true;
    }
    const coin=b.disks.at(-1);
    assert.ok(inverted && Math.abs(coin.y-HEIGHT-THICK/2)<.01,'lands flat on the common blade');
    for(let i=0;i<110;i++)b.update(1/120,r);
    assert.ok(Math.abs(coin.y-THICK/2)<.01,'settles on the bed after retraction');
  });
  test('occupied lanes leave the award pending without injecting a single ring',async t=>{
    const {board:b,r,WIDTH}=await open(t);
    while(b.phase<.456)b.update(1/120,r);
    const blockers=[-8.74,8.74,-5.4,5.4].map(dx=>b.add(WIDTH/2+dx,.65,1.45));
    r.towers=1;
    for(let i=0;i<6;i++)b.update(1/120,r);
    assert.equal(r.towers,1);assert.equal(b.building,0);assert.equal(b.built,0);
    assert.equal(b.disks.length,484+blockers.length);
  });
  test('the native hull is shared across spawns, but actors and inertia are independent',async t=>{
    const {board:b,world:w}=await open(t), sdk=w.p;
    const proxy=Object.create(sdk);let cooks=0;
    Object.defineProperty(proxy,'CreateConvexMesh',{value:(...args)=>{cooks++;return sdk.CreateConvexMesh(...args);}});
    w.p=proxy;
    try {
      const a=b.add(50,1,50),d=b.add(51,1,50);
      assert.notEqual(w.bodies.get(a.id).actor.ptr,w.bodies.get(d.id).actor.ptr);
      assert.equal(cooks,0,'reuse the opening stock hull');
      w.imports.px_coin(55,1,50,.25,.12,.02);assert.equal(cooks,1);
    } finally {w.p=sdk;}
  });
  test('an overhanging coin stays supported until its centre passes the shelf',async t=>{
    const {board:b,r,world:w}=await open(t);
    // Same height, mass and zero initial velocities, only support varies.
    w.imports.px_box(50,-.25,50,24,.25,6,0,0);
    const [held,near,far]=[-.02,.04,.19].map((s,i)=>b.add(30+6*i,.081,56+s));
    for(let i=0;i<17;i++)b.update(1/120,r);
    assert.ok(far.y<-.4 && near.y>-.2 && Math.hypot(near.qx,near.qz)>.1);
    for(let i=17;i<120;i++)b.update(1/120,r);
    assert.ok(near.y<-2 && Math.abs(held.y-.08)<.003);
  });
}