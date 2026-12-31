import * as THREE from 'three';
import type { PinBoard, Wheel } from './koi-sides.js';
import type { KoiRun } from './koi-engine.js';
import type { Frame } from './koi-art.js';
import type { KoiTable } from './koi-table.js';
import { Panel } from './koi-panel.js';

// A handful of short, inharmonic impacts. Never create an audio context
// before an explicit player gesture, even if a game is already in progress.
function storedPct(key:string,fallback:number){
  try{
    const raw=localStorage.getItem(key);
    if(raw===null)return fallback;
    const v=Number(raw);
    return Number.isFinite(v)?Math.min(1,Math.max(0,v/100)):fallback;
  }catch{return fallback;}
}
class Chimes {
  private context?:AudioContext;
  private voices=0;
  private toggle=document.getElementById('koi-sound')!;
  private sfx=storedPct('kr_lantern_sfx',.7);
  private onClick=(event:MouseEvent)=>{
    if (!event.isTrusted) return;
    if (this.context) {this.off(); return;}
    this.context=new AudioContext();
    void this.context.resume();
    this.toggle.setAttribute('aria-pressed','true');
    this.hit(1120,.1,.036);
  };
  private onPrefs=(event:Event)=>{
    const detail=(event as CustomEvent<{sfx?:number}>).detail;
    if(typeof detail?.sfx==='number')this.sfx=Math.min(1,Math.max(0,detail.sfx));
  };
  constructor(){
    this.toggle.addEventListener('click',this.onClick);
    window.addEventListener('kr-lantern-audio',this.onPrefs);
  }
  off(){
    this.toggle.setAttribute('aria-pressed','false');
    if(this.context)void this.context.close();
    this.context=undefined;this.voices=0;
  }
  hit(hz:number,duration:number,level:number){
    const ctx=this.context;
    if(!ctx || this.voices>=10)return;
    const scaled=level*this.sfx;
    if(scaled<=.00001)return;
    const now=ctx.currentTime;
    for (const ratio of [1,2.38]) {
      const osc=ctx.createOscillator(),gain=ctx.createGain();
      osc.frequency.setValueAtTime(hz*ratio,now);
      osc.frequency.exponentialRampToValueAtTime(hz*ratio*.94,now+duration);
      gain.gain.setValueAtTime(0,now);
      gain.gain.linearRampToValueAtTime(scaled/ratio,now+.002);
      gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
      osc.connect(gain);gain.connect(ctx.destination);
      this.voices++;
      osc.onended=()=>{osc.disconnect();gain.disconnect();if(this.context===ctx)this.voices--;};
      osc.start(now);osc.stop(now+duration+.01);
    }
  }
  dispose(){this.off();this.toggle.removeEventListener('click',this.onClick);window.removeEventListener('kr-lantern-audio',this.onPrefs);}
}

export class Feedback {
  private audio=new Chimes();
  private stamps:{id:number;label:Panel}[]=[];
  private time=0;
  private lastHit=0;
  private lastKey=0;
  private lastReward=0;
  private lastMiss=0;
  private bumps=0;
  private clicks=0;
  private built=0;
  private slotWins=0;
  private slotBigWins=0;
  private slotMisses=0;
  constructor(group:THREE.Group) {
    for(let i=0;i<4;i++)this.stamps.push({id:0,label:new Panel(group,-57,'koi-imprint')});
    this.clear();
  }
  collect(x:number,value:number) {
    if(this.time>this.lastHit+.06 || value===25){
      this.lastHit=this.time;this.audio.hit(value===25?2030:1080+value*130+x*19,value===25?.32:.128,.033);
    }
  }
  private clear(){for(const s of this.stamps)s.label.place(0,0,0,0);}
  reset(r:KoiRun) {
    this.clear();this.lastKey=r.keyId;this.lastReward=r.successId;this.lastMiss=r.missId;
  }
  hide(r:KoiRun){this.reset(r);this.audio.off();}
  update(dt:number,l:Frame,r:KoiRun,board:KoiTable|undefined,reduced:boolean,pin:PinBoard|undefined,wheel:Pick<Wheel,'bounces'> & {winId?:number;bigWinId?:number;missId?:number},builtCount?:number) {
    this.time+=dt;
    if(r.missId!==this.lastMiss){this.lastMiss=r.missId;this.audio.hit(113,.066,.025);}
    if(r.successId!==this.lastReward){this.lastReward=r.successId;this.audio.hit(700+r.streak%5*61,.115,.033);}
    else if(this.lastKey!==r.keyId)this.audio.hit(366+115*r.charge,.046,.017);
    this.lastKey=r.keyId;
    if(pin && this.bumps!==pin.bumps){this.bumps=pin.bumps;this.audio.hit(830,.09,.024);}
    if(this.clicks!==wheel.bounces){this.clicks=wheel.bounces;this.audio.hit(1730,.038,.019);}
    if(wheel.bigWinId!==undefined && this.slotBigWins!==wheel.bigWinId){
      this.slotBigWins=wheel.bigWinId;this.slotWins=wheel.winId??this.slotWins;
      this.audio.hit(523,.18,.04);this.audio.hit(784,.24,.036);this.audio.hit(1046,.34,.032);
    } else if(wheel.winId!==undefined && this.slotWins!==wheel.winId){
      this.slotWins=wheel.winId;this.audio.hit(660,.14,.03);this.audio.hit(990,.2,.028);
    } else if(wheel.missId!==undefined && this.slotMisses!==wheel.missId){
      this.slotMisses=wheel.missId;this.audio.hit(190,.12,.018);
    }
    const built=builtCount??board?.built??0;
    if(this.built!==built){this.built=built;this.audio.hit(510,.19,.04);}
    this.clear();
    if(reduced || !board)return;
    for(const c of board.disks) {
      if(!c.origin || !c.word || c.age>=.185)continue;
      const s=this.stamps[c.id%this.stamps.length];
      const w=c.origin.width*l.w,h=c.origin.height*l.h;
      if(s.id!==c.id) {
        s.id=c.id;
        s.label.draw(w,h*1.35,2,(pen,width,height)=>{
          pen.font=`700 ${h}px Roboto, sans-serif`;pen.textAlign='center';pen.textBaseline='middle';
          pen.lineJoin='round';pen.lineWidth=h*.09;pen.strokeStyle='#321803';pen.fillStyle='#ffebae';
          pen.strokeText(c.word!,width/2,height/2,width);pen.fillText(c.word!,width/2,height/2,width);
        });
      }
      const t=1-c.age/.185;
      s.label.place(l.x(c.x,c.z),l.y(c.z)-c.y*l.unit*.84*l.magnify(c.z),w*t*t,h*1.35*t);
    }
  }
  dispose(){for(const s of this.stamps)s.label.dispose();this.audio.dispose();}
}
