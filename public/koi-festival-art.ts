import { COLORS, FAMILIES, GIFTS, type Festival } from './lantern.js';

// One sheet for the instanced coins, cabinet preview and collection book.
const seals=[
  'M0 32L-39 -10Q0 -53 39 -10Z M-18 -18L0 27L-10 -20Z M18 -18L0 27L10 -20Z',
  'M-34 19C-12 -2 -32 -24 -5 -27V-35H5V-27C32 -24 12 -2 34 19Z M-10 24H10Q0 45 -10 24',
  'M0 -39L29 -9L0 25L-29 -9Z M-21 -10H0V-32Z M0 -9H22L0 17Z M0 24L13 33L-10 37Z',
  'M-30 0A30 30 0 1 0 30 0A30 30 0 1 0 -30 0 M-22 -1Q-9 -19 6 -21Q-17 -25 -22 -1',
  'M-16 29Q-57 -6 -27 -18Q-19 -37 -7 -28Q0 -40 9 -28Q22 -36 28 -18Q55 -7 16 29Z M-17 -15L-6 22L-11 -16Z M17 -15L6 22L11 -16Z',
  'M-35 15H36L21 30H-19Z M-3 9V-38L-30 9Z M3 9V-28L30 9Z',
  'M-30 31Q-43 -28 32 -32Q35 33 -21 29L20 -19Z',
  'M-5 -14Q-39 -21 -30 12Q-24 38 0 29Q28 39 31 5Q33 -20 2 -14L8 -34H0Z M6 -20Q10 -38 34 -29Q24 -16 6 -20',
  'M0 -18C-34 -51 -54 -2 -21 1C-54 25 -10 49 0 19C14 52 51 24 22 1C53 -4 35 -48 0 -18 M-8 0A8 8 0 1 0 8 0A8 8 0 1 0 -8 0',
  'M12 -35A36 36 0 1 0 33 17Q-14 21 12 -35',
  'M0 -39L10 -12L39 -12L16 6L24 33L0 17L-24 33L-16 6L-39 -12L-10 -12Z',
  'M-22 0A22 22 0 1 0 22 0A22 22 0 1 0 -22 0 M0 -42L7 -27H-7Z M0 42L7 27H-7Z M-42 0L-27 7V-7Z M42 0L27 7V-7Z M30 30L15 24L24 15Z M-30 -30L-15 -24L-24 -15Z M30 -30L15 -24L24 -15Z M-30 30L-15 24L-24 15Z'
];
export function giftSheet(){
  const sheet=document.createElement('canvas');sheet.width=512;sheet.height=384;
  const c=sheet.getContext('2d')!;
  seals.forEach((path,id)=>{
    c.save();c.translate(64+128*(id%4),64+128*Math.floor(id/4));
    const glaze=c.createLinearGradient(-24,-48,32,55);
    glaze.addColorStop(0,COLORS[Math.floor(id/3)]);glaze.addColorStop(1,'#101735');
    c.fillStyle=glaze;c.beginPath();c.arc(0,0,64,0,Math.PI*2);c.fill();
    for(const radius of [59,49]){
      c.strokeStyle=radius===59?'#ffde87':'#fff6bb';c.lineWidth=radius===59?7:2;
      c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.stroke();
    }
    c.shadowColor='#210f36';c.shadowBlur=6;c.shadowOffsetY=3;
    c.fillStyle='#fffae1';c.fill(new Path2D(path),'evenodd');c.restore();
  });
  return sheet;
}
function icon(c:CanvasRenderingContext2D,sheet:HTMLCanvasElement,id:number,x:number,y:number,d:number){
  c.drawImage(sheet,(id%4)*128,Math.floor(id/4)*128,128,128,x,y,d,d);
}
function glyph(c:CanvasRenderingContext2D,kind:number,x:number,y:number,s:number){
  c.save();c.translate(x,y);c.scale(s,s);c.lineJoin='round';c.lineCap='round';
  if(kind===0){ // word bubble
    c.fillStyle='#fff2c8';c.strokeStyle='#08202a';c.lineWidth=.15;
    c.beginPath();c.roundRect(-.62,-.5,1.24,.86,.28);c.fill();c.stroke();
    c.beginPath();c.moveTo(-.2,.32);c.lineTo(-.36,.64);c.lineTo(.04,.33);c.closePath();c.fillStyle='#fff2c8';c.fill();c.stroke();
    c.beginPath();c.moveTo(-.33,-.07);c.lineTo(-.09,.14);c.lineTo(.36,-.25);c.strokeStyle='#0c9a84';c.lineWidth=.17;c.stroke();
  } else if(kind===1){ // coin
    c.fillStyle='#ffcb50';c.strokeStyle='#6a330b';c.lineWidth=.14;
    c.beginPath();c.arc(0,0,.5,0,Math.PI*2);c.fill();c.stroke();
    c.beginPath();c.arc(0,0,.24,0,Math.PI*2);c.strokeStyle='#b56a16';c.lineWidth=.1;c.stroke();
  } else if(kind===2){ // ball
    c.fillStyle='#dffaff';c.strokeStyle='#0a3344';c.lineWidth=.14;
    c.beginPath();c.arc(0,0,.5,0,Math.PI*2);c.fill();c.stroke();
    c.beginPath();c.arc(-.16,-.17,.13,0,Math.PI*2);c.fillStyle='#fff';c.fill();
    c.beginPath();c.arc(0,0,.48,.2,1.1);c.strokeStyle='#2e9bb9';c.lineWidth=.1;c.stroke();
  } else if(kind===3){ // seven
    c.fillStyle='#f1372d';c.strokeStyle='#fff3c2';c.lineWidth=.16;
    c.beginPath();c.moveTo(-.44,-.48);c.lineTo(.46,-.48);c.lineTo(.46,-.24);c.lineTo(.12,.5);c.lineTo(-.22,.5);c.lineTo(.08,-.18);c.lineTo(-.44,-.18);c.closePath();c.fill();c.stroke();
  } else if(kind===4){ // wave
    c.strokeStyle='#6ff1e0';c.lineWidth=.15;
    for(const dy of [-.17,.17]){c.beginPath();c.moveTo(-.56,dy+.05);c.bezierCurveTo(-.3,dy-.23,0,dy+.33,.56,dy-.05);c.stroke();}
  } else if(kind===5){ // stopwatch
    c.strokeStyle='#ffe09a';c.lineWidth=.13;c.beginPath();c.arc(0,.05,.46,0,Math.PI*2);c.stroke();
    c.beginPath();c.moveTo(0,.03);c.lineTo(0,-.26);c.moveTo(0,.03);c.lineTo(.22,.15);c.stroke();
  } else { // album grid
    c.strokeStyle='#ffe09a';c.lineWidth=.12;c.strokeRect(-.44,-.44,.88,.88);
    for(const dx of [-.2,.2])for(const dy of [-.2,.2]){c.fillStyle='#86e7db';c.fillRect(dx-.1,dy-.1,.2,.2);}
  }
  c.restore();
}
function giftGlyph(c:CanvasRenderingContext2D,x:number,y:number,s:number,color:string){
  c.save();c.translate(x,y);c.scale(s,s);c.lineJoin='round';c.lineCap='round';
  c.fillStyle='#fff3d0';c.strokeStyle='#08202a';c.lineWidth=.13;
  c.beginPath();c.roundRect(-.5,-.12,1,.66,.14);c.fill();c.stroke();
  c.fillStyle=color;c.fillRect(-.12,-.1,.24,.62);
  c.beginPath();c.roundRect(-.62,-.38,1.24,.26,.12);c.fillStyle='#ffe2a0';c.fill();c.stroke();
  c.beginPath();c.ellipse(-.24,-.55,.22,.16,-.5,0,Math.PI*2);c.fillStyle=color;c.fill();c.stroke();
  c.beginPath();c.ellipse(.24,-.55,.22,.16,.5,0,Math.PI*2);c.fill();c.stroke();
  c.restore();
}
export function festivalPanel(c:CanvasRenderingContext2D,w:number,h:number,f:Festival,_sheet?:HTMLCanvasElement){
  c.fillStyle=f.tide?'#11454b':'#061c28';c.strokeStyle='#ebb869';c.lineWidth=2;
  c.beginPath();c.roundRect(2,2,w-4,h-4,h*.2);c.fill();c.stroke();
  const num=(s:string,x:number,y:number,size:number,color='#fff6df',align:CanvasTextAlign='center')=>{
    c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.font=`800 ${size}px Inter`;c.fillText(s,x,y);
  };
  const measure=(s:string,size:number)=>{c.font=`800 ${size}px Inter`;return c.measureText(s).width;};
  const d=Math.min(h*.58,w*.085);
  const x0=Math.max(h*.14,4);
  // Left: next seal colour + charge. A simple gift box replaces the detailed seal.
  const gx=x0+d/2;
  if(f.chosen>=0){
    c.strokeStyle='#ffe89a';c.lineWidth=Math.max(1.5,h*.035);
    c.beginPath();c.arc(gx,h*.5,d*.72,0,Math.PI*2);c.stroke();
  }
  giftGlyph(c,gx,h*.5,d*.46,COLORS[Math.floor(f.next/3)]);
  const charge=`${f.charge}/4`,chargeSize=h*.34;
  const cw=measure(charge,chargeSize);
  num(charge,x0+d+h*.1,h*.58,chargeSize,'#fff6df','left');
  const leftEnd=x0+d+h*.1+cw;
  // Right: collected seal count and twelve pips.
  const count=f.album.toString(2).replace(/0/g,'').length;
  const al=`${count}/12`,alSize=h*.3,aw=measure(al,alSize),ag=h*.3;
  const rightX=w-x0-aw;
  num(al,rightX,h*.36,alSize,'#ffe09a','left');
  glyph(c,6,rightX-ag*.55,h*.38,ag*.55);
  const albumStart=rightX-ag*.95;
  if(w>360){
    const bar=Math.min(w*.16,aw+ag);
    for(let i=0;i<12;i++){
      c.fillStyle=f.album&(1<<i)?COLORS[Math.floor(i/3)]:'#47606a';
      c.fillRect(rightX+i*bar/12,h*.64,bar/12-h*.012,h*.13);
    }
  }
  const rightStart=rightX-ag*1.15;
  // Centre: stage icon, progress, optional stage timer and tide timer.
  const prog=`${f.progress}/${f.target}`,pSize=h*.34,pw=measure(prog,pSize);
  const iconSize=d*.72,gap=h*.1;
  const leftTimer=f.left?String(Math.ceil(f.left/1000)):'';
  const tideTimer=f.tide>0?String(Math.ceil(f.tide/1000)):'';
  const tSize=h*.3;
  const tw=leftTimer?measure(leftTimer,tSize):0;
  const ww=tideTimer?measure(tideTimer,tSize):0;
  let total=iconSize+gap+pw;
  if(leftTimer)total+=h*.26+h*.05+tw;
  if(tideTimer)total+=h*.28+h*.05+ww;
  let x=leftEnd+((rightStart-leftEnd)-total)*.5;
  if(x<leftEnd+h*.04)x=leftEnd+h*.04;
  glyph(c,f.stage,x+iconSize*.5,h*.5,iconSize*.5);
  x+=iconSize+gap;
  num(prog,x,h*.5,pSize,'#fff6df','left');
  x+=pw;
  if(leftTimer){
    x+=h*.12;
    glyph(c,5,x+h*.14,h*.5,h*.28);
    x+=h*.26+h*.05;
    num(leftTimer,x,h*.5,tSize,'#8ff5ef','left');x+=tw;
  }
  if(tideTimer){
    x+=h*.12;
    glyph(c,4,x+h*.15,h*.5,h*.34);
    x+=h*.28+h*.05;
    num(tideTimer,x,h*.5,tSize,'#8ff5ef','left');
  }
}
export function gallery(sheet:HTMLCanvasElement,f:Festival,score?:()=>number){
  const book=document.createElement('section');book.id='lantern-book';
  const line=(s:string)=>{const p=document.createElement('small');p.textContent=s;book.append(p);};
  const iconSvg=(paths:string)=>`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths}"/></svg>`;
  const controls=document.createElement('section');controls.id='lantern-options';
  for(const [key,name] of [['auto','Auto spin'],['turbo','Turbo reels']] as const){
    const toggle=document.createElement('button');toggle.type='button';toggle.id='lantern-'+key;
    const paint=()=>{toggle.textContent=name+(f[key]?' · On':' · Off');toggle.setAttribute('aria-pressed',String(f[key]));};
    toggle.onclick=()=>{f.setOption(key,!f[key]);paint();};paint();controls.append(toggle);
  }
  const dark=document.createElement('button');dark.type='button';dark.id='lantern-dark';
  const paintDark=()=>{dark.innerHTML=iconSvg(f.dark?'M12 3v2m0 14v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M3 12h2m14 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z':'M20 14.5A8 8 0 0 1 9.5 4 7 7 0 1 0 20 14.5Z');dark.setAttribute('aria-label','Dark mode');dark.setAttribute('aria-pressed',String(f.dark));dark.title='Dark mode';};
  dark.onclick=()=>{f.setDark(!f.dark);paintDark();};paintDark();controls.append(dark);
  book.append(controls);
  const audio=document.createElement('section');audio.id='lantern-audio';
  const slider=(key:'sfx',icon:string)=>{
    const label=document.createElement('label');label.className='lantern-slider';
    label.innerHTML=iconSvg(icon);
    const input=document.createElement('input');input.type='range';input.min='0';input.max='100';input.step='5';
    input.id='lantern-'+key;input.value=String(Math.round(f[key]*100));input.setAttribute('aria-label','Sound effects volume');
    const out=document.createElement('output');out.textContent=input.value;
    input.oninput=()=>{out.textContent=input.value;f.setSfx(Number(input.value)/100);};
    label.append(input,out);audio.append(label);
  };
  slider('sfx','M4 9h4l5-4v14l-5-4H4Z M16 9q3 3 0 6m3-9q6 6 0 12');
  book.append(audio);
  const hi=document.createElement('section');hi.id='lantern-score';
  const initials=document.createElement('input');initials.id='lantern-initials';initials.maxLength=3;initials.value=f.initials;
  initials.setAttribute('aria-label','High score initials');initials.autocomplete='off';initials.spellcheck=false;
  initials.oninput=()=>{initials.value=initials.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,3);f.setInitials(initials.value);};
  const submit=document.createElement('button');submit.type='button';submit.id='lantern-submit';submit.title='Submit high score';
  submit.innerHTML=iconSvg('M8 21h8m-4-4v4M6 4h12v5a6 6 0 0 1-12 0V4Z M6 6H4a3 3 0 0 0 3 4 M18 6h2a3 3 0 0 1-3 4');
  submit.setAttribute('aria-label','Submit high score');
  const best=document.createElement('small');best.id='lantern-best';
  const renderScores=()=>{best.textContent=f.scores.map(s=>`${s.name} ${s.value}`).join(' · ');};
  submit.onclick=()=>{f.submitScore(score?score():0);renderScores();};
  renderScores();hi.append(initials,submit,best);book.append(hi);
  line('Lucky 7s · Every 10 clean words earn a spin. Auto off lets you tap the left machine. Turbo changes speed, not prizes.');
  line('Center row only. Any pair: +3 bank. Three 7s: +50 and a tower. Clovers: a Koi. Cherries: 6 drops. BARs: a tower. Bells: 2 balls. Diamonds: +20.');
  line('Claw: 10 bank per grab. Common: 4 drops. Rare: 10 drops, a Koi and a ball. Keycard: one of three colours; all three open the vault for +100, a tower and 3 spins.');
  line('Clean words charge the next seal: white 1, teal 2, gold 3. At 4 the word becomes a gift coin. Only the center chute opens it.');
  const label=document.querySelector('#koi-rules label')!;
  const original=label.textContent;label.textContent='Lantern Festival · Gift album';
  const status=document.createElement('small');status.setAttribute('role','status');book.append(status);
  const tiles=GIFTS.map(([name,prize],id)=>{
    if(id%3===0){const title=document.createElement('b');title.textContent=FAMILIES[id/3];book.append(title);}
    const tile=document.createElement('button'),image=document.createElement('canvas');image.width=image.height=80;
    tile.type='button';tile.onclick=()=>{if(f.wish(id))update();};
    icon(image.getContext('2d')!,sheet,id,0,0,80);
    const reward=document.createElement('small');reward.textContent=prize;
    tile.append(image,name,reward);book.append(tile);return tile;
  });
  line('Each new set pays 25. All twelve: 100, a tower and 3 spins. Duplicates pay their prize plus 2. Only your album, scores and settings are saved on this browser.');
  line('Voyage: 6 clean words launch 10 drops. Bank 8 coins in 18s for 2 balls. Finish 2 balls in 20s for a spin. Stop all three reels within 24s for a wish recharge and Tide (+1 per center coin for 12s).');
  line('Finales repeat in order: Wind gives a tower and a Koi, Sea gives 3 Koi, Garden adds 30 and a Koi, Sky extends Tide to 18s and gives a Koi.');
  line('HOLD holds the pusher. TILT nudges the bed with a cooldown. CLAW buys a grab. None of them guarantees a payout.');
  const journal=document.createElement('small');journal.style.whiteSpace='pre-line';
  book.append(journal);
  label.after(book);
  document.body.classList.toggle('lantern-dark',f.dark);
  let previous='';
  function update(){
    const key=`${f.album}:${f.chosen}:${f.wishReady}:${f.revision}:${f.cards}`;
    if(previous===key)return;previous=key;
    journal.textContent=f.history.length?['Recent events',...f.history].join('\n'):'';
    status.textContent=!f.wishReady?'Finish a Voyage to recharge your wish.':f.chosen<0?
      'Wish ready. Pick the next seal below, then push it into the center.':`Next seal: ${GIFTS[f.chosen][0]}. Select again to cancel.`;
    tiles.forEach((tile,i)=>{
      const owned=!!(f.album&(1<<i));tile.classList.toggle('owned',owned);
      tile.disabled=!f.wishReady;tile.setAttribute('aria-pressed',String(f.chosen===i));
      tile.querySelector('canvas')!.setAttribute('aria-label',owned?'Collected':'Missing');
    });
  }
  return {update,dispose(){book.remove();label.textContent=original;document.body.classList.remove('lantern-dark');}};
}

