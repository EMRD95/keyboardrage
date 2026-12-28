// Local opt-in browser check for the origin game options and icon controls.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = process.env.KR_TEST_URL || 'http://127.0.0.1:3014';
assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
const out = process.env.KR_OUTPUT || path.join(process.env.TMPDIR || require('node:os').tmpdir(), 'kr-options');
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',headless:true,
    args:['--no-sandbox','--ignore-gpu-blocklist','--enable-gpu','--use-angle=gl']});
  const errors=[];
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.route('**/game.js',async route=>{
      const response=await route.fetch();
      const body=(await response.text()).replace('const safeResume = () => {','window.g=game;const safeResume = () => {');
      await route.fulfill({response,body});
    });
    await page.route('**/koi-machine.js',async route=>{
      const response=await route.fetch();
      const body=(await response.text()).replace('const motion = window.matchMedia',
        'window.rig={table,sign,meter,metal,get dial(){return gauge},get pin(){return pin},get wheel(){return wheel}};const motion = window.matchMedia');
      await route.fulfill({response,body});
    });
    await page.addInitScript(()=>{
      localStorage.setItem('theme','default');localStorage.setItem('WPM','40');
      localStorage.setItem('language','english');localStorage.setItem('mode','fast');
      localStorage.setItem('kr_koi_wpm','200');
      if(!localStorage.getItem('kr-qa-seeded')){
        for(const key of ['kr_lantern_sfx','kr_lantern_dark','kr_lantern_initials','kr_lantern_scores','kr_lantern_cards'])localStorage.removeItem(key);
        localStorage.setItem('kr-qa-seeded','1');
      }
    });
    await page.goto(base+'/?pusher=4');
    await page.waitForFunction(()=>window.g?.koi?.festival && window.rig?.table,null,{timeout:15000});
    await page.waitForTimeout(500);
    assert.equal(await page.locator('#lantern-controls button').count(),3);
    await page.locator('#lantern-tilt').click();
    assert.equal(await page.evaluate(()=>rig.table.tiltCool>0),true);
    const hold=page.locator('#lantern-hold');
    await hold.dispatchEvent('pointerdown');
    assert.equal(await page.evaluate(()=>rig.table.holding),true);
    await hold.dispatchEvent('pointerup');
    assert.equal(await page.evaluate(()=>rig.table.holding),false);
    await page.evaluate(()=>{g.koi.festival.random=()=>.8;g.koi.treasure=20;});
    await page.locator('#lantern-claw').click();
    assert.deepEqual(await page.evaluate(()=>[g.koi.treasure,g.koi.pending]),[10,4]);
    await page.locator('#settings-button').click();
    await page.evaluate(()=>{g.koi.treasure=77;g.koi.pending=0;});
    assert.equal(await page.locator('#lantern-audio input').count(),1);
    await page.locator('#lantern-sfx').evaluate(el=>{el.value='40';el.dispatchEvent(new Event('input',{bubbles:true}));});
    await page.locator('#lantern-dark').click();
    assert.equal(await page.evaluate(()=>document.body.classList.contains('lantern-dark')),true);
    await page.locator('#lantern-initials').fill('zz9');
    await page.locator('#lantern-submit').click();
    assert.equal(await page.locator('#lantern-sfx').inputValue(),'40');
    await page.locator('#settings-button').click();
    await page.waitForTimeout(350);
    await page.screenshot({path:path.join(out,'dark.png')});
    await page.reload();
    await page.waitForFunction(()=>window.g?.koi?.festival && window.rig?.table,null,{timeout:15000});
    assert.deepEqual(await page.evaluate(()=>{const f=g.koi.festival;return [f.sfx,f.dark,f.initials,f.scores[0]?.name,f.scores[0]?.value];}),[.4,true,'ZZ9','ZZ9',77]);
    assert.equal(await page.evaluate(()=>document.body.classList.contains('lantern-dark')),true);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({controls:3,settings:['sfx','dark','initials','score'],options:true}));
  }finally{await browser.close();}
})();
