// Same controlled word stream, one fresh game and browser context per cabinet.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const base=process.env.KR_TEST_URL||'http://127.0.0.1:3000';
assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
(async()=>{
  const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',headless:true,
    args:['--no-sandbox','--ignore-gpu-blocklist','--enable-gpu','--use-angle=gl']});
  const report={browser:browser.version(),fixture:'Local, separate fresh boards. 12 clean four-letter words plus spaces over 9 s at 80 WPM, one key every 150 ms. Runtime CPU includes native readback, not GPU time. Game CPU includes renderer submission, not key callbacks.',runs:[]};
  try {
    for (const [i,name] of ['pusher-native-runtime','pusher-deluxe-runtime','koi-table'].entries()) {
      const page=await browser.newPage({viewport:{width:1440,height:900}, deviceScaleFactor:1});
      const errors=[];
      page.on('pageerror',e=>errors.push(String(e)));
      await page.addInitScript(()=>{
        localStorage.setItem('WPM','80');
        window.samples={frame:[],simulation:[],game:[]};
        let seed=319;
        Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
      });
      await page.route('**/game.js', async route=>{
        const response=await route.fetch();
        const body=(await response.text()).replace('const safeResume = () => {','window.g=game;const safeResume = () => {')
          // Build identical words before Game computes widths, tier and speed.
          .replace('const wordText = entry.text;', "const wordText = 'lake '; entry.sourceIndex = 0; entry.baseText = 'lake';")
          .replace('this._boundAnimate = this.animate.bind(this);',`this._boundAnimate = t => {
             const start=performance.now();this.animate(t);
             if(window.measuring)window.samples.game.push(performance.now()-start);
          };`);
        assert.ok(body.includes('samples.game') && body.includes("const wordText = 'lake ';"));
        await route.fulfill({response,body});
      });
      await page.route('**/'+name+'.js', async route=>{
        const response=await route.fetch();
        const body=(await response.text()).replace(/constructor\([^)]*\)\s*\{/,`$&
          const original=this.update.bind(this);window.table=this;
          this.update=(...args)=>{const start=performance.now();original(...args);
            if(window.measuring)window.samples.simulation.push(performance.now()-start);};`);
        await route.fulfill({response,body});
      });
      const cabinet=process.env.KR_FESTIVAL==='1' && i===2?4:i+1;
      await page.goto(base+'/?pusher='+cabinet);
      await page.waitForFunction(()=>window.g?.words.length && window.table,null,{timeout:15000});
      await page.waitForTimeout(1400);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const metrics=await page.evaluate(async()=>{
        const gl=g.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
        const gpu=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
        const start=performance.now();let last,index=0;
        window.measuring=true;
        await new Promise((resolve,reject)=>{
          function frame(now){
            if(last!==undefined)samples.frame.push(now-last);last=now;
            if(index<60 && now-start>=index*150) {
              const w=g.words[0];
              if(w.originalText!=='lake ' || w.pusherTier!=='common' || w.currentIndex!==index%5)
                return reject(Error(`Unexpected word or key at ${index}`));
              const key='lake '[index%5];
              window.dispatchEvent(new KeyboardEvent('keydown',{key}));
              index++;
            }
            if(now-start<9000)requestAnimationFrame(frame);else resolve();
          }
          requestAnimationFrame(frame);
        });
        window.measuring=false;
        const stats=v=>{
          v.sort((a,b)=>a-b);
          return {samples:v.length,mean:v.reduce((a,b)=>a+b,0)/v.length,p95:v[Math.floor(v.length*.95)]};
        };
        return {theme:g.theme,gpu,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,score:g.score,
          wpm:g.theme==='koi-rush'?g.koi.pace.wpm:g.WPM,
          frameMs:stats(samples.frame),simulationMs:stats(samples.simulation),gameMs:stats(samples.game),
          canvases:document.querySelectorAll('#game canvas').length,
          finalBodies:table.disks?.length??table.snapshot().coins};
      });
      assert.deepEqual(errors,[]);assert.equal(metrics.score,12);assert.ok(metrics.simulationMs.samples>0 && metrics.gameMs.samples>0);
      report.runs.push({cabinet,...metrics});await page.close();
    }
  } finally {await browser.close();}
  const result=JSON.stringify(report,null,2);
  if(process.env.KR_REPORT)require('node:fs').writeFileSync(process.env.KR_REPORT,result+'\n');
  console.log(result);
})().catch(err=>{console.error(err);process.exitCode=1;});
