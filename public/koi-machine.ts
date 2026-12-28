import * as THREE from 'three';
import type { ThreeThemeContext, ThreeThemeRuntime, ThreeThemeResizeInfo } from './themes/types.js';
import { Wings, housings } from './koi-wings.js';
import { Wheel, PinBoard } from './koi-sides.js';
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
  const metal=new MedalBatch(group,art.sakura,art.prize);
  const gauge=new Gauge(group);
  const effects=new Feedback(group);
  const table=new KoiTable(world,(x,value)=>{r.collect(value);effects.collect(x,value);});
  const pin=new PinBoard(), wheel=new Wheel();
  const wings=new Wings(group);
  const speed=document.getElementById('koi-wpm')!;
  const accessible=document.getElementById('koi-sprint')!;
  const result=document.getElementById('koi-result')!;
  let lastResult='';
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame:Frame,lastSign='',lastCount='',lastHint='',resolution=1;
  let lastPace='';
  function syncPace() {
    const p=r.pace,seconds=Math.floor(p.elapsed/1000);
    const message=r.receipt?.text??'';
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
    const mh=unit*.84*HEIGHT*magnify(table.face);
    motor.place(cx,y(table.face)-mh/2,near*magnify(table.face),mh);
    const sw=near*.77,sh=(deck-back)*.89,signTop=back-unit*.49;
    wings.sync(frame,wheel,pin,r,motion.matches);
    syncPace();
    const key=`${r.streak%15}:${r.litGems}:${!!r.rush}:${!!r.warning}:${r.lastCost}:${r.dirty}:${r.receipt?.text??''}:${r.pending}`;
    if (key!==lastSign) {
      sign.draw(sw,sh,resolution,(c,w,h)=>marquee(c,w,h,art,r));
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
    setVisible(value){group.visible=value;if(!value)effects.hide(r);},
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
      group.removeFromParent();
      for(const p of [backdrop,motor,sign,meter,prompt,fuse,counter])p.dispose();
      wings.dispose();effects.dispose();metal.dispose();table.dispose();gauge.dispose();
    }
  };
}
