import { Festival } from './lantern.js';
import { giftSheet, gallery, festivalPanel, lanterns, slotSheet } from './koi-festival-art.js';
import * as THREE from 'three';
import type { ThreeThemeContext, ThreeThemeRuntime, ThreeThemeResizeInfo } from './themes/types.js';
import { Wings, housings } from './koi-wings.js';
import { Wheel, Slots, PinBoard } from './koi-sides.js';
import { Panel } from './koi-panel.js';
import { PhysXPusherWorld } from './pusher-physx.js';
import { Gauge } from './koi-gauge.js';
import { DURATION } from './koi-engine.js';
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
  if(new URLSearchParams(location.search).get('pusher')==='4' && !r.festival){
    let store:Storage|undefined;
    try{store=window.localStorage;}catch{/* Storage blocked. */}
    r.festival=new Festival(store);
  }
  const festival=r.festival;
  const sheet=festival?giftSheet():undefined;
  const album=sheet && festival?gallery(sheet,festival,()=>r.treasure):undefined;
  const metal=new MedalBatch(group,art.sakura,art.prize,sheet);
  const lamps=festival?new Panel(group,-86):undefined;
  let lastLamps='';
  const gauge=new Gauge(group);
  const effects=new Feedback(group);
  const table=new KoiTable(world,(x,value)=>{r.collect(value);effects.collect(x,value);});
  festival?.decorate(table);
  const pin=new PinBoard(), wheel=festival?new Slots():new Wheel();
  const wings=new Wings(group,festival?slotSheet():undefined);
  const spin=festival?document.createElement('button'):undefined;
  if(spin && wheel instanceof Slots){
    spin.type='button';spin.id='lantern-spin';spin.setAttribute('aria-label','Spin the reels');
    spin.onpointerdown=e=>{e.preventDefault();e.stopPropagation();};
    spin.onclick=()=>{if(!festival?.auto)wheel.start(r);};
    document.getElementById('game')!.append(spin);
  }
  const controls=festival?document.createElement('div'):undefined;
  let tilt:HTMLButtonElement|undefined,hold:HTMLButtonElement|undefined,claw:HTMLButtonElement|undefined;
  let clawTimer=0,lastCards=-1;
  const release=()=>{table.hold(false);hold?.classList.remove('active');};
  if(controls){
    controls.id='lantern-controls';
    const make=(id:string,label:string,icon:string,extra='')=>{
      const b=document.createElement('button');b.type='button';b.id=id;b.title=label;b.setAttribute('aria-label',label);
      b.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg>${extra}`;
      b.addEventListener('pointerdown',e=>e.preventDefault());return b;
    };
    tilt=make('lantern-tilt','Tilt table','<path d="M3 20h18M4 16 8 6h12l-4 10z"/><path d="M17 3v4m0 0-2-2m2 2 2-2"/>');
    hold=make('lantern-hold','Hold pusher','<path d="M8 5v14M16 5v14"/>');
    claw=make('lantern-claw','Claw · 10 bank','<path d="M12 2v9M5 5h14M8 12v3a4 4 0 0 0 8 0v-3"/>','<span class="lantern-cards"><i></i><i></i><i></i></span>');
    const pad=document.createElement('div');pad.className='lantern-pad';pad.append(tilt,hold);
    controls.append(pad,claw);
    document.getElementById('game')!.append(controls);
    tilt.onclick=()=>{if(table.tilt()){tilt!.classList.remove('pulse');void tilt!.offsetWidth;tilt!.classList.add('pulse');}};
    hold.addEventListener('pointerdown',()=>{table.hold(true);hold!.classList.add('active');});
    for(const ev of ['pointerup','pointerleave','pointercancel'])hold.addEventListener(ev,release);
    window.addEventListener('blur',release);
    claw.onclick=()=>{
      const kind=festival!.claw(r);
      if(!kind)return;
      claw!.classList.remove('grab');void claw!.offsetWidth;claw!.classList.add('grab');
      window.clearTimeout(clawTimer);clawTimer=window.setTimeout(()=>claw?.classList.remove('grab'),520);
    };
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
    const message=r.receipt?.text??festival?.notice??'';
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
    const mh=unit*.84*HEIGHT*magnify(table.face);
    motor.place(cx,y(table.face)-mh/2,near*magnify(table.face),mh);
    const sw=near*(festival?.94:.77),sh=(deck-back)*.89,signTop=back-unit*.49;
    wings.sync(frame,wheel,pin,r,motion.matches);
    if(spin && festival){
      const disabled=festival.auto || wheel.busy || !r.spins;
      if(spin.disabled!==disabled)spin.disabled=disabled;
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
    const fKey=festival?`${festival.album}:${festival.revision}:${festival.chosen}:${festival.wishReady}:${festival.stage}:${festival.progress}:${festival.charge}:${festival.next}:${festival.notice}:${Math.ceil(festival.left/1000)}:${Math.ceil(festival.tide/1000)}`:'';
    const key=`${fKey}:${r.streak%15}:${r.litGems}:${!!r.rush}:${!!r.warning}:${r.lastCost}:${r.dirty}:${r.receipt?.text??''}:${r.pending}`;
    if (key!==lastSign) {
      album?.update();
      sign.draw(sw,sh,resolution,(c,w,h)=>festival && sheet && !r.warning && !r.receipt
        ? festivalPanel(c,w,h,festival,sheet) : marquee(c,w,h,art,r));
      sign.place(cx,signTop+sh/2,sw,sh);
      lastSign=key;
    }
    const pct=r.rush>0?r.rush/DURATION:r.charge;
    meter.place(cx,signTop+sh*.924,pct*sw,Math.max(2,sh*.055));
    const stamp=`${r.words}:${r.streak}:${r.treasure}`;
    if (stamp!==lastCount) {
      const cw=near*(narrow?.96:.63),ch=Math.min((h-front)*.91,cw*.24);
      counter.draw(cw,ch,resolution,(c,w,h)=>consolePlate(c,w,h,r));
      counter.place(cx,front+(h-front)*.5,cw,ch);
      lastCount=stamp;
    }
    const f=r.focus;
    const ph=Math.min(h*.062,f.height*h*1.3,w*.105);
    const pw=Math.min((narrow?.85:.57)*w,Math.max(f.width*w+2.5*ph,Math.min(w*(narrow?.71:.29),h*.51)));
    gauge.place(f.x*w,f.y*h,pw,ph,r,dt,motion.matches);
    const state=`${pw}:${r.dirty}:${!!r.warning}:${r.lastCost}:${r.value(r.tier)}`;
    if (state!==lastHint) {
      prompt.draw(pw,ph,resolution,(c,w,h)=>guide(c,w,h,art,r));
      lastHint=state;
    }
    prompt.place(f.x*w,f.y*h,pw,ph);
    const left=r.pace.fuse;
    fuse.place(f.x*w,f.y*h+ph*.43,left<1 ? pw*.78*left : 0,Math.max(2,ph*.055));
    metal.update(table,motion.matches);
  }
  function resize(s:ThreeThemeResizeInfo) {
    const {width:w,height:h}=s;
    frame=layout(w,h);
    if(spin){
      const {wingX,wingY,size}=frame;
      Object.assign(spin.style,{left:`${wingX-size/2}px`,top:`${wingY-size/2}px`,width:`${size}px`,height:`${size*1.1}px`});
    }
    effects.reset(r);
    resolution=Math.min(3,Math.max(1.5,s.pixelRatio));
    group.position.set(s.centerX-s.visibleWidth/2,s.centerY+s.visibleHeight/2,0);
    group.scale.set(s.visibleWidth/w,s.visibleHeight/h,1);
    const ratio=Math.min(1.65,s.pixelRatio*1.25,2880/Math.max(w,h));
    backdrop.draw(w,h,ratio,c=>{scenery(c,frame,art);housings(c,frame,art);});
    backdrop.place(w/2,h/2,w,h);
    motor.draw(frame.near,frame.unit*.72,resolution,(c,w,h)=>blade(c,w,h,art));
    meter.draw(32,8,1,(c,w,h)=>{c.fillStyle='#ffed87';c.fillRect(0,0,w,h);});
    fuse.draw(32,8,1,(c,w,h)=>{c.fillStyle='#ffae48';c.fillRect(0,0,w,h);});
    metal.resize(frame);
    lastSign=lastCount=lastHint='';
    sync();
  }
  return {
    resize,
    setVisible(value){document.body.classList.toggle('lantern-festival',value && !!festival);group.visible=value;if(!value){effects.hide(r);release();}},
    resetEffects(){effects.reset(r);},
    update(info) {
      const dt=Math.min(.067,info.deltaTime/1000);
      wheel.update(dt,r);
      pin.update(dt,r);
      table.update(dt,r,frame);
      effects.update(dt,frame,r,table,motion.matches,pin,wheel);
      sync(dt);
    },
    dispose(){
      window.clearTimeout(clawTimer);window.removeEventListener('blur',release);
      controls?.remove();spin?.remove();lamps?.dispose();album?.dispose();document.body.classList.remove('lantern-festival','lantern-dark');
      group.removeFromParent();
      for(const p of [backdrop,motor,sign,meter,prompt,fuse,counter])p.dispose();
      wings.dispose();effects.dispose();metal.dispose();table.dispose();gauge.dispose();
    }
  };
}