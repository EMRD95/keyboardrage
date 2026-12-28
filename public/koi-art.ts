import { WIDTH, EDGE, PAY_WIDTH } from './koi-table.js';
import { STREAK, type KoiRun } from './koi-engine.js';

export type Art = { prize: HTMLImageElement; tall: HTMLImageElement; lake: HTMLImageElement; waves: HTMLImageElement; sakura: HTMLImageElement };
export type Pen = CanvasRenderingContext2D;
const brass = ['#7a3918','#ffcb63','#fff4ba','#c0782a','#ffde79','#66320c'];
const red = ['#350911','#a7210e','#ff6334','#ce230f','#75110b','#48100c','#240706'];
const ink = ['#020e17','#12424b','#05252d','#031118'];

// A common pinhole projection for the moving blade, medals and painted deck.
export function layout(w:number,h:number) {
  const narrow=w/h<.86;
  const near=Math.min(w*(narrow?.88:.735), h*1.04);
  const unit=near/WIDTH, cx=w/2, lip=.821*h;
  const depth=Math.min((narrow?.182:.259)*h,near*.437);
  const deck=lip-depth, back=deck-Math.min(.077*h,near*.143);
  const front=lip+Math.min(.083*h,near*.126);
  const magnify=(z:number)=>.74/(1-.26*z/EDGE);
  const x=(u:number,z:number)=>cx+(u-WIDTH*.5)*unit*magnify(z);
  const y=(z:number)=>deck+depth*magnify(z)*z/EDGE;
  // Side mechanisms mount beside the rails, or above the header on phones.
  const free=cx-near*.448;
  const size=narrow ? Math.min(h*.198,w*.43) : Math.min(h*.295,free*.932);
  const wingX=narrow ? cx-Math.min(.254*w,.91*size) : Math.max(free*.5,free-size*.63);
  const wingY=narrow ? back-size*.645 : h*.584;
  return {w,h,cx,unit,near,deck,lip,depth,back,front,narrow,magnify,x,y,size,wingX,wingY};
}
export type Frame = ReturnType<typeof layout>;

export function gradient(c:Pen,x:number,y:number,u:number,v:number,colors:string[]) {
  const g=c.createLinearGradient(x,y,u,v);
  colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s));
  return g;
}
function band(c:Pen,x:number,y:number,w:number,h:number,colors:string[]) {
  c.fillStyle=gradient(c,0,y,0,y+h,colors); c.fillRect(x,y,w,h);
}
function poly(c:Pen,fill:string|CanvasGradient,...xy:number[]) {
  c.fillStyle=fill; c.beginPath(); c.moveTo(xy[0],xy[1]);
  for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);
  c.closePath(); c.fill();
}
export function light(c:Pen,x:number,y:number,r:number,core:string,edge:string) {
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,core);g.addColorStop(1,edge);c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
}
function bead(c:Pen,x:number,y:number,r:number,lit=true) {
  c.fillStyle='#2e1209'; c.beginPath(); c.arc(x,y,r*1.35,0,2*Math.PI); c.fill();
  c.fillStyle=gradient(c,x-r,y-r,x+r,y+r,brass); c.beginPath(); c.arc(x,y,r*1.18,0,2*Math.PI); c.fill();
  if(lit) light(c,x,y,4.6*r,'#ffb12ed9','#ff720000');
  const g=c.createRadialGradient(x-r*.25,y-r*.31,r*.12,x,y,r);
  g.addColorStop(0,lit?'#fff': '#ffe3a3');g.addColorStop(.52,lit?'#fff8b6':'#b5782e');g.addColorStop(1,lit?'#fa8908':'#34150d');
  c.fillStyle=g;c.beginPath(); c.arc(x,y,r,0,2*Math.PI); c.fill();
}
function lantern(c:Pen,x:number,y:number,size:number) {
  c.save();c.translate(x,y);c.scale(size,size);
  light(c,0,0,1.3,'#ff6a238a','#ff180000');
  c.fillStyle='#571514';c.fillRect(-.17,.37,.34,.98);
  band(c,-.25,-.68,.5,.16,brass);band(c,-.25,.51,.5,.14,brass);
  c.beginPath();c.roundRect(-.45,-.55,.9,1.1,.36);
  c.fillStyle=gradient(c,-.45,0,.45,0,['#67100c','#f53912','#ff9350','#ff5e20','#bf140d','#5a0e10']);c.fill();
  c.clip();light(c,0,0,.49,'#ffcf6e','#ff6d0000');
  c.lineWidth=.017; c.strokeStyle='#58150370';
  for(let i=-6;i<=6;i++) { c.beginPath();c.ellipse(0,i*.085,.5,.035,0,0,Math.PI);c.stroke(); }
  c.fillStyle='#7c1305';
  for(let i=0;i<5;i++){c.rotate(Math.PI*2/5);c.beginPath();c.ellipse(0,-.116,.069,.101,0,0,Math.PI*2);c.fill();}
  c.restore();
}

