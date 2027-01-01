import { Festival } from './lantern.js';
import { giftSheet, gallery, festivalPanel, lanterns, slotSheet } from './koi-festival-art.js';
import { JACKPOT_START_BANK, JackpotSlots, JackpotState } from './jackpot.js';
import { JackpotCabinet, createJackpotGallery, jackpotLayout, jackpotMarquee } from './jackpot-slots.js';
import { JackpotTable } from './jackpot-table.js';
import { INITIAL_JACKPOT_TABLE } from './jackpot-init.js';
import { JackpotStage } from './jackpot-stage.js';
import { krConsolePlate, krGuide } from './jackpot-art.js';
import * as THREE from 'three';
import type { ThreeThemeContext, ThreeThemeRuntime, ThreeThemeResizeInfo } from './themes/types.js';
import { Wings, housings } from './koi-wings.js';
import { Wheel, Slots, PinBoard } from './koi-sides.js';
import { Panel } from './koi-panel.js';
import { PhysXPusherWorld } from './pusher-physx.js';
import { Gauge } from './koi-gauge.js';
import { DURATION, wordBand } from './koi-engine.js';
import { HEIGHT, KoiTable } from './koi-table.js';
import { Feedback } from './koi-feedback.js';
import { MedalBatch } from './koi-medals.js';
import { layout, scenery, blade, marquee, consolePlate, guide, type Art, type Frame } from './koi-art.js';

export async function loadArt():Promise<Art> {
  const [lake,tall,waves,sakura,prize] = await Promise.all(['lake','lake-tall','waves','sakura','prize'].map(async name=>{
    const image=new Image();image.src=`/koi/${name}.webp`;await image.decode();return image;
  }));
  await document.fonts.load('800 32px Inter');
  return {lake,tall,waves,sakura,prize};
}

