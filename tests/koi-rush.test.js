const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(name) {
  const source = fs.readFileSync(path.join(__dirname, '../public', name + '.ts'), 'utf8');
  const exports = {};
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  new Function('exports', js)(exports);
  return exports;
}

test('Koi Rush never opens or submits a ranked run, including a stale authenticated session', async () => {
  const file = ts.createSourceFile('game.ts', fs.readFileSync(path.join(__dirname, '../public/game.ts'), 'utf8'), ts.ScriptTarget.Latest, true);
  const game = file.statements.find(n => ts.isClassDeclaration(n) && n.name.text === 'Game');
  const code = game.members.filter(m => ['startGameSession', 'gameOver'].includes(m.name?.getText(file))).map(m => m.getText(file)).join('\n');
  const req = [];
  const build = new Function('fetch', ts.transpileModule(`class Harness { ${code} }`, { compilerOptions:{ target:ts.ScriptTarget.ES2020 } }).outputText + ';return new Harness()');
  const g = build(async url => {req.push(url);return {ok:true,json:async()=>({sessionId:'ranked',finishToken:'token'})};});
  Object.assign(g, {theme:'koi-rush', mode:'rage', hasStoredAuthSession:()=>true, authHeaders:()=>({}), currentScoreMode:()=> 'rage', telemetry:{}, pauseGame(){this.pause=true;}});
  await g.startGameSession();
  assert.deepEqual(req, []);
  g.activeGameSession = {sessionId:'old'};
  await g.gameOver();
  assert.equal(g.activeGameSession,null);
  assert.equal(g.pause,true);
  assert.deepEqual(req, []);
  g.theme='default';
  await g.startGameSession();
  assert.deepEqual(req, ['/game/start']);
});
test('only clean words feed the machine; fifth lights eight active seconds and a real volley', () => {
  const { KoiRun } = load('koi-engine');
  const run = new KoiRun();
  for(const tier of ['common','silver','gold','common']) run.finish(tier,true);
  assert.equal(run.pending,8);
  assert.equal(run.streak,4);
  run.finish('gold',false);
  assert.equal(run.pending,8);
  assert.equal(run.streak,0);
  playPace(run,40,5);
  for(let i=0;i<5;i++) run.finish('common',true);
  assert.equal(run.pending,14);
  assert.equal(run.mints.length,9);
  assert.equal(run.treasure,2);
  assert.equal(run.rush,8000);
  run.tick(0);run.tick(NaN);
  assert.equal(run.rush,8000);
  playPace(run,40,26,false);
  run.tick(199);
  run.finish('gold',true);
  assert.equal(run.pending,22);
  run.tick(1);
  run.finish('silver',true);
  assert.equal(run.pending,24);
  run.reset();
  assert.equal(run.pending,24);
  assert.equal(run.streak,0);
});

test('key pressure, miss, and physical returns are separate from typed-word score', () => {
  const { KoiRun } = load('koi-engine');
  const r = new KoiRun();
  r.key(true,1,4);
  assert.equal(r.charge,.25);
  assert.ok(r.drive>0);
  r.finish('gold',true);
  assert.equal(r.charge,0);
  r.key(false,0,4);
  assert.equal(r.streak,0);
  r.key(true,2,4);
  assert.equal(r.charge,0);
  r.finish('common',false);
  assert.equal(r.pending,4);
  assert.equal(r.treasure,15);
  r.collect(3); r.collect(5);
  assert.equal(r.treasure,23);
  for(let i=0;i<300;i++)r.finish('gold',true);
  assert.ok(r.pending>1000);
  const pending = r.pending;
  r.reset();
  assert.equal(r.pending,pending);
  assert.equal(r.treasure,0);
  assert.equal(r.words,0);
  assert.equal(r.started,false);
});

test('bands are indexed once, keep dictionary rank, and allow more time for harder words', () => {
  const { KoiWords, crossingMs } = load('koi-engine');
  const rows = [];
  rows[199]=' le '; rows[200]='été en ville'; rows[999]=''; rows[1000]='hiver'; rows[10000]='outside';
  const words = new KoiWords(rows);
  rows.fill('changed');
  assert.deepEqual(words.pick(()=>.5), {text:'le',rank:200,tier:'common'});
  assert.deepEqual(words.pick(()=>.7), {text:'été en ville',rank:201,tier:'silver'});
  assert.deepEqual(words.pick(()=>.96), {text:'hiver',rank:1001,tier:'gold'});
  assert.ok(crossingMs('été ',60,'gold') > crossingMs('été ',60,'silver'));
  assert.ok(crossingMs('été ',60,'silver') > crossingMs('été ',60,'common'));
  assert.ok(crossingMs('été en ville ',60,'silver') > crossingMs('été ',60,'silver'));
  assert.ok(crossingMs('été ',30,'common') > crossingMs('été ',60,'common'));
});