/** Cached once per projection. Never painted or uploaded on the physics tick. */
export function scenery(c:Pen,l:Frame,art:Art) {
  const {w,h,cx,deck,back,lip,front,unit:d,near,x,y,narrow}=l;
  const left=cx-near*.5, far=x(0,0), a=art.lake;
  c.fillStyle='#031720';c.fillRect(0,0,w,h);
  c.drawImage(narrow ? art.tall : a,0,0,w,h);
  band(c,0,0,w,h*.14,['#0109109e','#00152300']);
  band(c,0,h*.56,w,h*.45,['#02091100','#02131c4a','#010612a8']);
  c.save();c.translate(cx,h*.23);c.scale(1,h/w*1.65);
  light(c,0,0,w*(narrow?.55:.335),'#010f18e6','#01172200');c.restore();
  // The return well continues below the playing surface.
  const outer=near*.565;
  band(c,cx-outer,lip-2,outer*2,h-lip+3,['#190904','#00070a','#8e180d','#130708']);
  // The actual payout boundary is in table units, not an arbitrary screen split.
  const half=near*PAY_WIDTH/WIDTH/2,well=front-lip;
  band(c,left,lip,near,well,['#3d110e','#17090c','#09080a','#431008']);
  band(c,cx-half,lip,half*2,well,['#005e52','#013134','#00171d','#06493f']);
  band(c,left,lip-1,near,d*.075,brass);
  for(const sign of [-1,1]){
    const split=cx+sign*half;
    c.fillStyle=gradient(c,split-d*.08,0,split+d*.08,0,brass);
    c.fillRect(split-d*.08,lip,d*.16,well);
    band(c,sign<0?left:split,lip+2,near/2-half,d*.1,['#fd6c40','#89201c']);
    const centre=cx+sign*(half+near/2)/2;
    for(let i=-1;i<=1;i++) {
      const a=centre+i*d*.78,b=lip+well*.52,k=d*.17;
      poly(c,'#b74531',a-k,b-k*.85,a,b-k*.14,a+k,b-k*.85,a+k,b-k*.18,a,b+k*.53,a-k,b-k*.18);
    }
  }
  band(c,cx-half+2,lip+2,half*2-4,d*.105,['#94ffdf','#048b78']);
  for(let i=-2;i<=2;i++){
    const a=cx+i*d*.78,b=lip+well*.52,k=d*(i?.105:.185);
    poly(c,i?'#128373':'#61ddbd',a,b-k,a+k,b,a,b+k,a-k,b);
  }
  // Blue-black enamel playing surface, scalloped seigaiha and edge occlusion.
  c.save();
  poly(c,gradient(c,0,deck,0,lip,['#031013','#1b4e50','#106574','#072933']),far,deck,w-far,deck,w-left,lip,left,lip);
  c.clip(); c.lineWidth=.8; c.strokeStyle='#f9c77935';
  for(let j=0;j<EDGE/.55;j++) {
    const z=j*.55;
    for(let i=-1;i<WIDTH+1;i++) {
      for(let k=1;k<=4;k++) {
        c.beginPath();c.ellipse(x(i+(j%2)*.5,z),y(z),d*k*.131,d*k*.078,0,Math.PI,2*Math.PI);c.stroke();
      }
    }
  }
  band(c,0,deck,w,d*1.5,['#00040c','#00131500']);c.restore();
  // Twin rails. Each inlay is projected along the very same edges as the disks.
  for (const sign of [-1,1]) {
    c.save();c.translate(cx,0);c.scale(sign,1);
    const A=cx-far,B=cx-left;
    const strip=(p:number,q:number,palette:string[])=>{
      const slope=(B-A)/(lip-deck);
      const u=A+p*d, v=A+q*d, span=(v-u)/(1+slope*slope);
      poly(c,gradient(c,u,deck,u+span,deck-span*slope,palette),u,deck-.36*d,v,deck-.36*d,B+q*d,lip,B+q*d,h,B+p*d,h,B+p*d,lip);
    };
    strip(.01,1.05,red); strip(-.02,.68,ink);
    strip(.58,.73,brass); strip(.4,.55,red);strip(.095,.16,brass);strip(-.01,.066,brass);
    strip(.94,1.01,brass);
    // The slot opens where the rigid inlet guides end.
    const z=3.08,u=cx-x(0,z),v=y(z);
    poly(c,'#240a0a',u,v,u+.42*d,v,B+.5*d,lip,B,lip);
    poly(c,'#ba3c26',u,v,u+.058*d,v,B+.068*d,lip,B,lip);
    for(let j=0;j<12;j++) {
      const t=(j+.45)/12;
      bead(c,A+(B-A)*t+.29*d,deck+(lip-deck)*t,d*(.035+t*.013),false);
    }
    band(c,A-.74*d,back+.1*d,1.68*d,deck-back+.14*d,red);
    lantern(c,A+.29*d,back-.045*d,1.14*d);
    c.restore();
  }
  // The carved front apron has a dark central console sunk into the wood.
  const fh=h-front;
  band(c,cx-outer,front,outer*2,fh,red);
  c.drawImage(art.waves,cx-outer,front+.10*fh,outer*2,.78*fh);
  band(c,cx-outer,front,outer*2,.073*fh,brass);
  band(c,cx-outer,front+.88*fh,outer*2,.045*fh,brass);
  for (let side of [-1,1]) {
    bead(c,cx+side*(outer-d*.35),front+.49*fh,d*.14,false);
  }
}

