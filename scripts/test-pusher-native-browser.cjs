const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const os=require('node:os');
(async()=>{
 const base=process.env.KR_TEST_URL||'http://127.0.0.1:3000';assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
 const output=path.join(process.env.TMPDIR||os.tmpdir(),'keyboardrage-physx-native-qa');fs.mkdirSync(output,{recursive:true});
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
 const report={output,errors:[],missing:[],wasm:[],ranked:[]};
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('response',r=>{if(r.url().startsWith(base)&&r.status()>=400)report.missing.push({url:r.url(),status:r.status()});if(r.url().endsWith('.wasm'))report.wasm.push(r.url());});
  page.on('request',r=>{if(/\/game\/(start|finish)/.test(r.url()))report.ranked.push(r.url());});
  await page.route('**/game.js',async route=>{const response=await route.fetch();let body=await response.text();assert.ok(body.includes('const safeResume = () => {'));body=body.replace('const safeResume = () => {','window.__game=game;const safeResume = () => {');await route.fulfill({response,body});});
  await page.route('**/pusher-native-runtime.js',async route=>{const response=await route.fetch();let body=await response.text();body=body.replace(/constructor\([^)]*\)\s*\{/,'$&window.__nativeRuntime=this;');assert.ok(body.includes('window.__nativeRuntime'));await route.fulfill({response,body});});
  await page.addInitScript(()=>{
    const instantiate=WebAssembly.instantiate;
    WebAssembly.instantiate=async function(binary,imports){
      if(imports?.physics){const data=binary instanceof ArrayBuffer?binary:binary.buffer;window.__cKernelHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');}
      return Reflect.apply(instantiate,WebAssembly,[binary,imports]);
    };
    localStorage.clear();localStorage.setItem('theme','default');localStorage.setItem('language','french');localStorage.setItem('mode','rage');localStorage.setItem('WPM','40');localStorage.setItem('applyGrammar','false');localStorage.setItem('addNumbers','false');
  });
  await page.goto(base+'/?pusher=1',{waitUntil:'networkidle'});
  await page.waitForFunction(()=>window.__game?.words.length>0&&window.__nativeRuntime?.snapshot()?.version===1,null,{timeout:60000});
  await page.locator('#game').click({position:{x:500,y:450}});
  await page.evaluate(()=>window.__game.words.forEach((w,i)=>w.y=-2500-i*80));
  assert.equal(await page.evaluate(()=>window.__game.language),'english');assert.equal(await page.evaluate(()=>localStorage.getItem('language')),'french');
  assert.equal(await page.locator('.coin-pusher-background iframe').count(),0,'no embedded original game in machine background');
  assert.equal(await page.locator('#typing-input').count(),0,'no second typing interface');
  report.initial=await page.evaluate(()=>window.__nativeRuntime.snapshot());
  await page.waitForTimeout(12500);
  report.untouched=await page.evaluate(()=>window.__nativeRuntime.snapshot());
  assert.equal(report.untouched.coins,81);assert.equal(report.untouched.collected,0);assert.equal(report.untouched.lost,0);
  report.compiledCIdentity=await page.evaluate(async()=>({actual:window.__cKernelHash,manifest:(await (await fetch('/native/pusher-machine.build.json')).json()).wasmSha256}));
  assert.equal(report.compiledCIdentity.actual,report.compiledCIdentity.manifest);
  const typeWord=async(tier,dirty=false)=>{
   const text=await page.evaluate(tier=>{const g=window.__game,w=g.words[0],i=tier==='gold'?1500:tier==='silver'?400:10;w.baseText=g.pusherWords[i];w.text=g.applyGrammar(w.baseText);w.originalText=w.text;w.sourceIndex=i;w.pusherTier=tier;w.currentIndex=0;g.words.forEach((x,n)=>{x.y=n===0?170:-1000-n*80;g.syncWordSprite(x);});g.updateWordTexture(w);return w.text;},tier);
   if(dirty)await page.keyboard.press('~');await page.keyboard.type(text,{delay:4});
  };
  await typeWord('common');await typeWord('common');assert.equal(await page.evaluate(()=>window.__game.pusher.snapshot().cleanProgress),2);
  await typeWord('common');assert.equal(await page.evaluate(()=>window.__game.score),3);
  assert.equal(await page.evaluate(()=>window.__game.pusherPaid+window.__game.pusher.snapshot().totalSpent),1);
  await typeWord('silver');await typeWord('silver');await typeWord('silver',true);assert.equal(await page.evaluate(()=>window.__game.pusher.snapshot().silverProgress),2);
  await typeWord('silver');await page.waitForFunction(()=>{const s=window.__nativeRuntime.snapshot();return s.clawPhase>0||s.clawQueued>0;});
  report.afterSilver=await page.evaluate(()=>window.__nativeRuntime.snapshot());
  await typeWord('gold');await typeWord('gold');await typeWord('gold',true);assert.equal(await page.evaluate(()=>window.__game.pusher.snapshot().goldProgress),2);
  await typeWord('gold');await page.waitForFunction(()=>{const s=window.__nativeRuntime.snapshot();return s.wheelPhase>0||s.spinQueued>0;});
  report.afterGold=await page.evaluate(()=>window.__nativeRuntime.snapshot());
  report.typing=await page.evaluate(()=>window.__game.pusher.snapshot());
  assert.equal(report.typing.bonusCount,2);assert.equal(await page.evaluate(()=>window.__game.pusherFree),0,'old 12/32 showers removed');
  await page.locator('#settings-button').click();await page.waitForFunction(()=>window.__game.pause);
  const paused=await page.evaluate(()=>window.__nativeRuntime.snapshot().time);await page.waitForTimeout(300);assert.equal(await page.evaluate(()=>window.__nativeRuntime.snapshot().time),paused);
  await page.locator('#settings-button').click();await page.waitForFunction(()=>!window.__game.pause);
  await page.evaluate(()=>window.__game.words.forEach((w,i)=>w.y=-2500-i*80));
  await page.waitForTimeout(8500);report.completedMechanisms=await page.evaluate(()=>window.__nativeRuntime.snapshot());
  report.finiteBodies=await page.evaluate(()=>window.__nativeRuntime.bodies().every(b=>[...b.position,...b.rotation].every(Number.isFinite)));assert.equal(report.finiteBodies,true);
  await page.evaluate(()=>{const g=window.__game;g.words.forEach((w,i)=>{w.y=i===0?170:-2000-i*80;g.syncWordSprite(w);});});
  await page.screenshot({path:path.join(output,'keyboardrage-physx-desktop.png')});
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(500);await page.screenshot({path:path.join(output,'keyboardrage-physx-mobile.png')});
  report.mobile=await page.locator('.coin-pusher-background').boundingBox();assert.equal(report.mobile.width,390);assert.equal(report.mobile.height,844);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  assert.ok(report.wasm.some(x=>x.includes('/native/pusher-machine.wasm')));assert.ok(report.wasm.some(x=>x.includes('physx-js-webidl.wasm')));
  assert.deepEqual(report.ranked,[]);report.rankedDuringPusher=[...report.ranked];
  await page.setViewportSize({width:1440,height:1000});
  const chooseTheme=async(id)=>{
    await page.locator('#settings-button').click();
    const group=page.locator('.control-group').filter({has:page.locator('#theme')});await group.locator('.kr-trigger').click();
    const label=await page.locator(`#theme option[value="${id}"]`).textContent();
    await page.locator('.kr-menu:visible .kr-option').filter({hasText:label}).click();await page.locator('#settings-button').click();
    await page.waitForFunction(id=>window.__game.theme===id&&window.__game.words.length>0&&!window.__game.pause,id);
  };
  await chooseTheme('default');
  const hiddenTime=await page.evaluate(()=>window.__nativeRuntime.snapshot().time);await page.waitForTimeout(250);
  assert.equal(await page.evaluate(()=>window.__nativeRuntime.snapshot().time),hiddenTime);
  const classicScore=await page.evaluate(()=>window.__game.score);const classicText=await page.evaluate(()=>window.__game.words[0].text);
  await page.keyboard.type(classicText,{delay:5});assert.equal(await page.evaluate(()=>window.__game.score),classicScore+1);
  report.classicReturn={scoredOne:true,backgroundFrozen:true,language:await page.evaluate(()=>window.__game.language)};
  await chooseTheme('coin-pusher');await page.waitForFunction(()=>window.__nativeRuntime.snapshot().time>0);
  assert.equal(await page.evaluate(()=>window.__game.pusher.snapshot().cleanProgress),0);
  report.themeReentry=true;
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.missing,[]);
  fs.writeFileSync(path.join(output,'result.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
 }catch(error){fs.writeFileSync(path.join(output,'result-failed.json'),JSON.stringify({...report,failure:error.stack},null,2));throw error;}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