// Classic fruit-machine reel faces, drawn once and shared by the cabinet.
export const SLOT_NAMES = ['Seven','Clover','Cherry','BAR','Bell','Diamond'] as const;
export function slotSheet(){
  const sheet=document.createElement('canvas');sheet.width=768;sheet.height=128;
  const c=sheet.getContext('2d')!;
  for(let id=0;id<6;id++){
    c.save();c.translate(id*128+64,64);c.lineJoin='round';c.lineCap='round';
    c.shadowColor='#5c2c0b66';c.shadowBlur=7;c.shadowOffsetY=5;
    if(id===0){ // seven
      const p=new Path2D('M-42 -48 H44 V-24 L12 50 H-25 L8 -18 H-42 Z');
      const g=c.createLinearGradient(-30,-45,30,45);g.addColorStop(0,'#ff6847');g.addColorStop(.45,'#e52424');g.addColorStop(1,'#b30d18');
      c.fillStyle=g;c.fill(p);c.shadowColor='transparent';
      c.lineWidth=8;c.strokeStyle='#5b0a11';c.stroke(p);
      c.lineWidth=3;c.strokeStyle='#ffe2a4';c.stroke(p);
      c.save();c.globalCompositeOperation='screen';c.globalAlpha=.45;
      c.beginPath();c.moveTo(-28,-37);c.lineTo(-8,-37);c.lineTo(-22,28);c.strokeStyle='#fff';c.lineWidth=5;c.stroke();c.restore();
    } else if(id===1){ // clover
      const leaf=()=>{
        c.beginPath();c.moveTo(0,-3);c.bezierCurveTo(-38,-8,-33,-50,0,-42);
        c.bezierCurveTo(33,-50,38,-8,0,-3);c.closePath();
        const g=c.createLinearGradient(-22,-46,20,-8);g.addColorStop(0,'#b8f778');g.addColorStop(.42,'#37c64c');g.addColorStop(1,'#0b7a3b');
        c.fillStyle=g;c.fill();c.lineWidth=5;c.strokeStyle='#064f2f';c.stroke();
      };
      for(let k=0;k<4;k++){c.save();c.rotate(Math.PI/4+k*Math.PI/2);leaf();c.restore();}
      c.shadowColor='transparent';
      c.beginPath();c.moveTo(2,6);c.quadraticCurveTo(15,30,5,51);
      c.strokeStyle='#0b5a34';c.lineWidth=8;c.stroke();
      c.strokeStyle='#51d566';c.lineWidth=3;c.stroke();
      c.beginPath();c.arc(0,0,7,0,Math.PI*2);c.fillStyle='#0d6d38';c.fill();
    } else if(id===2){ // cherries
      c.shadowColor='transparent';
      c.strokeStyle='#0d5b35';c.lineWidth=7;
      c.beginPath();c.moveTo(-18,6);c.quadraticCurveTo(-8,-28,4,-43);c.stroke();
      c.beginPath();c.moveTo(20,6);c.quadraticCurveTo(18,-24,4,-43);c.stroke();
      c.beginPath();c.ellipse(25,-42,16,9,-.48,0,Math.PI*2);c.fillStyle='#42bd54';c.fill();
      c.lineWidth=4;c.strokeStyle='#0a5b31';c.stroke();
      for(const [x,y,r] of [[-22,24,25],[22,22,23]] as const){
        const g=c.createRadialGradient(x-8,y-9,3,x,y,r);
        g.addColorStop(0,'#ffb4a2');g.addColorStop(.38,'#f0362f');g.addColorStop(.78,'#c01120');g.addColorStop(1,'#6e0714');
        c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=g;c.fill();
        c.lineWidth=5;c.strokeStyle='#5c0711';c.stroke();
        c.beginPath();c.ellipse(x-8,y-10,7,3.5,-.5,0,Math.PI*2);c.fillStyle='#fff';c.globalAlpha=.65;c.fill();c.globalAlpha=1;
      }
    } else if(id===3){ // BAR
      c.beginPath();c.roundRect(-50,-28,100,56,9);
      const g=c.createLinearGradient(0,-28,0,28);g.addColorStop(0,'#24202b');g.addColorStop(.5,'#0d0a12');g.addColorStop(1,'#3a2431');
      c.fillStyle=g;c.fill();c.shadowColor='transparent';
      c.lineWidth=7;c.strokeStyle='#f3b442';c.stroke();
      c.lineWidth=2;c.strokeStyle='#fff0a0';c.stroke();
      c.font='900 40px Inter, Arial Black, sans-serif';c.textAlign='center';c.textBaseline='middle';
      c.fillStyle='#ffe49a';c.fillText('BAR',0,2);
    } else if(id===4){ // bell
      c.beginPath();c.moveTo(-31,30);c.bezierCurveTo(-26,13,-24,0,-21,-10);
      c.bezierCurveTo(-15,-37,15,-37,21,-10);c.bezierCurveTo(24,0,26,13,31,30);c.closePath();
      const g=c.createLinearGradient(-28,-35,28,30);g.addColorStop(0,'#fff7b4');g.addColorStop(.35,'#ffd54c');g.addColorStop(.72,'#e79a1d');g.addColorStop(1,'#9a550e');
      c.fillStyle=g;c.fill();c.shadowColor='transparent';
      c.lineWidth=5;c.strokeStyle='#6c3a09';c.stroke();
      c.beginPath();c.roundRect(-37,26,74,14,7);c.fillStyle='#f0b534';c.fill();c.lineWidth=5;c.strokeStyle='#6c3a09';c.stroke();
      c.beginPath();c.arc(0,-39,7,0,Math.PI*2);c.fillStyle='#ffd24f';c.fill();c.lineWidth=4;c.strokeStyle='#6c3a09';c.stroke();
      c.beginPath();c.arc(0,44,9,0,Math.PI*2);c.fillStyle='#c77712';c.fill();c.lineWidth=4;c.strokeStyle='#6c3a09';c.stroke();
      c.beginPath();c.moveTo(-16,-8);c.quadraticCurveTo(-13,-24,-4,-29);c.strokeStyle='#fff9d6';c.lineWidth=4;c.globalAlpha=.8;c.stroke();c.globalAlpha=1;
    } else { // diamond
      const crown=new Path2D('M-30 -44 H30 L49 -22 L0 49 L-49 -22 Z');
      c.fillStyle='#2ec9e8';c.fill(crown);c.shadowColor='transparent';
      c.lineWidth=5;c.strokeStyle='#063b58';c.stroke(crown);
      const facets=[
        ['#b9f7ff',-30,-44,-10,-44,0,-22,-49,-22],
        ['#55e0f2',-10,-44,10,-44,0,-22],
        ['#35b9db',10,-44,30,-44,49,-22,0,-22],
        ['#7ae5f5',-49,-22,0,-22,0,49],
        ['#1d82ad',0,-22,49,-22,0,49]
      ] as const;
      for(const [color,...v] of facets){
        c.beginPath();c.moveTo(v[0],v[1]);for(let k=2;k<v.length;k+=2)c.lineTo(v[k],v[k+1]);c.closePath();c.fillStyle=color;c.fill();
      }
      c.beginPath();c.moveTo(-49,-22);c.lineTo(49,-22);c.moveTo(0,-22);c.lineTo(0,49);c.moveTo(-10,-44);c.lineTo(0,-22);c.lineTo(10,-44);
      c.strokeStyle='#0b5270';c.lineWidth=2;c.stroke();
      c.beginPath();c.moveTo(-35,-15);c.lineTo(-17,-36);c.lineTo(-5,-36);c.strokeStyle='#ffffffcc';c.lineWidth=4;c.stroke();
    }
    c.restore();
  }
  return sheet;
}
// The paper ribs light individually as each family is collected.
export function lanterns(c:CanvasRenderingContext2D,w:number,h:number,f:Festival){
  for(let family=0;family<4;family++){
    const inner=family===1 || family===2;
    const x=w*[.06,.18,.82,.94][family],y=h*(inner?.48:.615);
    const size=Math.min(w*.046,h*.19);
    c.save();c.translate(x,y);c.scale(size,size);
    c.lineWidth=.035;c.strokeStyle='#c39855';
    const cord=c.createLinearGradient(0,-y/size,0,-.96);
    cord.addColorStop(0,'#c3985500');cord.addColorStop(1,'#c39855');c.strokeStyle=cord;
    c.beginPath();c.moveTo(0,-y/size);c.lineTo(0,1.42);c.stroke();
    const color=COLORS[family];
    const complete=!!(f.sets&(1<<family));
    if(complete || f.tide){c.shadowBlur=size*.65;c.shadowColor=color;}
    const paper=c.createRadialGradient(0,-.18,.1,0,0,1.1);
    paper.addColorStop(0,complete?'#fff5ad':color);paper.addColorStop(1,'#29132a');
    c.fillStyle=paper;c.beginPath();c.roundRect(-.71,-.92,1.42,1.84,.62);c.fill();
    c.shadowBlur=0;c.strokeStyle='#290e275e';
    for(let i=-3;i<=3;i++){
      if(!i)continue;
      c.beginPath();c.moveTo(-.62,i*.2);c.lineTo(.62,i*.2);c.stroke();
    }
    c.fillStyle='#ffcd75';
    for(const dy of [-.99,.85,1.35])c.fillRect(-.4,dy,.8,.105);
    for(let i=0;i<3;i++){
      c.beginPath();c.arc((i-1)*.39,-.07,.145,0,Math.PI*2);
      c.fillStyle=f.album&(1<<(3*family+i))?'#fffac3':'#23162c';c.fill();
    }
    c.restore();
  }
}