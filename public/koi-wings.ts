import { Roulette } from './koi-roulette.js';
import { Slots, STRIPS, BUMPERS, HINGE, BAT, AXIS, RADIUS, CUTS, type PinBoard, type Wheel } from './koi-sides.js';
import { gradient, letters, light, emblem, type Pen, type Art, type Frame } from './koi-art.js';
import type { KoiRun } from './koi-engine.js';
import { Panel } from './koi-panel.js';
import type * as THREE from 'three';

// Artwork is composed once in a 100-unit square. The same geometry is
// used by the ball solver, the bats, and the scoring pockets.
const gold=['#7b3710','#f4ac3c','#fff4b1','#c8761d','#6d340b','#ffce64','#87471a'];
const lacquer=['#24090a','#75150b','#d83a13','#600c0e','#270509'];
const ink=['#031520','#14434c','#042630','#010e17'];
const tau=Math.PI*2;
type Paint=string|CanvasGradient;
function disc(c:Pen,x:number,y:number,r:number,paint:Paint) {
  c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=paint;c.fill();
}
function band(c:Pen,x:number,y:number,w:number,h:number,r:number,paint:Paint) {
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=paint;c.fill();
}
function bulb(c:Pen,x:number,y:number,r:number,lit:boolean) {
  disc(c,x,y,r*1.35,'#390806');
  disc(c,x,y,r,lit?'#ffb940':'#84532a');
  disc(c,x-r*.17,y-r*.22,r*.65,lit?'#fffbd5':'#e0ad5d');
  if(lit) light(c,x,y,r*3.6,'#ffb42886','#ffb42800');
}

// Painted supports and not moving elements: both side machines are bolted
// onto the cabinet instead of floating over the scene as detached widgets.
export function housings(c:Pen,l:Frame,art:Art) {
  const {w,h,wingX,wingY,size,near,back,narrow}=l;
  for(const left of [true,false]) {
    const x=left?wingX:w-wingX;
    c.save();c.translate(x,wingY);c.scale(size/100,size/100);
    light(c,0,0,72,'#03060bfa','#00040b00');
    const foot=narrow ? (back-wingY)/size*100+2 : 63;
    if(!narrow) {
      const rail=(w/2-near*.368-wingX)/size*100;
      c.save();c.scale(left?1:-1,1);
      for(const y of [-12,9]) {
        band(c,14,y,rail-12,9,1,gradient(c,0,y,0,y+9,gold));
        band(c,14,y+1.6,rail-12,5.8,1,gradient(c,0,y,0,y+9,lacquer));
      }
      c.restore();
    }
    band(c,-27,15,54,foot-15,2,gradient(c,-27,0,27,0,gold));
    band(c,-25,15,50,foot-16,1,gradient(c,-25,0,25,0,lacquer));
    if(!left){
      c.translate(-50,-50);
      for(const [k,colors] of [[0,gold],[1.5,lacquer],[4,gold],[5,ink]] as const) {
        band(c,k,0,100-2*k,100,16-k,gradient(c,2,0,83,100,colors));
      }
      c.save();c.globalAlpha=.22;band(c,5,3,90,94,12,'#03141c');c.clip();c.drawImage(art.waves,4,0,92,100);c.restore();
      for(const x of [2.8,97.2]) for(let i=0;i<9;i++)bulb(c,x,16+i*8.6,.72,i%2===0);
      for(const [x,y,r] of BUMPERS) {
        disc(c,x,y+1.7,r+.92,'#01080b');
        disc(c,x,y,r+.43,gradient(c,x-r,y-r,x+r,y+r,gold));
        disc(c,x,y,r*.84,'#200804');
        disc(c,x,y,r*.72,gradient(c,x,y-r,x,y+r,x===50?['#c5ffff','#00dfc5','#006076']:['#fff2b7','#e73b17','#700415']));
        if(r>5) {
          c.save();c.translate(x,y);c.rotate(Math.PI*.25);
          band(c,-r*.25,-r*.25,r*.5,r*.5,.6,'#fff8cb');c.restore();
          for(let j=0;j<8;j++)disc(c,x+Math.sin(j*tau/8)*r*.9,y+Math.cos(j*tau/8)*r*.9,.38,'#fff5b4');
        }
      }
      emblem(c,'ball',50,8.4,8.5);
      for(const x of CUTS)band(c,x-.52,86,1.04,12,.5,gradient(c,x,86,x,99,gold));
      for(const [i,x] of [21,50,79].entries()) {
        const hot=i===1;
        band(c,x-13,87,26,10,2,hot?'#962517':'#115859');
        if(hot)emblem(c,'spin',x,92,7.4); else letters(c,'+3',x,92,7.6,'#c6fff7',800);
      }
    }
    c.restore();
  }
}