export function blade(c:Pen,w:number,h:number,art:Art) {
  band(c,0,0,w,h*.78,red);
  c.globalAlpha=.6; c.drawImage(art.waves,0,0,w,.54*h);c.globalAlpha=1;
  band(c,0,0,w,.07*h,brass);band(c,0,.53*h,w,.08*h,brass);
  band(c,0,.77*h,w,h*.23,['#ffeb9a','#ab621e','#47190b']);
  for (let i=0;i<19;i++)bead(c,w*(i+.5)/19,h*.69,h*.048,i%2===0);
}
export function letters(c:Pen,text:string,x:number,y:number,px:number,fill:string|CanvasGradient,weight=700,tracking=0) {
  c.fillStyle=fill; c.textBaseline='middle'; c.textAlign='center';
  c.font=`${weight} ${px}px Inter, sans-serif`;
  c.letterSpacing=tracking+'px';
  c.fillText(text,x+tracking/2,y); c.letterSpacing='0px';
}
function gem(c:Pen,x:number,y:number,r:number,on:boolean,rush:boolean) {
  c.save();c.translate(x,y);c.rotate(Math.PI/4);
  c.fillStyle=gradient(c,-r,0,r,0,brass); c.fillRect(-r,-r,r*2,r*2);
  const d=r*.79;
  if(on){
    light(c,0,0,r*3.1,rush?'#ff6015c9':'#13ffeccc','#ffbf3300');
    c.fillStyle=gradient(c,-d,-d,d,d,rush?['#fffeee','#ffed55','#ff4c11']:['#fff','#7affef','#048c94']);
  } else c.fillStyle=gradient(c,-d,-d,d,d,['#010712','#083846','#06202c']);
  c.fillRect(-d,-d,d*2,d*2);
  poly(c,'#ffffff2a',-d,-d,d,-d,-d,d);
  c.restore();
}

