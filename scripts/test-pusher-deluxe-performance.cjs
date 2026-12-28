const{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const os=require('node:os');
(async()=>{
 const base=process.env.KR_TEST_URL||'http://127.0.0.1:3000';assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
 const output=path.join(process.env.TMPDIR||os.tmpdir(),'keyboardrage-deluxe-perf',process.env.KR_PERF_NAME||'');fs.mkdirSync(output,{recursive:true});
 const headed=process.env.KR_PERF_HEADED==='1';
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',headless:!headed,args:['--no-sandbox','--ignore-gpu-blocklist',...(headed?[]:['--enable-unsafe-swiftshader'])]});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/game.js',async route=>{const response=await route.fetch();let body=await response.text();body=body.replace('const safeResume = () => {','window.__game=game;const safeResume = () => {');await route.fulfill({response,body});});
  await page.route('**/pusher-deluxe-runtime.js',async route=>{const response=await route.fetch();let body=await response.text();body=body.replace(/constructor\([^)]*\)\s*\{/,'$&window.__deluxeRuntime=this;window.__nativeCosts=[];const update=this.update.bind(this);this.update=dt=>{const start=performance.now();update(dt);if(window.__measureNative)window.__nativeCosts.push(performance.now()-start);};');await route.fulfill({response,body});});
  await page.addInitScript(()=>{localStorage.clear();localStorage.setItem('WPM','40');localStorage.setItem('kr_pusher_deluxe_language','english');});
  await page.goto(base+'/?pusher=2',{waitUntil:'networkidle'});await page.bringToFront();await page.waitForFunction(()=>window.__game?.words.length&&window.__deluxeRuntime?.snapshot().poolCapacity===500,null,{timeout:60000});
  const fixture=await page.evaluate(()=>{
   const g=window.__game,r=window.__deluxeRuntime;g.pauseGame();r.native.machine_init(12345);r.refresh();
   let index=0;const ids=new Set();
   const place=id=>{const col=index%17,row=Math.floor(index/17)%5,layer=Math.floor(index/(17*5));r.world.imports.px_place(id,-2.56+col*.32,.030+layer*.058,1.52+row*.32,0,0,0,1);ids.add(id);index++;};
   for(const b of r.bodies())if(b.kind===0)place(b.id);
   let added=0;while(r.bodies().length<500){if(!r.dropCoin(true))throw Error('Controlled capacity fixture blocked before500');const body=r.bodies().find(b=>b.kind===0&&!ids.has(b.id));if(!body)throw Error('Accepted drop did not create actual token');place(body.id);added++;}
   r.native.machine_skill_stop(1);for(let i=0;i<60;i++)r.update(1/60);r.native.machine_skill_stop(0);r.refresh();
   g.words.forEach((w,i)=>{w.y=-5000-i*80;g.syncWordSprite(w);});g.resumeGame();
   return{type:'controlled 500-body non-overlapping stacked lower-board fixture,9 bay prizes retained; not natural occurrence/payout frequency',added,population:r.snapshot().coins,finite:r.bodies().every(b=>[...b.position,...b.rotation].every(Number.isFinite))};
  });assert.equal(fixture.population,500);assert.equal(fixture.finite,true);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const metrics=await page.evaluate(async()=>{
   window.__nativeCosts=[];window.__measureNative=true;const frames=[],counts=[],start=performance.now();let last;
   await new Promise(resolve=>{const tick=now=>{if(last!==undefined)frames.push(now-last);last=now;counts.push(window.__deluxeRuntime.snapshot().coins);if(now-start<5000)requestAnimationFrame(tick);else resolve();};requestAnimationFrame(tick);});window.__measureNative=false;
   const stats=values=>{const v=[...values].sort((a,b)=>a-b);return{samples:v.length,mean:v.reduce((a,b)=>a+b,0)/v.length,p95:v[Math.min(v.length-1,Math.floor(v.length*.95))],max:v[v.length-1]};};
   const canvas=document.querySelector('.coin-pusher-background canvas'),gl=canvas.getContext('webgl2'),ext=gl?.getExtension('WEBGL_debug_renderer_info');
   return{scope:'local browser/hardware only; real existing Game RAF, not mobile FPS guarantee',viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl?.getParameter(gl.RENDERER),frameMs:stats(frames),nativeUpdateMs:stats(window.__nativeCosts),pool:{start:counts[0],end:counts[counts.length-1],min:Math.min(...counts),max:Math.max(...counts)},end:window.__deluxeRuntime.snapshot()};
  });
  await page.screenshot({path:path.join(output,'pool-stress-desktop.png')});assert.deepEqual(errors,[]);
  const result={fixture,metrics,errors};fs.writeFileSync(path.join(output,'result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({...result,output},null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