function spinnerGlyph(c:Pen,x:number,y:number,r:number,fill='#ffe7a0'){
  c.save();c.translate(x,y);c.scale(r,r);c.strokeStyle=fill;c.lineWidth=.19;c.lineCap='round';
  c.beginPath();c.arc(0,0,.46,.32,5.7);c.stroke();
  c.beginPath();c.moveTo(.46,-.4);c.lineTo(.03,-.47);c.lineTo(.25,.02);c.closePath();c.fillStyle=fill;c.fill();
  c.restore();
}
function cycleGlyph(c:Pen,x:number,y:number,r:number,fill='#ffe7a0'){
  c.save();c.translate(x,y);c.scale(r,r);c.strokeStyle=fill;c.lineWidth=.17;c.lineCap='round';
  c.beginPath();c.arc(0,0,.42,-1.2,1.9);c.stroke();
  c.beginPath();c.arc(0,0,.42,1.95,5.04);c.stroke();
  c.beginPath();c.moveTo(.14,-.5);c.lineTo(.5,-.3);c.lineTo(.16,.03);c.closePath();c.fillStyle=fill;c.fill();
  c.beginPath();c.moveTo(-.14,.5);c.lineTo(-.5,.3);c.lineTo(-.16,-.03);c.closePath();c.fill();
  c.restore();
}
function playGlyph(c:Pen,x:number,y:number,r:number,fill='#ffe7a0'){
  c.save();c.translate(x,y);c.scale(r,r);c.fillStyle=fill;
  c.beginPath();c.moveTo(-.3,-.45);c.lineTo(.5,0);c.lineTo(-.3,.45);c.closePath();c.fill();c.restore();
}
function dotGlyph(c:Pen,x:number,y:number,r:number){
  c.save();c.translate(x,y);c.scale(r,r);
  const g=c.createRadialGradient(-.25,-.3,0,0,0,.56);
  g.addColorStop(0,'#fff');g.addColorStop(.42,'#8feaff');g.addColorStop(1,'#1b6f95');
  disc(c,0,0,.5,g);c.strokeStyle='#082d3c';c.lineWidth=.12;c.beginPath();c.arc(0,.1,.46,.25,2.9);c.stroke();c.restore();
}
function statusPlaque(c:Pen,kind:'spin'|'ball'|'drops',value:number,lit:boolean,auto=false) {
  const w=100,h=16;
  band(c,0,0,w,h,7,gradient(c,0,0,0,h,gold));
  band(c,1,1,w-2,h-2,6,gradient(c,0,0,0,h,lit?lacquer:ink));
  for(const x of [6,94])bulb(c,x,8,1.45,lit);
  const color=lit?'#ffef9c':'#fff0c3';
  if(kind==='spin'){if(auto)cycleGlyph(c,27,8,4.2,color);else spinnerGlyph(c,27,8,4.2,color);}
  else if(kind==='ball')dotGlyph(c,27,8,4.6);
  else {disc(c,27,8,4.3,'#ffcb50');c.strokeStyle='#7b3d0c';c.lineWidth=.9;c.beginPath();c.arc(27,8,4.3,0,2*Math.PI);c.stroke();disc(c,27,8,1.8,'#b36a16');}
  letters(c,String(value),64,8.2,Math.min(9.6,74/Math.max(1,String(value).length)),color,800);
}

function bat(c:Pen,w:number,h:number) {
  band(c,0,0,w,h,h/2,gradient(c,0,0,0,h,gold));
  band(c,.6,.6,w-1.2,h-1.2,h/2,gradient(c,0,0,0,h,lacquer));
  band(c,2,1.25,w-4,.66,.3,'#ffb45c');
  disc(c,2.4,h/2,1.4,'#ffefab');disc(c,2.4,h/2,.77,'#793210');
}
function ball(c:Pen) {
  const g=c.createRadialGradient(36,24,2,48,50,49);
  ['#fff','#e8ffff','#90e7ff','#405e7a','#091322','#bde3e1'].forEach((col,i)=>g.addColorStop(i/5,col));
  disc(c,50,50,49,g);disc(c,33,27,9,'white');
}