test('selecting a larger dictionary actually reaches the additional words', () => {
  const { KoiWords } = load('koi-engine');
  const rows=[];rows[0]='house';rows[9999]='mer';rows[15000]='orchestre';
  assert.equal(new KoiWords(rows,200).pick(()=>.99).rank,1);
  assert.equal(new KoiWords(rows).pick(()=>.99).rank,10000);
  assert.equal(new KoiWords(rows,25000).pick(()=>.99).rank,15001);
});


test('idle misses do not start progressive speed or retain a partial word', () => {
  const { KoiRun } = load('koi-engine');
  const r = new KoiRun();
  r.miss();
  assert.equal(r.started,false);
  r.finish('silver',true);
  r.key(true,2,5);
  r.miss();
  assert.equal(r.started,true);
  assert.deepEqual([r.dirty,r.charge,r.streak,r.pending],[false,0,0,2]);
});


test('there are always several readable rows during a fast sequence, even on a short screen', () => {
  const { streamStep, wordPose, crossingMs } = load('koi-engine');
  assert.equal(crossingMs('abcd ',20,'common'),3000);
  assert.equal(crossingMs('abcd ',80,'common'),750);
  assert.equal(crossingMs('abcd ',100,'common'),600);
  assert.equal(crossingMs('abcd ',130,'common'),60000/130);
  for(const [w,h] of [[1440,900],[390,844],[390,500]]) {
    let y=330;
    for (let frame=0;frame<500;frame++) {
      if(frame%16===0)y-=80;
      y+=streamStep(y,80/1500,1000/60,false);
      assert.ok(y>=260);
      let previous=1;
      for(let index=0;index<=3;index++) {
        const width=index%2?480:108;
        const pose=wordPose(w/h,(y-80*index)/600,width,index%2?-1:1,!index);
        assert.ok(pose.y<previous && pose.y>.02 && pose.fade>.9);
        assert.ok(pose.x*w-width*pose.scale*h*.5>0 && pose.x*w+width*pose.scale*h*.5<w);
        previous=pose.y;
      }
    }
  }
});

test('marquee distinguishes five lit gems from zero after a mistake during Rush', () => {
  const { KoiRun } = load('koi-engine');
  const r = new KoiRun();
  assert.equal(r.litGems,0);
  playPace(r,40,5);
  for(let i=0;i<5;i++) r.finish('common',true);
  assert.equal(r.litGems,5);
  r.key(false,0,4);
  assert.equal(r.litGems,0);
  assert.equal(r.rush,0);
});

test('a typo debits the bank, ends Rush and requires a fresh clean word; idle cannot drain it', () => {
  const { KoiRun } = load('koi-engine');
  const r = new KoiRun();
  assert.equal(r.treasure,20);
  r.miss();assert.equal(r.treasure,20);
  r.rush=5000;r.pending=18;r.streak=12;
  r.key(true,1,6);r.key(false,1,6);
  assert.deepEqual([r.treasure,r.lastCost,r.pending,r.dirty,r.streak,r.rush],[17,3,18,true,0,0]);
  r.finish('silver',false);
  assert.equal(r.warning,0,'a quick retype is not a missed word');
  assert.equal(r.pending,18);
  r.key(true,1,4);r.miss();r.miss();
  assert.equal(r.treasure,12);
  for(let i=0;i<6;i++)r.key(false,0,3);
  assert.equal(r.treasure,0);
  r.collect(5);r.reset();assert.equal(r.treasure,5);
});

function playPace(r, wpm, intervals, first=true) {
  if(first)r.key(true,1,5);
  for(let i=0;i<intervals;i++) {
    r.tick(12000/wpm);
    r.key(true,2,5);
  }
}

