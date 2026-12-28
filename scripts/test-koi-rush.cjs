// Local opt-in browser acceptance. Instrument only the response in this page.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const base = process.env.KR_TEST_URL || 'http://127.0.0.1:3000';
assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
const out = process.env.KR_OUTPUT || path.join(process.env.TMPDIR || require('node:os').tmpdir(), 'kr3');
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser = await chromium.launch({executablePath:'/usr/bin/google-chrome',headless:true,
    args:['--no-sandbox','--ignore-gpu-blocklist','--enable-gpu','--use-angle=gl']});
  const errors = [], ranked = [], wordRequests = [];
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900}});
    page.on('pageerror', e => {console.error(e.message);errors.push(e.message);});
    page.on('console', m=> {if(m.type()==='error')errors.push(m.text());});
    page.on('request', r=>{
      const url=r.url();
      if(/\/game\/(start|finish)/.test(url))ranked.push(url);
      const language=url.match(/\/words\/([^/]+)\/words\.json/);
      if(language)wordRequests.push(language[1]);
    });
    page.on('response', r=>{if(r.url().startsWith(base) && r.status()>=400) errors.push(r.url());});
    await page.route('**/game.js', async route=>{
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
      window.voices=0;
      const start=OscillatorNode.prototype.start;
      OscillatorNode.prototype.start=function(...args){window.voices++;return start.apply(this,args);};
      localStorage.setItem('theme','default');
      localStorage.setItem('WPM','40');
      localStorage.setItem('language','french');
      localStorage.setItem('mode','fast');
      localStorage.setItem('kr_koi_wpm','200');
      localStorage.setItem('kr_session',JSON.stringify({user:{name:'local'},token:'local-qa'}));
    });
    const festival=process.env.KR_FESTIVAL==='1';
    await page.goto(festival?base+'/?pusher=4':base+'/?pusher=3');
    await page.waitForFunction(()=>window.g?.words.length,null,{timeout:10000});
    assert.equal(await page.evaluate(()=>g.theme),'koi-rush');
    const readFlow = () => page.evaluate(()=>{
      const vh=g.camera.top-g.camera.bottom;
      return g.words.map(w=>({text:w.originalText,y:w.y,center:(g.camera.top-w.sprite.position.y)/vh,
        alpha:w.material.opacity,visible:w.sprite.visible, speed:w.speed}));
    });
    const shot = name=>page.screenshot({path:path.join(out,name+'.png')});
    const choose = async(id,value)=>{
      await page.locator('#settings-button').click();
      await page.locator('.control-group').filter({has:page.locator('#'+id)}).locator('.kr-trigger').click();
      await page.locator(`.kr-menu:visible[data-select-id="${id}"] .kr-option[data-value="${value}"]`).click({timeout:2600});
      await page.locator('#settings-button').click();
      await page.waitForFunction(()=>!g.pause && g.words.length>0);
    };
    assert.deepEqual(await page.evaluate(()=>[g.language,g.getMode(),g.koi.treasure]),['english','precision',20]);
    assert.ok(wordRequests.includes('english'),'Koi loads the default English word dictionary');
    assert.ok(!await page.locator('#wpm-container').isVisible());
    assert.ok(await page.locator('#koi-pace').isVisible());
    assert.equal(await page.locator('#settings-button').evaluate(el=>getComputedStyle(el).fontSize),'0px');
    assert.equal(await page.evaluate(()=>document.querySelectorAll('#game canvas').length),1);
    assert.ok(await page.evaluate(()=>g.scene.getObjectByName(g.koi.festival?'lantern-slots':'koi-wheel') && !!g.scene.getObjectByName('koi-pinball')),'both cabinet wings rendered');
    assert.ok(await page.evaluate(()=>rig.sign.mesh.renderOrder>rig.metal.meshes[1].renderOrder &&
      rig.meter.mesh.renderOrder>rig.sign.mesh.renderOrder),'no medal can cover the sprint or feed counters');
    assert.equal(await page.locator('.koi-trial').count(),0,'no text-heavy sprint card');
    assert.ok(await page.evaluate(()=>rig.table.disks.length>=380 &&
      rig.metal.meshes[1].geometry.instanceCount===rig.table.disks.length &&
      !!g.scene.getObjectByName('koi-ivory')===!g.koi.festival && !g.scene.getObjectByName('koi-sparks')));
    const gauge=()=>page.evaluate(()=>{
      const a=g.scene.getObjectByName('koi-sprint'),f=g.koi.focus,u=a.material.uniforms;
      return {delta:Math.hypot(a.position.x-innerWidth*f.x,a.position.y+innerHeight*f.y),
        width:a.scale.x,word:f.width*innerWidth,fill:u.fill.value,heat:u.heat.value,order:a.renderOrder};
    });
    const startDial=await gauge();
    assert.ok(startDial.delta<1 && startDial.width>startDial.word && startDial.order<0 && startDial.fill===0);
    const initial=await readFlow();
    assert.ok(initial.length>=10);
    assert.ok(initial.slice(0,5).every(w=>w.visible && w.alpha>.45 && w.center>.02 && w.center<.49));
    await page.waitForTimeout(300);
    const moved=await readFlow();
    assert.ok(moved.slice(0,5).every((w,i)=>w.y>initial[i].y && w.text===initial[i].text && Math.abs(w.y-moved[0].y+80*i)<1e-4));
    if(festival && process.env.KR_MANUAL==='1'){
      await page.locator('#settings-button').click();
      await page.locator('#lantern-auto').click();await page.locator('#lantern-turbo').click();
      await page.locator('#settings-button').click();
      // Controlled credit fixture, not a claim about natural frequency.
      await page.evaluate(()=>{g.koi.spins=2;});
      await page.waitForTimeout(300);
      assert.equal(await page.evaluate(()=>g.koi.spins),2);
      await page.locator('#lantern-spin').click();
      await page.waitForFunction(()=>rig.wheel.resolved===1);
      await shot('slots-win');await page.waitForTimeout(650);
      assert.deepEqual(await page.evaluate(()=>[g.koi.spins,rig.wheel.resolved,rig.wheel.stopped]),[1,1,3]);
      await page.setViewportSize({width:390,height:844});
      await page.locator('#lantern-spin').click();await page.waitForFunction(()=>rig.wheel.resolved===2);
      await shot('slots-mobile');await page.reload();
      await page.waitForFunction(()=>window.g?.koi.festival);
      assert.deepEqual(await page.evaluate(()=>[g.koi.festival.auto,g.koi.festival.turbo]),[false,true]);
      assert.deepEqual(errors,[]);assert.deepEqual(ranked,[]);console.log('Manual desktop, phone, settings reload OK');return;
    }
    const target=Number(process.env.KR_SPRINT_WPM);
    if(target) {
      const bonus={40:[4,1,1,0],70:[8,1,2,0],100:[12,1,3,0],130:[18,2,4,0],160:[26,2,5,1],200:[36,3,6,1]};
      assert.ok(bonus[target],'select a sprint tier');
      // Observe the delta on the winning key, before the next RAF spends any
      // credits. The game still owns the clock, dictionary and score.
      await page.evaluate(()=>{
        const pen=rig.sign.canvas.getContext('2d');
        const clear=pen.clearRect.bind(pen),draw=pen.fillText.bind(pen);
        pen.clearRect=(...args)=>{window.signText=[];clear(...args);};
        pen.fillText=(text,...args)=>{window.signText.push(text);draw(text,...args);};
        window.signText=[];
        const r=g.koi, hit=r.key.bind(r), credits=()=>[r.pending,r.spins,r.balls,r.towers];
        const begin=r.pace.begin.bind(r.pace);
        r.pace.begin=now=>{
          window.sprintReport={average:r.pace.average,slowest:r.pace.slowest,intervals:r.pace.intervals};
          begin(now);
        };
        r.key=(...args)=>{
          const before=credits(),id=r.sprintId;
          hit(...args);
          if(id!==r.sprintId){
            window.earned=credits().map((v,i)=>v-before[i]);
            window.sprintReport.tier=r.lastSprint;
          }
        };
      });
      let ahead=Infinity,keys=0;
      const sprintMs=15000, start=performance.now(), interval=12000/(target+2);
      play:while(performance.now()-start<sprintMs+2000) {
        const flow=await readFlow();
        ahead=Math.min(ahead,flow.slice(1).filter(w=>w.visible && w.alpha>.45 && w.center>.02).length);
        for(const key of flow[0].text) {
          const wait=start+keys*interval-performance.now();
          if(wait>0)await page.waitForTimeout(wait);
          await page.keyboard.type(key);keys++;
          if(performance.now()-start>sprintMs-200 && await page.evaluate(()=>!!window.earned))break play;
        }
      }
      const ms=Math.round(performance.now()-start);
      // Capture the short winning state before PNG encoding, which can take
      // longer than the 500 ms hold on a busy machine.
      await page.waitForTimeout(140);
      const dial=await gauge();
      assert.ok(dial.fill>.99 && dial.delta<1);
      console.log({keys,ms,report:await page.evaluate(()=>window.sprintReport)});
      assert.equal(dial.heat,(target-40)/160);
      const sign=await page.evaluate(()=>({lines:window.signText,access:document.querySelector('#koi-result')?.textContent,
        rows:[...new Set(rig.table.disks.map(c=>c.tower).filter(Boolean))].filter(id=>{
          const cs=rig.table.disks.filter(c=>c.tower===id),mean=k=>cs.reduce((s,c)=>s+c[k],0)/cs.length;
          const x=mean('x'),z=mean('z');
          const stack=cs.filter(c=>Math.hypot(c.x-x,c.z-z)<1.25 && Math.hypot(c.qx,c.qz)<.12);
          const heights=stack.map(c=>c.y);
          return stack.length>=26 && Math.max(...heights)-Math.min(...heights)>.7;
        }).length,
        left:g.koi.sprintFeed}));
      assert.ok(sign.rows>=2,'two or three assembled towers are still visible during the win');
      assert.ok(sign.lines.includes(String(target)) && sign.lines.includes('+'+bonus[target].find(n=>n>0)),JSON.stringify(sign));
      assert.match(sign.access,/15s clear/);
      assert.ok(sign.left<bonus[target][0]);
      for(const n of bonus[target])if(n)assert.ok(sign.lines.includes('+'+n),JSON.stringify(sign));
      await shot('sprint-'+target);
      const result=await page.evaluate(()=>({tier:g.koi.lastSprint,awards:g.koi.sprintId,extra:window.earned,
        words:g.score,errors:g.typos,spins:rig.wheel.resolved,won:rig.table.won,lost:rig.table.lost,drains:rig.pin.scored,towers:rig.table.built,bank:g.koi.treasure}));
      console.log(JSON.stringify({target,keys,ms,ahead,sign,heat:dial.heat,fill:dial.fill,...result}));
      assert.ok(ahead>=3);assert.equal(result.tier,target);assert.equal(result.awards,1);
      assert.deepEqual(result.extra,bonus[target]);assert.equal(result.errors,0);
      if(target>=100)assert.ok(result.drains>0 && result.spins>0 && result.towers>0 && result.won>0 && result.lost>0);
      if(target===200){
        await page.setViewportSize({width:390,height:844});
        await page.waitForTimeout(200);await shot('prize-portrait');
        assert.ok(await page.evaluate(()=>window.signText.includes('200')));
      }
      await page.waitForFunction(()=>g.koi.sprintFeed===0,null,{timeout:3900});
      assert.deepEqual(errors,[]);assert.deepEqual(ranked,[]);
      return;
    }
    assert.equal(await page.evaluate(()=>!!g.koi.festival),festival);
    if(festival){
      assert.deepEqual(await page.evaluate(()=>[rig.table.disks.filter(c=>c.gift!=null).length,
        document.querySelectorAll('#lantern-book canvas').length,rig.metal.gifts.image.width]),[12,12,512]);
    }
    await shot('opening');
    await page.locator('#settings-button').click();
    assert.equal(await page.locator('.control-group').filter({has:page.locator('#mode')}).isVisible(),false);
    assert.ok(await page.locator('.control-group').filter({has:page.locator('#language')}).isVisible(),'Koi exposes the language selector');
    assert.doesNotMatch(await page.locator('#settings-menu').innerText(),/Valide|pièce|français|Koï|mots/i);
    if(festival){
      assert.equal(await page.evaluate(()=>!!g.scene.getObjectByName('koi-wheel')),false);
      assert.equal(await page.locator('.koi-wheel-rules').isVisible(),false);
      const bloom=page.locator('#lantern-book > button').nth(8);
      await bloom.click();
      assert.equal(await bloom.getAttribute('aria-pressed'),'true');
      assert.equal(await page.evaluate(()=>g.koi.festival.next),8);
    }
    await shot('rules');
    await page.locator('#settings-button').click();
    // Observe the actual word canvas in addition to the logical input state.
    await page.evaluate(()=>{
      const target=g.words[0],ctx=target._ctx;
      window.drawn=[];
      const draw=ctx.fillText.bind(ctx), clear=ctx.clearRect.bind(ctx);
      ctx.clearRect=(...args)=>{window.drawn=[];clear(...args);};
      ctx.fillText=(text,...args)=>{window.drawn.push([text,ctx.fillStyle]);draw(text,...args);};
    });
    const first=initial[0].text;
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Control+z');
    assert.equal(await page.evaluate(()=>g.koi.treasure),20,'navigation and shortcut keys are not typos');
    await page.keyboard.type(first[0]);
    const visibleWord=()=>page.evaluate(()=>drawn.map(v=>v[0]).join(''));
    assert.equal(await visibleWord(),first.slice(1).replaceAll(' ','⎵'));
    await page.keyboard.press('~');
    assert.equal(await visibleWord(),first.replaceAll(' ','⎵'));
    assert.deepEqual(await page.evaluate(()=>[g.words[0].text,g.words[0].currentIndex,g.koi.treasure,g.koi.streak]),[first,0,17,0]);
    assert.ok(await page.evaluate(()=>['#fff9e9','#ffda78','#8ff5ef'].includes(drawn[0][1])));
    await page.waitForTimeout(120);await shot('retry');
    await page.keyboard.type(first,{delay:56});
    assert.deepEqual(await page.evaluate(()=>[g.score,g.koi.pending,g.koi.streak]),[1,0,0]);
    assert.deepEqual((await readFlow()).slice(0,4).map(w=>w.text),initial.slice(1,5).map(w=>w.text));
    assert.equal(await page.evaluate(()=>voices),0);
    const sound=page.locator('#koi-sound');await sound.click();await page.locator('#game').focus();
    const play=async (n,ms)=>{
      const at=Date.now(); let keys=0; let ahead=Infinity;
      for(let i=0;i<n;i++) {
        const flow=await readFlow();
        ahead=Math.min(ahead,flow.slice(1).filter(w=>w.visible && w.alpha>.45 && w.center>.02).length);
        for(const key of flow[0].text) {
          await page.waitForTimeout(Math.max(0,at+(++keys)*ms-Date.now()));
          await page.keyboard.type(key);
        }
      }
      assert.ok(ahead>=3);return {keys,ahead};
    };
    // Follow every actual clean completion, not a stand-in drop. Compare the
    // word sprite, inverse-projected birth and the instanced world transform.
    await page.evaluate(()=>{
      const {table,metal}=rig,r=g.koi,camera=g.camera;
      const finish=r.finish.bind(r),mint=table.mint.bind(table),draw=metal.update.bind(metal);
      const expected=[],falling=new Map();
      const result=window.mintAudit={starts:0,falls:0,worst:0,wrong:0};
      r.finish=(tier,clean,text)=>{
        const p=g.words[0].sprite.position;
        if(clean)expected.push({text:text.trim(),
          x:(p.x-camera.left)*innerWidth/(camera.right-camera.left),
          y:(camera.top-p.y)*innerHeight/(camera.top-camera.bottom)});
        finish(tier,clean,text);
      };
      table.mint=(run,frame)=>{
        const next=run.mints[0];mint(run,frame);
        if(!next || run.mints[0]===next)return;
        const c=table.disks.at(-1),start=expected.shift();
        if(c.word!==start.text)result.wrong++;
        if(c.gift!==undefined)(result.gifts??=[]).push(c.gift);
        result.starts++;
        result.worst=Math.max(result.worst,Math.hypot(start.x-frame.x(c.x,c.z),
          start.y-frame.y(c.z)+c.y*frame.unit*.84*frame.magnify(c.z)));
        falling.set(c,c.y);
      };
      metal.update=(board,reduced)=>{
        draw(board,reduced);
        for(const [c,initialY] of falling) {
          const i=table.disks.indexOf(c);
          if(i<0 || metal.pose.getX(i)!==c.x || metal.pose.getY(i)!==c.y || metal.pose.getZ(i)!==c.z ||
            metal.info.getX(i)!==c.qx || metal.info.getW(i)!==c.qw)result.wrong++;
          if(c.y<initialY-1){result.falls++;falling.delete(c);}
        }
      };
    });
    const firstRun=await play(5,160);
    assert.equal(await page.evaluate(()=>g.koi.streak),5);
    const slow=await page.evaluate(()=>g.koi.pace.fall);
    assert.ok(Number(await page.locator('#koi-wpm').textContent())>65);
    assert.ok(await page.evaluate(()=>rig.pin.balls.length+rig.pin.scored>=1));
    const mid=await gauge();
    assert.ok(mid.fill>.05 && mid.fill<.91 && mid.heat>0 && mid.delta<1);
    await shot('rush');
    assert.ok(await page.evaluate(()=>g.koi.rush>0 && voices>0));
    await page.waitForFunction(()=>g.scene.getObjectByName('koi-fuse').visible,null,{timeout:1500});
    await page.keyboard.press('Tab');
    const saved=await page.evaluate(()=>JSON.stringify([g.koi,g.words[0].y]));
    await page.waitForTimeout(350);
    assert.equal(await page.evaluate(()=>JSON.stringify([g.koi,g.words[0].y])),saved);
    await page.keyboard.press('Tab');
    await sound.click();await page.locator('#game').focus();
    const muted=await page.evaluate(()=>voices);
    const secondRun=await play(10,82);
    assert.equal(await page.evaluate(()=>g.koi.streak),15);
    const fast=await page.evaluate(()=>g.koi.pace.fall);
    assert.ok(fast>slow);
    assert.equal(await page.evaluate(()=>voices),muted);
    await page.waitForFunction(()=>rig.table.built && (rig.wheel.busy || rig.wheel.resolved) && rig.pin.bumps && rig.pin.scored,null,{timeout:3500});
    assert.ok(await page.evaluate(()=>rig.pin.scored>0));
    await shot('paced');
    await page.waitForFunction(()=>mintAudit.falls>=15,null,{timeout:2000});
    const mintAudit=await page.evaluate(()=>window.mintAudit);
    if(festival)assert.equal(mintAudit.gifts[0],8);
    console.log({firstRun,secondRun,slow,fast,mintAudit});
    assert.equal(mintAudit.starts,15);assert.equal(mintAudit.wrong,0);assert.ok(mintAudit.worst<.2);
    // Word 15 queues a rear stack, not a guaranteed payout. Let the
    // common blade advance the bed before checking both routes.
    if (!await page.evaluate(()=>rig.table.won>0 && rig.table.lost>0)) {
      await play(15,82);
      await page.waitForFunction(()=>mintAudit.falls>=30,null,{timeout:2000});
      const extra=await page.evaluate(()=>window.mintAudit);
      assert.equal(extra.starts,30);assert.equal(extra.wrong,0);assert.ok(extra.worst<.2);
    }
    await page.waitForFunction(()=>rig.table.won>0 && rig.table.lost>0,null,{timeout:3500});
    assert.ok(await page.evaluate(()=>rig.table.won>0 && rig.table.lost>0));
    if(festival){
      const receipts=await page.evaluate(()=>{
        const f=g.koi.festival;
        return {opened:f.opened,lost:f.lost,mask:f.album,stored:Number(localStorage.getItem('kr_lantern_album_v1')),
          lit:document.querySelectorAll('#lantern-book .owned').length,history:f.history.length};
      });
      assert.equal(receipts.stored,receipts.mask);
      assert.equal(receipts.lit,receipts.mask.toString(2).replaceAll('0','').length);
      assert.ok(receipts.history>0 && receipts.history<=6);
      console.log({receipts});
    }
    const panel=()=>page.screenshot({clip:{x:198,y:822,width:180,height:44}});
    const original=await panel();
    for(let i=0;i<6;i++) {
      await page.waitForTimeout(85);
      assert.ok(original.equals(await panel()),'carving in front of collection well');
    }
    for(const [name,width,height] of [['portrait',390,844],['short',390,500],['tablet',800,900]]) {
      await page.setViewportSize({width,height});await page.waitForTimeout(150);await shot(name);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.ok((await readFlow()).slice(0,4).every(w=>w.visible && w.alpha>.45));
    }
    await page.emulateMedia({reducedMotion:'reduce'});
    await choose('frequency-limit','200');
    assert.equal(await page.evaluate(()=>g.words.every(w=>w.sourceIndex<200)),true);
    await page.locator('#hidden-input').focus();
    await page.keyboard.insertText((await readFlow())[0].text);
    await page.locator('#game').focus();
    assert.equal(await page.evaluate(()=>g.score),1);
    await page.waitForTimeout(90);
    assert.equal(await page.evaluate(()=>!!g.scene.getObjectByName('koi-sparks')),false);
    await page.keyboard.press('~');
    await page.evaluate(()=>{g.words[0].y=601;});
    await page.waitForFunction(()=>g.activeWordTypos===0,null,{timeout:3000});
    await page.keyboard.type((await readFlow())[0].text);
    assert.equal(await page.evaluate(()=>g.koi.streak),1);
    await choose('language','spanish');
    await page.waitForFunction(()=>g.language==='spanish' && g.words.length>0 && !g.pause);
    assert.equal(await page.locator('.control-group').filter({has:page.locator('#language')}).count(),1);
    assert.equal(await page.evaluate(()=>localStorage.getItem('language')),'french','Koi language stays separate from classic');
    assert.equal(await page.evaluate(()=>localStorage.getItem('kr_koi_language')),'spanish');
    assert.ok(wordRequests.includes('spanish'),'Koi fetches the chosen language');
    const spanishFirst=(await readFlow())[0].text;
    await page.locator('#hidden-input').focus();
    await page.keyboard.insertText(spanishFirst);
    await page.locator('#game').focus();
    assert.equal(await page.evaluate(()=>g.score),1,'Koi accepts the selected-language word');
    await page.evaluate(()=>localStorage.removeItem('kr_session'));
    await page.setViewportSize({width:1366,height:768});
    await choose('theme','default');
    assert.deepEqual(await page.evaluate(()=>[g.theme,g.getMode(),g.language,g.WPM]),['default','fast','french',40]);
    assert.ok(await page.locator('#wpm-container').isVisible());
    assert.equal(await page.locator('#lantern-book').isVisible(),false);
    await page.locator('#hidden-input').focus();await page.keyboard.insertText((await readFlow())[0].text);
    assert.equal(await page.evaluate(()=>g.score),1);
    await choose('theme','koi-rush');
    await page.waitForFunction(()=>g.language==='spanish' && g.words.length>0 && !g.pause);
    assert.deepEqual(await page.evaluate(()=>[g.koi.streak,g.getMode(),g.language]),[0,'precision','spanish']);
    assert.deepEqual(errors,[]);assert.deepEqual(ranked,[]);
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});