// Stamp the same pictograms on the enamel wheel and the sprint receipt.
export type SymbolKind = 'drops'|'ball'|'tower'|'koi'|'house'|'spin';
export function emblem(c:Pen,kind:SymbolKind,x:number,y:number,d:number) {
  c.save();c.translate(x,y);c.scale(d/100,d/100);
  function oval(u:number,v:number,rx:number,ry:number,fill:string|CanvasGradient,stroke='#50200a',width=4) {
    c.beginPath();c.ellipse(u,v,rx,ry,0,0,2*Math.PI);
    if(width){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
    c.fillStyle=fill;c.fill();
  }
  if(kind==='house') {
    for(const y of [-13,12])poly(c,'#ee7659',-32,y-17,0,y,32,y-17,32,y,0,y+17,-32,y);
  } else if(kind==='koi') {
    c.rotate(-.28);
    // A bold cream koi: body, fan tail, dorsal fin and vermilion markings.
    poly(c,'#ffd897',-27,0,-49,-20,-45,19);
    poly(c,'#fff3c9',-9,-13,2,-31,15,-12);
    c.fillStyle='#fffbdc';c.strokeStyle='#5a210b';c.lineWidth=5;
    c.beginPath();c.ellipse(-1,0,32,17,0,0,2*Math.PI);c.fill();c.stroke();
    c.fillStyle='#e8461d';
    c.beginPath();c.ellipse(-12,-5,10,9,0,0,2*Math.PI);c.fill();
    c.beginPath();c.ellipse(9,7,9,7,0,0,2*Math.PI);c.fill();
    c.fillStyle='#10232c';c.beginPath();c.arc(23,-5,3.7,0,2*Math.PI);c.fill();
    c.fillStyle='#fff';c.beginPath();c.arc(24,-6,1.3,0,2*Math.PI);c.fill();
    c.strokeStyle='#5a210b';c.lineWidth=2.5;c.beginPath();c.moveTo(31,2);c.lineTo(24,4);c.stroke();
  } else if(kind==='ball') {
    const steel=c.createRadialGradient(-15,-19,1,0,0,42);
    ['#fff','#e8ffff','#90e7ff','#405e7a','#091322','#bde3e1'].forEach((col,i)=>steel.addColorStop(i/5,col));
    oval(0,0,41,41,steel,'#cffaff',5);oval(-13,-15,8,8,'white','',0);
  } else if(kind==='tower') {
    const metal=gradient(c,-40,0,40,0,['#ce6415','#ffdf77','#ffeeae','#c45c15','#ffb22f']);
    for(let i=0;i<4;i++) {
      const y=28-i*18;
      oval(0,y+5,37,11,metal);c.fillStyle=metal;c.fillRect(-37,y-6,74,11);
      oval(0,y-6,37,11,'#ffcb45','#83350a',5);
    }
    oval(0,-32,28,8,'#ffcc39','#fff7a4',5);
  } else if(kind==='drops') {
    for(const [u,v] of [[0,-22],[-22,16],[22,16]]) {
      oval(u,v,23,23,'#f59915');oval(u,v,18,18,'#ffca42','#fff5a8',5);
      poly(c,'#bf5c05',u,v-12,u+9,v,u,v+12,u-9,v);
    }
  } else {
    oval(0,0,43,43,'#071e28','#ffe2a6',7);
    for(let i=0;i<10;i++) {
      c.rotate(Math.PI/5);poly(c,i%2?'#11b4aa':'#f45122',-11,-38,11,-38,0,0);
    }
    oval(0,0,12,12,'#ffdf95');oval(0,-30,6,6,'#fff','',0);
  }
  c.restore();
}

function flameGlyph(c:Pen,x:number,y:number,r:number,hot:boolean){
  c.save();c.translate(x,y);c.scale(r,r);
  c.fillStyle=hot?'#ffd66e':'#ffe8a7';
  c.beginPath();c.moveTo(0,-.95);c.bezierCurveTo(.34,-.5,.78,-.22,.62,.32);
  c.bezierCurveTo(.48,.78,.12,.9,0,.9);c.bezierCurveTo(-.52,.82,-.72,.35,-.55,-.12);
  c.bezierCurveTo(-.42,.08,-.3,.16,-.22,-.1);c.bezierCurveTo(-.12,-.38,-.16,-.72,0,-.95);
  c.fill();c.restore();
}
function warnGlyph(c:Pen,x:number,y:number,r:number){
  c.save();c.translate(x,y);c.scale(r,r);
  c.fillStyle='#ffd56a';c.strokeStyle='#6a1a0c';c.lineWidth=.18;c.lineJoin='round';
  c.beginPath();c.moveTo(0,-.85);c.lineTo(.88,.72);c.lineTo(-.88,.72);c.closePath();c.fill();c.stroke();
  c.fillStyle='#6a1a0c';c.fillRect(-.12,-.34,.24,.62);c.beginPath();c.arc(0,.48,.14,0,Math.PI*2);c.fill();
  c.restore();
}
function stopGlyph(c:Pen,x:number,y:number,r:number){
  c.save();c.translate(x,y);c.scale(r,r);
  c.strokeStyle='#ffe2a0';c.fillStyle='#082531';c.lineWidth=.16;
  c.beginPath();c.arc(0,.08,.68,0,Math.PI*2);c.fill();c.stroke();
  c.fillStyle='#ffe2a0';c.fillRect(-.16,-1.02,.32,.26);
  c.beginPath();c.moveTo(0,.08);c.lineTo(0,-.32);c.moveTo(0,.08);c.lineTo(.32,.2);
  c.lineWidth=.14;c.stroke();
  c.restore();
}
function wordGlyph(c:Pen,x:number,y:number,r:number){
  c.save();c.translate(x,y);c.scale(r,r);c.lineJoin='round';c.lineCap='round';
  c.fillStyle='#fff0c2';c.strokeStyle='#ffe2a0';c.lineWidth=.12;
  c.beginPath();c.roundRect(-.82,-.6,1.64,1.08,.34);c.fill();
  c.beginPath();c.moveTo(-.34,.42);c.lineTo(-.48,.86);c.lineTo(.08,.43);c.closePath();c.fill();
  c.strokeStyle='#0e3b41';c.lineWidth=.18;
  c.beginPath();c.moveTo(-.42,-.02);c.lineTo(-.12,.22);c.lineTo(.44,-.24);c.stroke();
  c.restore();
}
function linkGlyph(c:Pen,x:number,y:number,r:number){
  c.save();c.translate(x,y);c.scale(r,r);
  c.strokeStyle='#8ff4e8';c.lineWidth=.2;
  c.beginPath();c.roundRect(-.72,-.3,.82,.6,.3);c.stroke();
  c.beginPath();c.roundRect(-.1,-.3,.82,.6,.3);c.stroke();
  c.restore();
}
function coinGlyph(c:Pen,x:number,y:number,r:number){
  c.save();c.translate(x,y);c.scale(r,r);
  c.fillStyle='#ffcb50';c.strokeStyle='#7b3d0c';c.lineWidth=.15;
  c.beginPath();c.arc(0,0,.8,0,Math.PI*2);c.fill();c.stroke();
  c.strokeStyle='#b36a16';c.lineWidth=.12;c.beginPath();c.arc(0,0,.4,0,Math.PI*2);c.stroke();
  c.restore();
}
function spinGlyph(c:Pen,x:number,y:number,r:number,fill='#ffe2a0'){
  c.save();c.translate(x,y);c.scale(r,r);c.strokeStyle=fill;c.lineWidth=.18;c.lineCap='round';
  c.beginPath();c.arc(0,0,.48,.35,5.65);c.stroke();
  c.beginPath();c.moveTo(.42,-.38);c.lineTo(.04,-.46);c.lineTo(.25,-.01);c.closePath();c.fillStyle=fill;c.fill();
  c.restore();
}

export function marquee(c:Pen,w:number,h:number,art:Art,r:KoiRun) {
  const m=w*.5, s=Math.min(h,w*.125);
  band(c,0,0,w,h,red);band(c,0,.026*h,w,.08*h,brass);
  c.drawImage(art.waves,0,.17*h,w,.71*h);
  band(c,0,h*.88,w,.075*h,brass);
  const span=s*2.94;
  for(const inset of [0,.054]) {
    const u=span-inset*s, a=h*.066+inset*s, b=h*.89-inset*s;
    poly(c,gradient(c,0,a,0,b,inset?ink:brass),m-u,a,m+u,a,m+u+s*.29,h*.48,m+u,b,m-u,b,m-u-s*.29,h*.48);
  }
  if(r.warning>0) {
    warnGlyph(c,m-1.1*s,h*.48,.33*s);
    letters(c,`-${r.lastCost||0}`,m+.35*s,h*.46,.68*s,'#fff2cb',800);
  } else if(r.receipt) {
    const q=r.receipt, cleared=q.tier>0;
    stopGlyph(c,m-3.05*s,h*.47,.34*s);
    letters(c,String(q.tier),m-2.34*s,h*.46,.54*s,cleared?'#fff2b0':'#ffe6a3',800);
    if(cleared) {
      const kinds=['drops','spin','ball','tower'] as const;
      const items:number[]=[];
      for(let i=0;i<4;i++)if(q.prizes[i])items.push(i);
      const cell=Math.min(1.25*s,w*.52/Math.max(1,items.length));
      let x=m-1.62*s;
      for(const i of items){
        const n=q.prizes[i]!;
        emblem(c,kinds[i],x+cell*.22,h*.49,.56*s);
        letters(c,'+'+n,x+cell*.68,h*.48,.4*s,'#fff3d0',800);
        x+=cell;
      }
    } else letters(c,'40',m-1.2*s,h*.46,.5*s,'#ffe6a3',800);
  } else {
    const hot=r.rush>0;
    flameGlyph(c,m-1.56*s,h*.48,.31*s,hot);
    if(hot)letters(c,'×2',m-.98*s,h*.44,.4*s,'#ffd98a',800);
    for(let i=0;i<STREAK;i++)gem(c,m+(.03+i*.515)*s,h*.48,.163*s, i<r.litGems,hot);
    if(w>9.7*s) {
      c.fillStyle='#061521d9';
      for(const dir of [-1,1]) {
        const x=m+dir*(span*.53+w*.235),wide=w*.5-span-.81*s;
        if(wide<1.6*s)continue;
        c.beginPath();c.roundRect(x-wide*.5,h*.227,wide,h*.506,.12*s);c.fillStyle='#03171ee6';c.fill();
        if(dir===-1) {
          emblem(c,'tower',x-wide*.27,h*.48,.52*s);
          letters(c,`${r.streak%15}/15`,x+wide*.12,h*.46,.29*s,'#ffdf95',800);
        } else {
          emblem(c,'drops',x-wide*.27,h*.48,.52*s);
          letters(c,String(r.pending),x+wide*.12,h*.46,.29*s,'#ffdf95',800);
        }
      }
    }
  }
  for(const sign of [-1,1])bead(c,m+sign*(w*.5-.24*s),h*.51,.091*s);
}

export function consolePlate(c:Pen,w:number,h:number,r:KoiRun) {
  const m=w/2;
  for(const inset of [0,.037,.061,.071]) {
    const u=m-inset*h, a=h*(.02+inset), b=h*(.98-inset);
    const color=inset===0 || inset===.061 ? brass : ink;
    poly(c,gradient(c,0,a,0,b,color),m-u+h*.31,a,m+u-h*.31,a,m+u,h/2,m+u-h*.31,b,m-u+h*.31,b,m-u,h/2);
  }
  const font=Math.min(h,w*.166);
  for (const sign of [-1,1]) {
    const x=m+w*.155*sign;
    band(c,x,h*.18,1.3,h*.64,['#bf772300','#f8bf5f','#bf772300']);
    gem(c,x,h*.5,font*.047,false,false);
  }
  const values=[r.words,r.streak,r.treasure];
  for(let i=0;i<3;i++) {
    const x=m+(i-1)*.297*w;
    const r0=font*.13;
    if(i===0)wordGlyph(c,x,h*.3,r0);
    else if(i===1)linkGlyph(c,x,h*.3,r0);
    else coinGlyph(c,x,h*.3,r0);
    letters(c,values[i].toLocaleString('en-US'),x,h*.68,(values[i]>9999?.31:.44)*font,['#fff5de','#7af4de','#ffce60'][i],800);
  }
}

// A single moving reading guide, behind (never replacing) the Game sprite.
export function guide(c:Pen,w:number,h:number,art:Art,r:KoiRun) {
  const warm = r.dirty ? '#77f6ed' : '#ffda82';
  c.save(); c.translate(h*.56,h*.5);
  poly(c,warm,-.18*h,-.16*h,.064*h,0,-.18*h,.16*h,-.106*h,0);
  c.restore();
  if (!r.dirty) {
    const u=w-1.11*h, d=h*.32;
    c.save();c.beginPath();c.arc(u,h*.5,d*.49,0,2*Math.PI);c.clip();
    c.drawImage(art.sakura,u-d/2,h*.5-d/2,d,d);c.restore();
    letters(c,'×'+r.value(r.tier),u+h*.45,h*.5,h*.31,'#ffde8a');
  } else {
    letters(c,r.warning>0 && r.lastCost?'−'+r.lastCost:'↺',w-.81*h,.5*h,h*.41,warm,800);
  }
}