test('clean 15-second trials require sustained pace; 100 and 130 earn distinct, guaranteed physical prizes', () => {
  const { KoiRun, TRIAL } = load('koi-engine');
  assert.equal(TRIAL,15000);
  for(const [wpm,coins,spins,balls,towers] of [[30,0,0,0,0],[40,4,1,1,0],[70,8,1,2,0],[100,12,1,3,0],[130,18,2,4,0],[160,26,2,5,1],[200,36,3,6,1]]) {
    const r=new KoiRun();
    playPace(r,wpm,Math.ceil(wpm*TRIAL/12000)-1);
    assert.equal(r.pending,0);assert.equal(r.spins,0);
    assert.equal(r.pace.wpm,wpm);
    assert.ok(r.pace.elapsed>=14400 && r.pace.elapsed<15000);
    r.tick(0);r.tick(NaN);
    playPace(r,wpm,1,false);
    assert.deepEqual([r.pending,r.spins,r.treasure],[coins,spins,20],String(wpm));
    assert.equal(r.pace.elapsed,0);
    assert.ok(r.pace.fall>0 && r.pace.fall<=wpm+5);
    if(spins) {
      assert.equal(r.lastSprint,wpm);
      assert.equal(r.marked,wpm>=100?1:0);
      assert.equal(r.balls,balls);assert.equal(r.towers,towers);
      r.reset();assert.deepEqual([r.pending,r.spins,r.balls,r.towers],[coins,spins,balls,towers]);
    }
  }
});

test('the 15s receipt retains all prize amounts even after mechanisms consume them',()=>{
  const { KoiRun }=load('koi-engine');
  const r=new KoiRun();
  playPace(r,200,249);
  assert.ok(!r.receipt);
  playPace(r,200,1,false);
  assert.equal(r.receipt?.tier,200);
  assert.deepEqual(r.receipt.prizes,[36,3,6,1]);
  assert.equal(r.receipt.text,'15s clear at 200 WPM: +36 drops, +3 spins, +6 balls, +1 tower.');
  const earned=r.receipt;
  r.spins--;r.balls--;r.towers--;
  r.tick(0);assert.equal(r.receipt,earned);
  r.key(false,0,4);r.tick(4000);
  assert.equal(r.receipt,earned,'a new error can clear the gauge, not erase the previous result');
  r.tick(1400);assert.ok(!r.receipt);
  assert.equal(r.sprintFeed,36);
  r.reset();assert.equal(r.sprintFeed,36);
});

test('a clean 15s below the first tier shows the target without creating credits',()=>{
  const {KoiRun}=load('koi-engine');const r=new KoiRun();
  playPace(r,32,40);
  assert.equal(r.receipt?.tier,0);assert.match(r.receipt.text,/40 WPM/);
  assert.equal(r.pending+r.spins+r.towers+r.balls+r.sprintId,0);
  r.reset();assert.ok(!r.receipt);
});

test('a typo immediately after a sprint clears the full gauge but retains earned credits',()=>{
  const { KoiRun } = load('koi-engine');
  const r = new KoiRun();
  playPace(r,100,125);
  assert.ok(r.sprintTime>0);
  r.key(false,0,5);r.finish('common',false);
  assert.equal(r.sprintTime,0);
  assert.deepEqual([r.pending,r.marked,r.spins,r.balls],[12,1,1,3]);
});

test('pasting, errors, long gaps, and idling at the finish cannot produce sprint rewards', () => {
  const {KoiRun}=load('koi-engine');
  const r=new KoiRun();
  for(let i=0;i<400;i++)r.key(true,1,5);
  assert.equal(r.pace.wpm,0);
  r.tick(2000);playPace(r,100,124);
  const speed=r.pace.fall;
  r.key(false,0,4);assert.equal(r.pace.elapsed,0);
  r.finish('common',false);playPace(r,100,124);
  r.tick(3000);assert.equal(r.pace.elapsed,0);assert.equal(r.pending,0);
  playPace(r,40,32);assert.ok(r.pace.fall<speed*.65);
  r.key(true,1,4);assert.equal(r.spins,0);
});

test('chains power all three mechanisms; only fast typing unlocks Rush and extra drops', () => {
  const { KoiRun } = load('koi-engine');
  const amounts=[];
  for(const speed of [30,40,70,100,130,160,200]) {
    const r=new KoiRun();
    for(let i=0;i<15;i++) {
      playPace(r,speed,i===0?5:1,i===0);r.finish('common',true);
      if(i===2)assert.equal(r.balls,1);
      if(i===4)assert.equal(r.rush,speed<40?0:8000);
    }
    assert.deepEqual([r.balls,r.spins,r.towers],[5,1,1]);
    amounts.push(r.pending);
  }
  for(let i=1;i<amounts.length;i++)assert.ok(amounts[i]>amounts[i-1]);
});

