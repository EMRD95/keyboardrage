const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const os=require('node:os');
(async()=>{
 const base=process.env.KR_TEST_URL||'http://127.0.0.1:3000';assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
 const deluxe=process.env.KR_TEST_PUSHER==='2',themeId=deluxe?'coin-pusher-deluxe':'coin-pusher';
 const output=path.join(process.env.TMPDIR||os.tmpdir(),deluxe?'keyboardrage-deluxe-resilience-qa':'keyboardrage-physx-resilience-qa');fs.mkdirSync(output,{recursive:true});
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
 const report={errors:[],expectedInjectedFailures:0};
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',e=>report.errors.push(e.message));
  await page.route('**/game.js',async route=>{const response=await route.fetch();let body=await response.text();assert.ok(body.includes('const safeResume = () => {'));body=body.replace('const safeResume = () => {','window.__game=game;const safeResume = () => {');await route.fulfill({response,body});});
  await page.route(deluxe?'**/pusher-deluxe-runtime.js':'**/pusher-native-runtime.js',async route=>{const response=await route.fetch();const body=(await response.text()).replace(/constructor\([^)]*\)\s*\{/,'$&window.__nativeRuntime=this;');await route.fulfill({response,body});});
  await page.route(deluxe?'**/native/pusher-deluxe.wasm':'**/native/pusher-machine.wasm',async route=>{if(!report.expectedInjectedFailures){report.expectedInjectedFailures++;await route.fulfill({status:503,contentType:'application/wasm',body:''});}else await route.continue();});
  await page.addInitScript(()=>{localStorage.clear();localStorage.setItem('theme','default');localStorage.setItem('language','french');localStorage.setItem('mode','rage');localStorage.setItem('WPM','40');localStorage.setItem('applyGrammar','false');localStorage.setItem('addNumbers','false');});
  await page.goto(base+(deluxe?'/?pusher=2':'/?pusher=1'),{waitUntil:'networkidle'});
  await page.waitForFunction(()=>window.__game?.words.length>0&&!document.getElementById('theme-load-error').hidden,null,{timeout:60000});
  assert.equal(await page.locator('.coin-pusher-background canvas').count(),1,'failed cabinet explanatory canvas retained');
  assert.match(await page.locator('.coin-pusher-background canvas').getAttribute('aria-label'),/failed to load/);
  assert.equal(await page.locator('#theme-loader').getAttribute('aria-hidden'),'true','failure cannot leave infinite spinner');
  await page.screenshot({path:path.join(output,'native-load-error.png')});
  await page.locator('#game').click({position:{x:500,y:350}});
  const typeSilver=async()=>{
   const text=await page.evaluate(()=>{const g=window.__game,w=g.words[0],i=400;w.baseText=g.pusherWords[i];w.text=g.applyGrammar(w.baseText);w.originalText=w.text;w.sourceIndex=i;w.pusherTier='silver';w.currentIndex=0;g.words.forEach((x,n)=>{x.y=n===0?170:-2000-n*80;g.syncWordSprite(x);});g.updateWordTexture(w);return w.text;});
   await page.keyboard.type(text,{delay:4});
  };
  for(let i=0;i<3;i++)await typeSilver();assert.equal(await page.evaluate(()=>window.__game.pusherClaw),1);
  const score=await page.evaluate(()=>window.__game.score);await page.locator('#theme-retry').click();
  await page.waitForFunction(version=>window.__nativeRuntime?.snapshot()?.version===version&&window.__game.pusherClaw===0,deluxe?4:1,{timeout:60000});
  assert.equal(await page.evaluate(()=>window.__game.score),score);assert.equal(await page.locator('#theme-load-error').isVisible(),false);
  report.retryPreservedEarnedClaw=true;
  if(deluxe){await page.waitForFunction(()=>window.__nativeRuntime.snapshot().wordCount===3);report.wordReceiptsAfterRetry=await page.evaluate(()=>window.__nativeRuntime.snapshot().wordCount);}
  await page.evaluate(()=>window.__game.words.forEach((w,i)=>w.y=-2500-i*80));
  const typos=await page.evaluate(()=>window.__game.activeWordTypos);await page.keyboard.press('PageDown');
  await page.waitForFunction(()=>window.__nativeRuntime.snapshot().skillStop>1);
  const motor=await page.evaluate(()=>window.__nativeRuntime.snapshot().pusherZ);await page.waitForTimeout(300);assert.equal(await page.evaluate(()=>window.__nativeRuntime.snapshot().pusherZ),motor);
  await page.keyboard.press('PageUp');await page.waitForFunction(()=>window.__nativeRuntime.snapshot().tiltCooldown>2);
  assert.equal(await page.evaluate(()=>window.__game.activeWordTypos),typos);report.keyboardControls=true;
  await page.waitForFunction(()=>window.__nativeRuntime.snapshot().skillCooldown===0);
  await page.setViewportSize({width:390,height:844});await page.locator('#settings-button').click();await page.waitForFunction(()=>window.__game.pause);
  const before=await page.evaluate(()=>window.__nativeRuntime.snapshot().time);await page.locator('#pusher-clutch').click();await page.waitForTimeout(250);
  assert.equal(await page.evaluate(()=>window.__game.pause),true);assert.equal(await page.evaluate(()=>window.__nativeRuntime.snapshot().time),before);
  await page.locator('#settings-button').click();await page.waitForFunction(()=>!window.__game.pause&&window.__nativeRuntime.snapshot().skillCooldown>3);report.mobileQueuedControl=true;
  await page.setViewportSize({width:1440,height:1000});
  await page.evaluate(theme=>{const r=window.__game.threeThemeInstances.get(theme);window.__oldTrigger=r.triggerClaw;r.triggerClaw=()=>false;},themeId);
  for(let i=0;i<3;i++)await typeSilver();assert.equal(await page.evaluate(()=>window.__game.pusherClaw),1);
  await page.evaluate(()=>window.__game.restart(window.__game.WPM));await page.waitForFunction(()=>window.__game.words.length>0);assert.equal(await page.evaluate(()=>window.__game.pusherClaw),1);
  const chooseTheme=async id=>{await page.locator('#settings-button').click();const group=page.locator('.control-group').filter({has:page.locator('#theme')});await group.locator('.kr-trigger').click();const label=await page.locator(`#theme option[value="${id}"]`).textContent();await page.locator('.kr-menu:visible .kr-option').filter({hasText:label}).click();await page.locator('#settings-button').click();await page.waitForFunction(id=>window.__game.theme===id&&!window.__game.pause&&window.__game.words.length>0,id);};
  await chooseTheme('default');assert.equal(await page.evaluate(()=>window.__game.pusherClaw),1);
  await page.evaluate(theme=>{const r=window.__game.threeThemeInstances.get(theme);window.__admitted=0;r.triggerClaw=()=>{const ok=window.__oldTrigger();if(ok)window.__admitted++;return ok;};},themeId);
  await chooseTheme(themeId);await page.waitForFunction(()=>window.__game.pusherClaw===0);assert.equal(await page.evaluate(()=>window.__admitted),1);
  report.restartAndThemeCreditRetention=true;assert.deepEqual(report.errors,[]);
  fs.writeFileSync(path.join(output,'result.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({...report,output},null,2));
 }catch(error){fs.writeFileSync(path.join(output,'failed.json'),JSON.stringify({...report,failure:error.stack},null,2));throw error;}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
