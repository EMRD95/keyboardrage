import { Roulette } from './koi-roulette.js';
import { BUMPERS, HINGE, BAT, AXIS, RADIUS, CUTS, type PinBoard, type Wheel } from './koi-sides.js';
import { gradient, letters, light, type Pen, type Art, type Frame } from './koi-art.js';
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
      letters(c,'PINBALL',50,8.4,6.9,'#ffdc81',800,.9);
      for(const x of CUTS)band(c,x-.52,86,1.04,12,.5,gradient(c,x,86,x,99,gold));
      for(const [i,x] of [21,50,79].entries()) {
        const hot=i===1;
        band(c,x-13,87,26,10,2,hot?'#962517':'#115859');
        letters(c,hot?'SPIN':'+3',x,92,hot?6.7:7.6,hot?'#ffed93':'#c6fff7',800);
      }
    }
    c.restore();
  }
}

function plaque(c:Pen,text:string,lit:boolean) {
  const w=100,h=16;
  band(c,0,0,w,h,7,gradient(c,0,0,0,h,gold));
  band(c,1,1,w-2,h-2,6,gradient(c,0,0,0,h,lit?lacquer:ink));
  for(const x of [6,94])bulb(c,x,8,1.45,lit);
  letters(c,text,50,8.1,Math.min(9.4,133/text.length),lit?'#ffef9c':'#fff0c3',800,.32);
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

export class Wings {
  private panels:Panel[]=[];
  private create=(order:number,name='')=>{const panel=new Panel(this.group,order,name);this.panels.push(panel);return panel;};
  private wheel:Roulette;
  private bats=[this.create(-75,'koi-pinball'),this.create(-75)];
  private balls=Array.from({length:3},()=>this.create(-74));
  private signs=[this.create(-73),this.create(-73)];
  private previous=['',''];
  constructor(private group:THREE.Group) {
    this.wheel=new Roulette(this.group);
    this.bats.forEach(p=>p.draw(BAT+4.8,4.8,7,bat));
    this.balls.forEach(p=>p.draw(100,100,1,ball));
  }
  sync(l:Frame,w:Wheel,p:PinBoard,r:KoiRun,reduced:boolean) {
    const {w:width,wingX:x,wingY:y,size:d}=l;
    this.wheel.sync(l,w,reduced);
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
    for(let i=0;i<2;i++) {
      const active=i?!!p.receipt:w.busy;
      const label=i ? p.receipt || (r.balls?`BALLS ×${r.balls}`:`BALL  ${r.streak%3}/3`) :
        w.busy?w.result||'PRIZE WHEEL':r.spins?`SPINS ×${r.spins}`:`SPIN  ${r.streak%10}/10`;
      if(label!==this.previous[i]) {
        this.signs[i].draw(100,16,5,c=>plaque(c,label,active));
        this.previous[i]=label;
      }
      this.signs[i].place(i?right:x,y+d*.538,d*.9,d*.144);
    }
  }
  dispose(){this.wheel.dispose();for(const p of this.panels)p.dispose();}
}