test('a prize wheel with eight broad symbols resolves the visible pocket by ball contact, exactly once',()=>{
  const {KoiRun}=load('koi-engine'),{Wheel,POCKETS,FRET}=load('koi-sides');
  assert.equal(POCKETS?.length,8);
  assert.ok(.754-FRET>=.29,'room for large icons between the bowl and the ball cups');
  assert.equal(POCKETS.filter(p=>p==='house').length,5);
  let seed=950,house=0,hits=0;
  const random=()=>((seed=Math.imul(seed,1664525)+12345>>>0)/4294967296);
  const outcomes=new Set();
  for(let i=0;i<512;i++) {
    const w=new Wheel(random),r=new KoiRun();r.spins=1;
    w.update(.02,r);
    assert.ok(w.omega>0 && w.speed<0 && w.radius>.8);
    const frozen=JSON.stringify(w);w.update(0,r);assert.equal(JSON.stringify(w),frozen);
    assert.equal(w.pocket,-1);assert.equal(r.spins,0);
    let last=w.ball,travel=0;
    for(let n=0;n<480 && !w.result;n++) {
      assert.equal(r.pending+r.balls+r.towers,0);
      w.update(1/60,r);travel+=Math.abs(w.ball-last);last=w.ball;
    }
    assert.ok(travel>4*Math.PI && w.radius<.63 && w.omega===0 && Math.abs(w.speed)<.02);
    const index=Math.round((w.ball-w.angle)*POCKETS.length/(2*Math.PI));
    const pocket=(index%POCKETS.length+POCKETS.length)%POCKETS.length,award=POCKETS[pocket];
    assert.equal(w.pocket,pocket);outcomes.add(pocket);hits+=w.bounces;
    assert.equal(r.treasure,20);assert.equal(w.resolved,1);
    assert.equal(w.result,({house:'HOUSE',koi:'KOI ×25',ball:'+1 BALL',tower:'+1 TOWER'})[award]);
    if(award==='house')house++;
    assert.equal(r.marked,Number(award==='koi'));
    assert.equal(r.towers,Number(award==='tower'));
    assert.equal(r.balls,Number(award==='ball'));
    assert.equal(r.pending,Number(award==='koi'));
    const receipt=JSON.stringify(r);
    for(let j=0;j<90;j++)w.update(1/60,r);
    assert.equal(JSON.stringify(r),receipt);assert.equal(w.busy,false);
  }
  assert.equal(outcomes.size,POCKETS.length);assert.ok(hits>512 && house>256 && house<415);
});

test('perturbing the ball during a spin changes its result without changing any draws',()=>{
  const {KoiRun}=load('koi-engine'),{Wheel}=load('koi-sides');
  function shoot(kick) {
    const w=new Wheel(()=>.43),r=new KoiRun();r.spins=1;
    for(let i=0;i<480;i++){if(i===45)w.speed-=kick;w.update(1/60,r);}
    assert.equal(w.resolved,1);return w.pocket;
  }
  assert.notEqual(shoot(0),shoot(1.7));
});

test('pinballs rebound from actual bumpers and typing-driven bats, then drain into scoring lanes', () => {
  const {PinBoard}=load('koi-sides');const {KoiRun}=load('koi-engine');
  const p=new PinBoard(); const r=new KoiRun();r.balls=30;
  p.update(.03,r);assert.equal(r.balls,29);
  const before=JSON.stringify(p);p.update(0,r);assert.equal(JSON.stringify(p),before);
  let old=0;
  for(let i=0;i<60*240 && p.scored<30;i++) {
    if(i%11===0)r.key(true,1,3);
    p.update(1/60,r);
    assert.ok(p.balls.length<=3);
    for(const b of p.balls)assert.ok(Number.isFinite(b.x+b.y) && b.age<14);
    if(p.scored!==old){old=p.scored;assert.ok(p.receipt);}
  }
  assert.equal(p.scored,30);assert.equal(r.balls,0);
  assert.ok(p.bumps>=20);assert.ok(p.returns>0);
  assert.equal(r.towers,Math.floor(p.returns/6));
  assert.ok(r.spins>0 && r.spins<30);
  assert.equal(r.pending,(30-r.spins)*3);
  assert.equal(r.treasure,20);
});