// Classic reel faces share one sheet; no per-frame image creation or extra actors.
function drums(c:Pen,sheet:HTMLCanvasElement,pos:number[],s:Slots,r:KoiRun){
  for(const [k,colors] of [[0,gold],[1.6,lacquer],[4,gold],[5,ink]] as const){
    band(c,k,k,100-k*2,99-k*2,13-k,gradient(c,0,0,87,100,colors));
  }
  band(c,8,6,84,17,7,gradient(c,0,6,0,23,lacquer));
  letters(c,'777',50,14.6,11.4,'#ffe590',800,.8);
  for(const x of [6,94])for(let i=0;i<7;i++)bulb(c,x,19+i*9,1.15,!!s.result || i%3===s.stopped);
  band(c,8,24,84,54,3,gradient(c,0,24,0,78,gold));
  for(let i=0;i<3;i++){
    const x=10+i*27;
    c.save();band(c,x,26,26,50,2,'#fff8de');c.clip();
    const p=pos[i];
    if(p<0)letters(c,'?',x+13,51,16,'#7f3614',800);
    else for(let j=Math.floor(p)-2;j<=Math.floor(p)+2;j++){
      const id=STRIPS[i][(j+12)%12],y=51+(p-j)*23;
      c.drawImage(sheet,id*128,0,128,128,x+2,y-11,22,22);
    }
    const shade=c.createLinearGradient(0,26,0,76);
    shade.addColorStop(0,'#2d1009e0');shade.addColorStop(.32,'#fff4bf00');
    shade.addColorStop(.68,'#fffae700');shade.addColorStop(1,'#291005e0');
    c.fillStyle=shade;c.fillRect(x,26,26,50);c.restore();
    bulb(c,x+13,79,1.35,i<s.stopped);
  }
  c.strokeStyle=s.result && s.result!=='NO MATCH'?'#23ffd3':'#c53b18';c.lineWidth=.85;
  c.beginPath();c.roundRect(9.4,39,81.4,24,1);c.stroke();
  for(const x of [6,94])bulb(c,x,51,2.4,true);
  if(r.festival!.auto)cycleGlyph(c,28,87,4.2);
  else playGlyph(c,28,87,4.6);
  letters(c,String(r.spins),62,87.2,7.6,'#ffe5a0',800);
}

export class Wings {
  private panels:Panel[]=[];
  private create=(order:number,name='')=>{const panel=new Panel(this.group,order,name);this.panels.push(panel);return panel;};
  private wheel?:Roulette;
  private slots?:Panel;
  private lastSlots='';
  private bats=[this.create(-75,'koi-pinball'),this.create(-75)];
  private balls=Array.from({length:3},()=>this.create(-74));
  private signs=[this.create(-73),this.create(-73)];
  private previous=['',''];
  constructor(private group:THREE.Group,private sheet?:HTMLCanvasElement) {
    if(sheet)this.slots=this.create(-76,'lantern-slots');
    else this.wheel=new Roulette(this.group);
    this.bats.forEach(p=>p.draw(BAT+4.8,4.8,7,bat));
    this.balls.forEach(p=>p.draw(100,100,1,ball));
  }
  sync(l:Frame,w:Wheel|Slots,p:PinBoard,r:KoiRun,reduced:boolean) {
    const {w:width,wingX:x,wingY:y,size:d}=l;
    if(w instanceof Slots){
      const pos=w.position.map((v,i)=>reduced && i>=w.stopped?-1:Math.round(v*100)/100);
      const key=`${pos}:${w.stopped}:${w.result}:${r.spins}:${r.festival?.auto}`;
      if(key!==this.lastSlots){
        this.lastSlots=key;
        this.slots!.draw(100,100,4,c=>drums(c,this.sheet!,pos,w,r));
      }
      this.slots!.place(x,y,d,d);
    }else this.wheel!.sync(l,w,reduced);
    const u=d/100, right=width-x;
    for(let i=0;i<2;i++) {
      const side=i?-1:1, a=p.bats[i];
      const xx=right+side*(HINGE-50+Math.cos(a)*BAT/2)*u;
      const yy=y+(AXIS-50+Math.sin(a)*BAT/2)*u;
      this.bats[i].place(xx,yy,(BAT+4.8)*u,4.8*u,i?Math.PI-a:a);
    }
    for(let i=0;i<this.balls.length;i++) {
      const b=p.balls[i],s=b?RADIUS*2*u:0;
      this.balls[i].place(right+((b?.x??50)-50)*u,y+((b?.y??50)-50)*u,s,s);
    }
    const labels=[`${w.busy}:${r.spins}:${r.festival?.auto}`,p.reward?`${p.reward}:${p.amount}`:`ball:${r.balls}`];
    for(let i=0;i<2;i++) {
      if(labels[i]!==this.previous[i]) {
        const active=i?!!p.reward:w.busy;
        if(i===0)this.signs[0].draw(100,16,5,c=>statusPlaque(c,'spin',r.spins,!!active,!!r.festival?.auto));
        else if(p.reward){const kind=p.reward,amount=p.amount;this.signs[1].draw(100,16,5,c=>statusPlaque(c,kind,amount,true));}
        else this.signs[1].draw(100,16,5,c=>statusPlaque(c,'ball',r.balls,r.balls>0));
        this.previous[i]=labels[i];
      }
      this.signs[i].place(i?right:x,y+d*.538,d*.9,d*.144);
    }
  }
  dispose(){this.wheel?.dispose();for(const p of this.panels)p.dispose();}
}