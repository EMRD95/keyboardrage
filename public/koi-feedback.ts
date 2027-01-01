import * as THREE from 'three';
import type { PinBoard, Wheel } from './koi-sides.js';
import type { KoiRun } from './koi-engine.js';
import type { Frame } from './koi-art.js';
import type { KoiTable } from './koi-table.js';
import type { CoinEvent } from './jackpot-table.js';
import { Panel } from './koi-panel.js';

function storedPct(key:string,fallback:number){
  try{
    const raw=localStorage.getItem(key);
    if(raw===null)return fallback;
    const v=Number(raw);
    return Number.isFinite(v)?Math.min(1,Math.max(0,v/100)):fallback;
  }catch{return fallback;}
}

// Synthesized Web Audio arcade SFX (0 external assets, master compressor + voice cap).
// Auto-unlocks cleanly on the player's very first keypress or pointer gesture when autoEnable is true.
class Chimes {
  private context?:AudioContext;
  private bus?:DynamicsCompressorNode;
  private noise?:AudioBuffer;
  private voices=0;
  private enabled=false;
  private toggle=document.getElementById('koi-sound')!;
  private sfx=storedPct('kr_lantern_sfx',.7);

  private ensureContext=()=>{
    if(!this.enabled)return undefined;
    if(!this.context){
      try{
        this.context=new AudioContext();
        // Gentle master limiter keeps single coins loud & crisp on laptop speakers
        // while preventing clipping during 76-coin jackpot showers!
        const comp=this.context.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-14,this.context.currentTime);
        comp.knee.setValueAtTime(12,this.context.currentTime);
        comp.ratio.setValueAtTime(6,this.context.currentTime);
        comp.attack.setValueAtTime(.003,this.context.currentTime);
        comp.release.setValueAtTime(.14,this.context.currentTime);
        comp.connect(this.context.destination);
        this.bus=comp;
        this.noise=this.makeNoise(this.context);
      }catch{return undefined;}
    }
    if(this.context.state==='suspended')void this.context.resume().catch(()=>{});
    return this.context;
  };
  private out(){return this.bus??this.context!.destination;}
  private onGesture=(event:Event)=>{
    if(!event.isTrusted || !this.enabled)return;
    if(event.target && this.toggle.contains(event.target as Node))return;
    this.ensureContext();
  };
  private onClick=(event:MouseEvent)=>{
    if(!event.isTrusted)return;
    if(this.enabled){this.off();return;}
    this.enabled=true;
    this.toggle.setAttribute('aria-pressed','true');
    const ctx=this.ensureContext();
    if(ctx)this.coinBounce(1650,.14,.065);
  };
  private onPrefs=(event:Event)=>{
    const detail=(event as CustomEvent<{sfx?:number}>).detail;
    if(typeof detail?.sfx==='number')this.sfx=Math.min(1,Math.max(0,detail.sfx));
  };
  constructor(autoEnable=false){
    this.enabled=autoEnable;
    this.toggle.setAttribute('aria-pressed',autoEnable?'true':'false');
    this.toggle.addEventListener('click',this.onClick);
    window.addEventListener('kr-lantern-audio',this.onPrefs);
    if(autoEnable){
      window.addEventListener('pointerdown',this.onGesture,{passive:true});
      window.addEventListener('keydown',this.onGesture,{passive:true});
    }
  }
  private makeNoise(ctx:AudioContext){
    const len=Math.floor(ctx.sampleRate*.18);
    const buf=ctx.createBuffer(1,len,ctx.sampleRate);
    const d=buf.getChannelData(0);
    for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
    return buf;
  }
  off(){
    this.enabled=false;
    this.toggle.setAttribute('aria-pressed','false');
    if(this.context)void this.context.close();
    this.context=undefined;this.bus=undefined;this.noise=undefined;this.voices=0;
  }
  private canPlay(){
    return this.enabled && !!this.context && this.context.state==='running' && this.voices<26 && this.sfx>.001;
  }
  // Classic two-partial metallic impact.
  hit(hz:number,duration:number,level:number,delay=0){
    if(!this.canPlay())return;
    const ctx=this.context!,scaled=level*this.sfx,now=ctx.currentTime+delay;
    for(const ratio of [1,2.38]){
      const osc=ctx.createOscillator(),gain=ctx.createGain();
      osc.frequency.setValueAtTime(hz*ratio,now);
      osc.frequency.exponentialRampToValueAtTime(hz*ratio*.95,now+duration);
      gain.gain.setValueAtTime(0,now);
      gain.gain.linearRampToValueAtTime(scaled/ratio,now+.002);
      gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
      osc.connect(gain);gain.connect(this.out());
      this.voices++;
      osc.onended=()=>{osc.disconnect();gain.disconnect();if(this.context===ctx)this.voices--;};
      osc.start(now);osc.stop(now+duration+.015);
    }
  }
  // Realistic falling metal coin: crisp clack transient + 4 inharmonic bronze/brass ring partials.
  coin(hz:number,duration:number,level:number,delay=0){
    if(!this.canPlay())return;
    const ctx=this.context!,scaled=level*this.sfx,now=ctx.currentTime+delay;
    const jit=.87+Math.random()*.26;
    const partials:readonly [number,number][]=[[1,1],[2.13,.56],[3.37,.32],[4.92,.18]];
    for(const [ratio,amp] of partials){
      if(this.voices>=30)break;
      const osc=ctx.createOscillator(),gain=ctx.createGain();
      osc.type='sine';
      osc.frequency.setValueAtTime(hz*jit*ratio,now);
      osc.frequency.exponentialRampToValueAtTime(hz*jit*ratio*.992,now+duration);
      gain.gain.setValueAtTime(0,now);
      gain.gain.linearRampToValueAtTime(scaled*amp,now+.0012);
      gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
      osc.connect(gain);gain.connect(this.out());
      this.voices++;
      osc.onended=()=>{osc.disconnect();gain.disconnect();if(this.context===ctx)this.voices--;};
      osc.start(now);osc.stop(now+duration+.01);
    }
    this.noiseBurst(5200+Math.random()*2200,3.2,.010,level*.52,delay,'highpass');
  }
  // Primary metallic hit followed by a quick quieter secondary bounce like a real arcade token!
  coinBounce(hz:number,duration:number,level:number){
    this.coin(hz,duration,level,0);
    this.coin(hz*1.08,duration*.65,level*.46,.032+Math.random()*.022);
  }
  // Crisp filtered noise burst (keycap click / reel ratchet / cabinet thump).
  noiseBurst(filterHz:number,q:number,duration:number,level:number,delay=0,type:BiquadFilterType='bandpass'){
    if(!this.canPlay() || !this.noise)return;
    const ctx=this.context!,scaled=level*this.sfx,now=ctx.currentTime+delay;
    const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    src.buffer=this.noise;
    filter.type=type;filter.frequency.setValueAtTime(filterHz,now);filter.Q.setValueAtTime(q,now);
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(scaled,now+.001);
    gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    src.connect(filter);filter.connect(gain);gain.connect(this.out());
    this.voices++;
    src.onended=()=>{src.disconnect();filter.disconnect();gain.disconnect();if(this.context===ctx)this.voices--;};
    src.start(now,Math.random()*.1);src.stop(now+duration+.01);
  }
  // Warm bright bell tone for slot chimes & fanfares.
  tone(hz:number,duration:number,level:number,delay=0,type:OscillatorType='triangle'){
    if(!this.canPlay())return;
    const ctx=this.context!,scaled=level*this.sfx,now=ctx.currentTime+delay;
    const osc=ctx.createOscillator(),gain=ctx.createGain();
    osc.type=type;
    osc.frequency.setValueAtTime(hz,now);
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(scaled,now+.006);
    gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    osc.connect(gain);gain.connect(this.out());
    this.voices++;
    osc.onended=()=>{osc.disconnect();gain.disconnect();if(this.context===ctx)this.voices--;};
    osc.start(now);osc.stop(now+duration+.02);
  }
  // Frequency-swept synth for authentic electric reel spin-up whir!
  sweep(startHz:number,endHz:number,duration:number,level:number,delay=0,type:OscillatorType='sawtooth'){
    if(!this.canPlay())return;
    const ctx=this.context!,scaled=level*this.sfx,now=ctx.currentTime+delay;
    const osc=ctx.createOscillator(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    osc.type=type;
    osc.frequency.setValueAtTime(startHz,now);
    osc.frequency.exponentialRampToValueAtTime(endHz,now+duration);
    filter.type='lowpass';filter.frequency.setValueAtTime(1400,now);
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(scaled,now+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    osc.connect(filter);filter.connect(gain);gain.connect(this.out());
    this.voices++;
    osc.onended=()=>{osc.disconnect();filter.disconnect();gain.disconnect();if(this.context===ctx)this.voices--;};
    osc.start(now);osc.stop(now+duration+.02);
  }
  keyClick(charge:number){
    this.noiseBurst(2600+charge*600,2.4,.022,.038);
    this.tone(185+charge*50,.028,.014,0,'sine');
  }
  reelStart(){
    // Classic mechanical pull + electric whir launch.
    this.noiseBurst(750,1.6,.09,.085,0,'lowpass');
    this.sweep(170,560,.20,.055,0,'sawtooth');
    this.hit(280,.10,.05);
  }
  reelTick(stopped:number){
    // Unmistakable spinning slot drum ratchet click + faint motor pulse!
    this.noiseBurst(1900+stopped*360,3.2,.020,.068);
    this.tone(145+stopped*28,.026,.024,0,'square');
  }
  reelLock(stage:number){
    // Heavy tactile solenoid clunk + rising metallic latch pitch building suspense across reels 1->2->3!
    const base=[380,490,640][Math.min(2,stage)];
    this.noiseBurst(950,2.2,.048,.095);
    this.hit(base,.12,.072);
    this.tone(base*1.5,.09,.032,.01,'triangle');
  }
  tilt(){
    this.noiseBurst(150,.9,.13,.14,0,'lowpass');
    this.coinBounce(2100,.10,.048);
    this.coin(2780,.09,.036,.065);
  }
  winFanfare(big:boolean){
    if(big){
      const notes=[523.25,659.25,783.99,1046.5,1318.5];
      notes.forEach((n,i)=>{
        this.tone(n,.38,.075,i*.065,'triangle');
        this.coin(n*2,.22,.038,i*.065+.02);
      });
      this.tone(1568,.60,.058,.36,'sine');
      // Extra metallic coin-spill rattle kicking off the shower!
      for(let i=0;i<5;i++)this.coin(1900+Math.random()*900,.13,.046,.12+i*.055);
    } else {
      const notes=[587.33,739.99,880];
      notes.forEach((n,i)=>{
        this.tone(n,.28,.062,i*.06,'triangle');
        this.coin(n*2,.16,.032,i*.06+.015);
      });
      for(let i=0;i<3;i++)this.coin(1850+Math.random()*750,.11,.038,.09+i*.06);
    }
  }
  missSpin(){
    this.tone(262,.16,.050,0,'triangle');
    this.tone(196,.26,.046,.09,'triangle');
  }
  dispose(){
    this.off();
    this.toggle.removeEventListener('click',this.onClick);
    window.removeEventListener('kr-lantern-audio',this.onPrefs);
    window.removeEventListener('pointerdown',this.onGesture);
    window.removeEventListener('keydown',this.onGesture);
  }
}

export class Feedback {
  private audio:Chimes;
  private stamps:{id:number;label:Panel}[]=[];
  private time=0;
  private lastHit=0;
  private lastDrop=0;
  private lastChute=0;
  private lastLoss=0;
  private lastTick=0;
  private lastKey=0;
  private lastReward=0;
  private lastMiss=0;
  private bumps=0;
  private clicks=0;
  private built=0;
  private slotWins=0;
  private slotBigWins=0;
  private slotMisses=0;
  private wasSpinning=false;
  constructor(group:THREE.Group,autoEnableAudio=false) {
    this.audio=new Chimes(autoEnableAudio);
    for(let i=0;i<4;i++)this.stamps.push({id:0,label:new Panel(group,-57,'koi-imprint')});
    this.clear();
  }
  collect(x:number,value:number) {
    if(this.time>this.lastHit+.045 || value>=25){
      this.lastHit=this.time;
      if(value>=25){
        this.audio.coinBounce(1760,.36,.092);
        this.audio.tone(1046.5,.40,.068,.04,'triangle');
        this.audio.tone(1568,.44,.055,.09,'sine');
      } else {
        this.audio.coinBounce(1420+value*150+x*16,value>=5?.22:.14,.068);
      }
    }
  }
  towerLetter(slot:number,complete:boolean){
    const notes=[523.25,587.33,659.25,783.99,880.0];
    if(complete){
      notes.forEach((f,i)=>this.audio.tone(f*1.5,.24,.065,i*.055,'triangle'));
      this.audio.tone(130.81,.55,.075,0,'sine');
    } else {
      const f=notes[Math.max(0,Math.min(4,slot))]*2;
      this.audio.coinBounce(f,.14,.068);
    }
  }
  pegHit(row:number){
    if(this.time>this.lastDrop+.032){
      this.lastDrop=this.time;
      this.audio.coinBounce(1760+row*190+Math.random()*80,.065,.034);
    }
  }
  coinEvent(ev:CoinEvent){
    if(ev.kind==='tower'){
      if(this.time>this.lastDrop+.055){
        this.lastDrop=this.time;
        this.audio.coinBounce(1960+Math.random()*540,.18,.09);
        this.audio.tone(180,.10,.035,0,'triangle');
      }
    } else if(ev.kind==='towerCrack'){
      if(this.time>this.lastDrop+.08){
        this.lastDrop=this.time;
        this.audio.coinBounce(1420+Math.random()*280,.10,.048);
      }
    } else if(ev.kind==='chute'){
      if(this.time>this.lastChute+.038){
        this.lastChute=this.time;
        this.audio.coinBounce(2180+ev.value*65,.11,.064);
      }
    } else if(ev.kind==='drop'){
      if(this.time>this.lastDrop+.045){
        this.lastDrop=this.time;
        this.audio.coinBounce(1640+ev.value*55,.10,.054);
      }
    } else if(ev.kind==='loss'){
      if(this.time>this.lastLoss+.14){
        this.lastLoss=this.time;
        this.audio.tone(220,.07,.018,0,'sine');
      }
    }
  }
  tilt(){this.audio.tilt();}
  private clear(){for(const s of this.stamps)s.label.place(0,0,0,0);}
  reset(r:KoiRun) {
    this.clear();this.lastKey=r.keyId;this.lastReward=r.successId;this.lastMiss=r.missId;
  }
  hide(r:KoiRun){this.reset(r);this.audio.off();}
  update(
    dt:number,l:Frame,r:KoiRun,board:KoiTable|undefined,reduced:boolean,pin:PinBoard|undefined,
    wheel:Pick<Wheel,'bounces'> & {winId?:number;bigWinId?:number;missId?:number;busy?:boolean;stopped?:number;velocity?:number[]},
    builtCount?:number,
  ) {
    this.time+=dt;
    if(r.missId!==this.lastMiss){this.lastMiss=r.missId;this.audio.hit(120,.08,.048);}
    if(r.successId!==this.lastReward){
      this.lastReward=r.successId;
      this.audio.tone(600+(r.streak%6)*48,.12,.042,0,'triangle');
      this.audio.coin(2080+(r.streak%5)*110,.11,.038,.022);
    } else if(this.lastKey!==r.keyId){
      this.audio.keyClick(r.charge);
    }
    this.lastKey=r.keyId;
    if(pin && this.bumps!==pin.bumps){this.bumps=pin.bumps;this.audio.hit(830,.09,.040);}
    const spinning=!!wheel.busy && (wheel.stopped??3)<3;
    if(spinning && !this.wasSpinning)this.audio.reelStart();
    if(spinning){
      // Velocity-coupled ratchet ticks: crisp & fast on launch, slowing naturally toward each reel stop!
      const v=wheel.velocity?Math.max(wheel.velocity[0]??0,wheel.velocity[1]??0,wheel.velocity[2]??0):20;
      const gap=Math.max(.038,Math.min(.115,1.1/Math.max(6,Math.abs(v))));
      if(this.time>this.lastTick+gap){
        this.lastTick=this.time;
        this.audio.reelTick(wheel.stopped??0);
      }
    }
    this.wasSpinning=spinning;
    if(this.clicks!==wheel.bounces){
      this.clicks=wheel.bounces;
      this.audio.reelLock(Math.max(0,(wheel.stopped??1)-1));
    }
    if(wheel.bigWinId!==undefined && this.slotBigWins!==wheel.bigWinId){
      this.slotBigWins=wheel.bigWinId;this.slotWins=wheel.winId??this.slotWins;
      this.audio.winFanfare(true);
    } else if(wheel.winId!==undefined && this.slotWins!==wheel.winId){
      this.slotWins=wheel.winId;
      this.audio.winFanfare(false);
    } else if(wheel.missId!==undefined && this.slotMisses!==wheel.missId){
      this.slotMisses=wheel.missId;
      this.audio.missSpin();
    }
    const built=builtCount??board?.built??0;
    if(this.built!==built){
      this.built=built;
      this.audio.hit(480,.20,.068);
      this.audio.coinBounce(1650,.18,.055);
    }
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