export async function createKoiMachine(ctx:ThreeThemeContext,art:Art):Promise<ThreeThemeRuntime> {
  const world=await PhysXPusherWorld.create({dynamicCCD:'speculative'});
  const r=ctx.koi!;
  const group=new THREE.Group();group.renderOrder=-95;
  ctx.scene.add(group);
  const backdrop=new Panel(group,-90), motor=new Panel(group,-83), sign=new Panel(group,-54);
  const meter=new Panel(group,-53), prompt=new Panel(group,-52), counter=new Panel(group,-50);
  const fuse=new Panel(group,-51,'koi-fuse');
  // Dark veil behind the falling words: over the cabinet (-86) and its reels (-85), under the
  // pegboard pegs/coins (-84..-81), the win stamps (-57) and the active-word pill (-52/-53).
  const wordVeil=new Panel(group,-84.5,'koi-word-veil');
  const pusherParam=new URLSearchParams(location.search).get('pusher');
  const isLegacy=pusherParam==='3' || pusherParam==='4';
  if(!isLegacy && !r.jackpot){
    let store:Storage|undefined;
    try{store=window.localStorage;}catch{/* Storage blocked. */}
    r.jackpot=new JackpotState(store);
    r.pace.turbo=true;
    r.treasure=r.jackpot.loadCoins(JACKPOT_START_BANK);
  } else if(pusherParam==='4' && !r.festival){
    let store:Storage|undefined;
    try{store=window.localStorage;}catch{/* Storage blocked. */}
    r.festival=new Festival(store);
  }
  const jackpot=r.jackpot;
  const savedSnap=jackpot?.loadMachineSnapshot();
  if(jackpot && savedSnap)jackpot.restoreState(savedSnap,r);
  const festival=jackpot?undefined:r.festival;
  const sheet=festival?giftSheet():undefined;
  const album=sheet && festival?gallery(sheet,festival):undefined;
  const metal=jackpot?undefined:new MedalBatch(group,art.sakura,art.prize,sheet);
  const lamps=festival?new Panel(group,-86):undefined;
  let lastLamps='';
  const gauge=new Gauge(group);
  const effects=new Feedback(group,!!jackpot);
  const table=jackpot?undefined:new KoiTable(world,(x,value)=>{r.collect(value);effects.collect(x,value);});
  const jackpotTable=jackpot?new JackpotTable(world,(x,value)=>{r.collect(value);effects.collect(x,value);},savedSnap?.table ?? INITIAL_JACKPOT_TABLE):undefined;
  let saveTimer=0;
  const jackpotStage=jackpot?new JackpotStage(ctx.renderer):undefined;
  const activeTable=jackpotTable??table!;
  festival?.decorate(table!);
  const pin=jackpot?undefined:new PinBoard();
  const wheel=jackpot?new JackpotSlots():festival?new Slots():new Wheel();
  if(jackpot && savedSnap && wheel instanceof JackpotSlots && Array.isArray(savedSnap.reels) && savedSnap.reels.length===3){
    wheel.position=savedSnap.reels.map(v=>Number.isFinite(v)?((v%12)+12)%12:0);
  }
  const persistSession=()=>{
    if(!jackpot || !jackpotTable || !(wheel instanceof JackpotSlots))return;
    jackpot.saveMachineSnapshot(r,jackpotTable.snapshot(),[wheel.position[0],wheel.position[1],wheel.position[2]]);
  };
  const onVisibility=()=>{if(document.visibilityState==='hidden')persistSession();};
  if(jackpot){
    window.addEventListener('beforeunload',persistSession);
    window.addEventListener('pagehide',persistSession);
    document.addEventListener('visibilitychange',onVisibility);
  }
  const jackpotCab=jackpot?new JackpotCabinet(group):undefined;
    if(jackpotTable && jackpotCab && jackpotStage){
      jackpotTable.onWordMint=(m)=>{
        jackpotCab.launchWordCoin(m.x*frame.w,m.y*frame.h,m.tier);
      };
      jackpotTable.onJackpotDrop=(normX,val)=>jackpotCab.dropJackpotCoin(normX,val);
      jackpotTable.boardJackpotCount=()=>jackpotCab.jackpotFlyingCount;
    }
  const jackpotBook=jackpot && jackpotCab?createJackpotGallery(jackpotCab.sheet,jackpot,r):undefined;
  const wings=jackpot?undefined:new Wings(group,festival?slotSheet():undefined);
  const controls=(festival||jackpot)?document.createElement('div'):undefined;
  let tilt:HTMLButtonElement|undefined,hold:HTMLButtonElement|undefined,claw:HTMLButtonElement|undefined;
  let clawTimer=0,lastCards=-1;
  const release=()=>{activeTable.hold(false);hold?.classList.remove('active');};
  if(controls){
    controls.id='lantern-controls';
    const make=(id:string,label:string,icon:string,extra='')=>{
      const b=document.createElement('button');b.type='button';b.id=id;b.title=label;b.setAttribute('aria-label',label);
      b.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg>${extra}`;
      b.addEventListener('pointerdown',e=>e.preventDefault());return b;
    };
    tilt=make('lantern-tilt','Tilt table','<path d="M3 20h18M4 16 8 6h12l-4 10z"/><path d="M17 3v4m0 0-2-2m2 2 2-2"/>');
    hold=make('lantern-hold','Hold pusher','<path d="M8 5v14M16 5v14"/>');
    const pad=document.createElement('div');pad.className='lantern-pad';pad.append(tilt,hold);
    controls.append(pad);
    if(festival){
      claw=make('lantern-claw','Claw · 10 bank','<path d="M12 2v9M5 5h14M8 12v3a4 4 0 0 0 8 0v-3"/>','<span class="lantern-cards"><i></i><i></i><i></i></span>');
      controls.append(claw);
      claw.onclick=()=>{
        const kind=festival.claw(r);
        if(!kind)return;
        claw!.classList.remove('grab');void claw!.offsetWidth;claw!.classList.add('grab');
        window.clearTimeout(clawTimer);clawTimer=window.setTimeout(()=>claw?.classList.remove('grab'),520);
      };
    }
    document.getElementById('game')!.append(controls);
    tilt.onclick=()=>{if(activeTable.tilt()){effects.tilt();tilt!.classList.remove('pulse');void tilt!.offsetWidth;tilt!.classList.add('pulse');}};
    hold.addEventListener('pointerdown',()=>{activeTable.hold(true);hold!.classList.add('active');});
    for(const ev of ['pointerup','pointerleave','pointercancel'])hold.addEventListener(ev,release);
    window.addEventListener('blur',release);
  }
  const speed=document.getElementById('koi-wpm')!;
  const accessible=document.getElementById('koi-sprint')!;
  const result=document.getElementById('koi-result')!;
  let lastResult='';
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame:Frame,lastSign='',lastCount='',lastHint='',resolution=1;
  let lastPace='';
  function syncPace() {
    const p=r.pace,seconds=Math.floor(p.elapsed/1000);
    const message=r.receipt?.text??jackpot?.notice??festival?.notice??'';
    const stamp=`${p.wpm}:${p.tier}:${seconds}:${message}`;
    if(stamp===lastPace)return;
    lastPace=stamp;
    speed.textContent=String(p.wpm);
    accessible.setAttribute('aria-valuenow',String(seconds));
    accessible.setAttribute('aria-valuetext',`${seconds} of 15 seconds at ${p.wpm} WPM`);
    if(message!==lastResult){lastResult=message;result.textContent=message;}
  }
  function sync(dt=0) {
    const {w,h,cx,unit,near,deck,back,front,magnify,y,narrow}=frame;
    if(festival && lamps){
      const lampKey=`${w}:${h}:${festival.album}:${!!festival.tide}:${resolution}`;
      if(lastLamps!==lampKey){
        lastLamps=lampKey;
        if(narrow)lamps.place(0,0,0,0);
        else {
          const width=near*.87,height=h*.19;
          lamps.draw(width,height,resolution,(c,w,h)=>lanterns(c,w,h,festival));
          lamps.place(cx,back-height*.63,width,height);
        }
      }
    }
    if(table){
      const mh=unit*.84*HEIGHT*magnify(table.face);
      motor.place(cx,y(table.face)-mh/2,near*magnify(table.face),mh);
    } else {
      motor.place(0,0,0,0);
    }
    const jRect=jackpot?jackpotLayout(frame):undefined;
    const sw=jRect?Math.min(jRect.cabW*.92,680):near*(festival?.94:.77);
    const sh=jRect?jRect.marqueeH:(deck-back)*.89;
    const signTop=jRect?jRect.marqueeY:back-unit*.49;
    if(jackpot && jackpotCab && wheel instanceof JackpotSlots){
      jackpotCab.sync(dt,wheel,r,motion.matches);
    } else if(wings && pin && !(wheel instanceof JackpotSlots)){
      wings.sync(frame,wheel,pin,r,motion.matches);
    }
    if(claw && festival){
      const disabled=r.treasure<10;
      if(claw.disabled!==disabled)claw.disabled=disabled;
      if(lastCards!==festival.cards){
        lastCards=festival.cards;
        controls!.querySelectorAll<HTMLElement>('.lantern-cards i').forEach((el,i)=>el.classList.toggle('on',!!(festival.cards&(1<<i))));
      }
    }
    syncPace();
    if(jackpot && wheel instanceof JackpotSlots){
      const jKey=`${jackpot.revision}:${jackpot.showerQueue}:${wheel.busy}:${wheel.result}:${wheel.lastMult}:${Math.floor(r.pace.progressMs/100)}:${Math.round(r.pace.boost*10)}:${r.pace.average||r.pace.wpm}:${!!r.warning}:${r.lastCost}:${r.receipt?.text??''}:${r.pending}:${wheel.winFlash>0.05?1:0}`;
      if(jKey!==lastSign){
        jackpotBook?.update();
        sign.draw(sw,sh,resolution,(c,w,h)=>jackpotMarquee(c,w,h,r,wheel));
        sign.place(cx,signTop+sh/2,sw,sh);
        lastSign=jKey;
      }
    } else {
      const fKey=festival?`${festival.album}:${festival.revision}:${festival.stage}:${festival.progress}:${festival.charge}:${festival.next}:${festival.notice}:${Math.ceil(festival.left/1000)}:${Math.ceil(festival.tide/1000)}`:'';
      const key=`${fKey}:${r.streak%15}:${r.litGems}:${!!r.rush}:${!!r.warning}:${r.lastCost}:${r.dirty}:${r.receipt?.text??''}:${r.pending}`;
      if (key!==lastSign) {
        album?.update();
        sign.draw(sw,sh,resolution,(c,w,h)=>festival && sheet && !r.warning && !r.receipt
          ? festivalPanel(c,w,h,festival,sheet) : marquee(c,w,h,art,r));
        sign.place(cx,signTop+sh/2,sw,sh);
        lastSign=key;
      }
    }
    const pct=jackpot?(r.dirty?0:Math.min(1,r.pace.progressMs/15000)):(r.rush>0?r.rush/DURATION:r.charge);
    meter.place(cx,signTop+sh*.924,pct*sw,Math.max(2,sh*.055));
    const stamp=`${r.words}:${r.streak}:${r.treasure}`;
    if (stamp!==lastCount) {
      const cw=jackpot?Math.min(near*.52,w*(narrow?.9:.42)):near*(narrow?.96:.63);
      const ch=jackpot?Math.min(h*.075,cw*.18):Math.min((h-front)*.91,cw*.24);
      counter.draw(cw,ch,resolution,(c,w,h)=>jackpot?krConsolePlate(c,w,h,r):consolePlate(c,w,h,r));
      counter.place(cx,jackpot?h-ch*.56:front+(h-front)*.5,cw,ch);
      lastCount=stamp;
    }
    const f=r.focus;
    const ph=Math.min(h*(jackpot?.088:.062),f.height*h*1.32,w*(jackpot?.125:.105));
    const pw=Math.min((narrow?.85:.57)*w,Math.max(f.width*w+2.5*ph,Math.min(w*(narrow?.71:.29),h*.51)));
    gauge.place(f.x*w,f.y*h,pw,ph,r,dt,motion.matches);
    const state=`${pw}:${r.dirty}:${!!r.warning}:${r.lastCost}:${r.value(r.tier)}`;
    if (state!==lastHint) {
      prompt.draw(pw,ph,resolution,(c,w,h)=>jackpot?krGuide(c,w,h,r):guide(c,w,h,art,r));
      lastHint=state;
    }
    prompt.place(f.x*w,f.y*h,pw,ph);
    const left=r.pace.fuse;
    fuse.place(f.x*w,f.y*h+ph*.43,left<1 ? pw*.78*left : 0,Math.max(2,ph*.055));
    if(metal && table)metal.update(table,motion.matches);
    if(jackpotStage && jackpotTable && wheel instanceof JackpotSlots){
      if(jackpotCab){
        jackpotCab.syncTowerBar(dt,jackpotTable.towerLocks,jackpotTable.hasMegaTower,motion.matches);
        jackpotCab.updateFlying(
          dt,
          (wx,wz,tier,vx,isJackpot,value,slot)=>{
            if(slot===jackpotCab.activeChaserIdx && jackpotCab.canLockTowerLetter){
              const res=jackpotTable.lockTowerLetter(slot);
              if(res!=='ignored'){
                jackpotCab.notifyTowerGate(slot,res,jackpotTable.towerLocks);
                effects.towerLetter(slot,res==='complete');
              }
            }
            if(isJackpot)jackpotTable.spawnChuteCoin(wx,wz,value,vx);
            else jackpotTable.spawnWordCoin(wx,wz,tier,vx);
          },
          row=>{effects.pegHit(row);},
        );
      }
      jackpotStage.sync(dt,jackpotTable,wheel,motion.matches,ev=>effects.coinEvent(ev));
    }
  }
  // Minimalist-style dark veil behind the falling words: it dims the cabinet glass + reels that
  // sit right behind the text, then fades out over the top of the 3D pusher so the lower rows
  // keep their contrast down to the mid-screen miss line.
  function syncWordVeil() {
    if(!jackpot||!frame){ wordVeil.place(0,0,0,0); return; }
    const {w,h,cx}=frame, jr=jackpotLayout(frame), band=wordBand(w/Math.max(1,h),true);
    const top=Math.min(jr.winTop,(band.top-.012)*h);
    const bottom=Math.min(h,(band.bottom+.075)*h);
    const vw=jr.cabW, vh=Math.max(1,bottom-top);
    const glass=Math.max(0,Math.min(1,(jr.winBottom-top)/vh));
    const miss=Math.max(glass,Math.min(1,(band.bottom*h-top)/vh));
    wordVeil.draw(vw,vh,resolution,(c,pw,ph)=>{
      const g=c.createLinearGradient(0,0,0,ph), ink='2,4,8';
      g.addColorStop(0,`rgba(${ink},.64)`);
      g.addColorStop(glass,`rgba(${ink},.64)`);
      g.addColorStop(miss,`rgba(${ink},.34)`);
      g.addColorStop(1,`rgba(${ink},0)`);
      c.fillStyle=g;
      c.beginPath();
      c.roundRect(3,0,pw-6,ph,Math.min(20,pw*.045,ph*.12));
      c.fill();
    });
    wordVeil.place(cx,(top+bottom)*.5,vw,vh);
  }
  function resize(s:ThreeThemeResizeInfo) {
    const {width:w,height:h}=s;
    frame=layout(w,h);
    effects.reset(r);
    resolution=Math.min(3,Math.max(1.5,s.pixelRatio));
    group.position.set(s.centerX-s.visibleWidth/2,s.centerY+s.visibleHeight/2,0);
    group.scale.set(s.visibleWidth/w,s.visibleHeight/h,1);
    const ratio=Math.min(1.5,s.pixelRatio*1.15,2560/Math.max(w,h));
    if(jackpot){
      backdrop.place(0,0,0,0);
      jackpotStage?.resize(frame);
      jackpotCab?.resize(frame,resolution);
      syncWordVeil();
    } else {
      backdrop.draw(w,h,ratio,c=>{scenery(c,frame,art);housings(c,frame,art);});
      backdrop.place(w/2,h/2,w,h);
      motor.draw(frame.near,frame.unit*.72,resolution,(c,w,h)=>blade(c,w,h,art));
      metal?.resize(frame);
      wordVeil.place(0,0,0,0);
    }
    meter.draw(32,8,1,(c,w,h)=>{c.fillStyle=jackpot?'#7df9ff':'#ffed87';c.fillRect(0,0,w,h);});
    fuse.draw(32,8,1,(c,w,h)=>{c.fillStyle=jackpot?'#b684ff':'#ffae48';c.fillRect(0,0,w,h);});
    lastSign=lastCount=lastHint='';
    sync();
  }
  return {
    resize,
    setVisible(value){
      document.body.classList.toggle('lantern-festival',value && !!festival);
      document.body.classList.toggle('koi-jackpot',value && !!jackpot);
      if(controls)controls.hidden=!value;
      group.visible=value;if(!value){effects.hide(r);release();}
    },
    resetEffects(){effects.reset(r);},
    renderUnderlay: jackpotStage ? (renderer:THREE.WebGLRenderer) => jackpotStage.render(renderer) : undefined,
    update(info) {
      const dt=Math.min(.067,info.deltaTime/1000);
      wheel.update(dt,r);
      pin?.update(dt,r);
      if(jackpotTable)jackpotTable.update(dt,r,frame.narrow);
      else table?.update(dt,r,frame);
      if(jackpot){
        saveTimer+=dt;
        if(saveTimer>=0.9){
          saveTimer=0;
          persistSession();
        }
      }
      effects.update(dt,frame,r,table,motion.matches,pin,wheel,jackpotTable?.built??0);
      sync(dt);
    },
    dispose(){
      window.removeEventListener('beforeunload',persistSession);
      window.removeEventListener('pagehide',persistSession);
      document.removeEventListener('visibilitychange',onVisibility);
      persistSession();
      window.clearTimeout(clawTimer);window.removeEventListener('blur',release);
      controls?.remove();lamps?.dispose();album?.dispose();jackpotBook?.dispose();jackpotCab?.dispose();jackpotStage?.dispose();
      document.body.classList.remove('lantern-festival','koi-jackpot');
      group.removeFromParent();
      for(const p of [backdrop,motor,sign,meter,prompt,fuse,counter,wordVeil])p.dispose();
      wings?.dispose();effects.dispose();metal?.dispose();table?.dispose();jackpotTable?.dispose();gauge.dispose();
    }
  };
}