test('adaptive pace can follow a beginner and breaks the chain even between two frames',()=>{
  const { KoiRun } = load('koi-engine');
  const run=new KoiRun();
  playPace(run,10,12);
  assert.equal(run.pace.wpm,10);assert.ok(run.pace.fall<15);
  run.finish('common',true);
  run.tick(1795);
  assert.equal(run.streak,1);
  run.key(true,1,6,6);
  assert.equal(run.streak,0);assert.equal(run.pace.elapsed,0);
});

test('the last 1.2 s of the chain are visible; a new correct key restores the grace window',()=>{
  const {KoiRun}=load('koi-engine');
  const r=new KoiRun();
  assert.equal(r.pace.fuse,0);
  playPace(r,100,10);
  r.tick(600);assert.equal(r.pace.fuse,1);
  r.tick(600);assert.equal(r.pace.fuse,.5);
  r.key(true,1,4);assert.equal(r.pace.fuse,1);
  r.tick(1800);assert.equal(r.pace.fuse,0);
});

test('do not round a 99.8 WPM run up to an unearned 100 WPM prize',()=>{
  const {KoiRun}=load('koi-engine');
  const r=new KoiRun();
  playPace(r,99.8,250);
  assert.equal(r.lastSprint,70);
});

test('paintWord honours right-to-left languages and erases typed prefix', () => {
  const { paintWord } = load('koi-engine');
  const calls = [];
  const ctx = {
    direction: 'ltr', textAlign: 'left',
    measureText: text => ({ width: Array.from(text).length * 10 }),
    fillText: (text, x) => calls.push({ text, direction: ctx.direction, align: ctx.textAlign, x }),
    strokeText() {}, clearRect() {}, scale() {},
  };
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  const oldDocument = global.document;
  const oldWindow = global.window;
  global.document = { createElement: () => canvas };
  global.window = { devicePixelRatio: 1 };
  try {
    const word = { originalText: 'שלום ', currentIndex: 1, pusherTier: 'common' };
    paintWord(word, '48px sans', ctx, 'rtl');
    const fills = calls.filter(call => call.text);
    assert.equal(fills[0].text, 'לום');
    assert.equal(fills[0].direction, 'rtl');
    assert.equal(fills[0].align, 'right');
    assert.equal(fills[0].x, word.width - 16);
    assert.equal(fills[1].text, '⎵');
    assert.equal(fills[1].direction, 'ltr');
  } finally {
    if (oldDocument === undefined) delete global.document; else global.document = oldDocument;
    if (oldWindow === undefined) delete global.window; else global.window = oldWindow;
  }
});

test('Koi Jackpot word stream falls to mid-screen over a dark veil band and the rows never collide', () => {
  const { wordPose, wordBand } = load('koi-engine');
  for (const [w, h] of [[1440, 900], [1920, 1080], [390, 844]]) {
    const aspect = w / h, band = wordBand(aspect, true);
    assert.ok(Math.abs(band.bottom - .5) < 1e-9, `expected the jackpot miss line at mid-screen, got ${band.bottom}`);
    const top = wordPose(aspect, 0, 200, 0, true, true), missed = wordPose(aspect, 1, 200, 0, true, true);
    assert.ok(Math.abs(top.y - band.top) < 1e-9 && Math.abs(missed.y - .5) < 1e-9, `${w}x${h}: ${JSON.stringify({ top, missed })}`);
    assert.ok(missed.scale > wordPose(aspect, 1, 200, 0, true, false).scale, 'jackpot words must be larger than the classic band');
    let previous = 1;
    for (let index = 0; index <= 3; index++) {
      const width = index % 2 ? 480 : 120;
      const pose = wordPose(aspect, (600 - 80 * index) / 600, width, index % 2 ? -1 : 1, index === 0, true);
      assert.ok(pose.y < previous && pose.y >= band.top - 1e-9 && pose.y <= band.bottom);
      assert.ok(pose.x * w - width * pose.scale * h * .5 >= -1e-6 && pose.x * w + width * pose.scale * h * .5 <= w + 1e-6, `${w}x${h} row ${index} out of screen`);
      previous = pose.y;
    }
  }
});
