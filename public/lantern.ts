import type {KoiRun} from './koi-engine.js';
import type {Tier} from './pusher-engine.js';

export const GIFTS=[
  ['Cherry','6 drops'],['Bell','2 balls'],['Seven','1 spin'],
  ['Diamond','10 bank'],['Clover','2 koi'],['BAR','1 tower'],
  ['Bell','3 balls'],['Seven','2 spins'],['Cherry','12 drops'],
  ['Diamond','20 bank'],['Clover','3 koi'],['BAR','Tower + spin']
] as const;
export const COLORS=['#ff6179','#41ebd2','#bc93ff','#ffbf47'];
export const FAMILIES=['Wind','Sea','Garden','Sky'];
const KEY='kr_lantern_album_v1';

export class Festival {
  decorate(board:import('./koi-table.js').KoiTable){
    // Use existing top-layer discs, spaced across the lip and tower crowns.
    for(let i=0;i<12;i++){
      const lane=i%3, x=10.325+(lane-1)*6.25;
      const pool=board.disks.filter(c=>c.gift===undefined &&
        (i<3?c.tower===lane+1:!c.tower && c.y>.2));
      const distance=(c:typeof pool[number])=>i<3 ? -c.y :
        (c.x-x-(Math.floor(i/3)-2)*1.6)**2+(c.z-11.45)**2-3*c.y;
      pool.reduce((a,b)=>distance(a)<distance(b)?a:b).gift=i;
    }
  }
  sfx=0.7;
  cards=0;
  safeWins=0;
  random=()=>Math.random();
  album=0;
  charge=0;
  private cursor=0;
  get next(){return this.cursor;}
  mint(tier:Tier) {
    this.charge+=tier==='gold'?3:tier==='silver'?2:1;
    if(this.charge<4)return;
    this.charge-=4;
    const id=this.cursor;
    this.cursor=(this.cursor+1)%GIFTS.length;
    return id;
  }
  duplicates=0;
  finals=0;
  sets=0;
  notice='';
  noticeMs=0;
  opened=0;
  lost=0;
  constructor(private store?:Pick<Storage,'getItem'|'setItem'>){
    try {
      const mask=Number(store?.getItem(KEY));
      if(Number.isInteger(mask) && mask>=0 && mask<=4095)this.album=mask;
    } catch { /* Private browsing can disable storage. */ }
    try{
      const pct=(key:string, fallback:number)=>{
        const v=Number(store?.getItem(key));
        return Number.isFinite(v)&&store?.getItem(key)!==null ? Math.min(100,Math.max(0,v))/100 : fallback;
      };
      this.sfx=pct('kr_lantern_sfx',.7);
      const cards=Number(store?.getItem('kr_lantern_cards'));
      if(Number.isInteger(cards)&&cards>=0&&cards<8)this.cards=cards;
    }catch{/* Defaults remain usable. */}
    for(let i=0;i<4;i++)if(this.complete(i))this.sets|=1<<i;
  }
  private complete(i:number){return ((this.album>>(i*3))&7)===7;}
  readonly history:string[]=[];
  revision=0;
  private show(message:string){
    this.notice=message;this.noticeMs=2100;
    this.history.unshift(message);if(this.history.length>6)this.history.pop();
    this.revision++;
  }
  land(r:KoiRun,id:number,paid:boolean){
    if(!Number.isInteger(id)||!GIFTS[id])return;
    const [name,prize]=GIFTS[id];
    if(!paid){this.lost++;this.show(name+' • gutter');return;}
    this.opened++;
    const bit=1<<id, family=Math.floor(id/3);
    const duplicate=!!(this.album&bit);
    if(duplicate){this.duplicates++;r.collect(2);}
    else {
      this.album|=bit;
      try{this.store?.setItem(KEY,String(this.album));}catch{/* Session collection remains playable. */}
    }
    switch(id){
      case 0:r.pending+=6;break;
      case 1:r.balls+=2;break;
      case 2:r.spins++;break;
      case 3:r.collect(10);break;
      case 4:r.pending+=2;r.marked+=2;break;
      case 5:r.towers++;break;
      case 6:r.balls+=3;break;
      case 7:r.spins+=2;break;
      case 8:r.pending+=12;break;
      case 9:r.collect(20);break;
      case 10:r.pending+=3;r.marked+=3;break;
      case 11:r.towers++;r.spins++;break;
    }
    this.show(`${name} + ${prize}${duplicate?' • +2':''}`);
    if(!duplicate && this.complete(family)){
      this.sets|=1<<family;
      r.collect(25);this.show(FAMILIES[family]+' set • +25');
      if(this.album===4095){
        this.finals++;r.collect(100);r.towers++;r.spins+=3;
        this.show('Full sky • +100, tower, 3 spins');
      }
    }
  }
  stage=0;
  progress=0;
  rounds=0;
  left=0;
  tide=0;
  get target(){return [6,8,2,1][this.stage];}
  get goal(){return ['Clean words','Centre coins','Pinball exits','Reel stop'][this.stage];}
  signal(r:KoiRun,source:number){
    if(this.tide>0 && source===1)r.collect(1);
    if(this.stage!==source || ++this.progress<this.target)return;
    this.progress=0;
    switch(source){
      case 0:this.stage=1;this.left=18000;r.pending+=10;this.show('Launch • 10 drops');break;
      case 1:this.stage=2;this.left=20000;r.balls+=2;this.show('Harbour • 2 balls');break;
      case 2:this.stage=3;this.left=24000;r.spins++;this.show('Beacon • 1 spin');break;
      case 3:
        this.rounds++;this.left=this.stage=0;this.tide=12000;
        // Rotate finales instead of recursively flooding the loader with towers.
        const finale=(this.rounds-1)%4;
        const koi=finale===1?3:1;
        r.marked+=koi;r.pending+=koi;
        if(finale===0)r.towers++;
        if(finale===2)r.collect(30);
        if(finale===3)this.tide=18000;
        this.show(['Tower + Koi','3 Koi','+30 and Koi','18s Tide + Koi'][finale]);break;
    }
  }
  private audioEvent(){
    try{window.dispatchEvent(new CustomEvent('kr-lantern-audio',{detail:{sfx:this.sfx}}));}catch{/* Node or blocked DOM. */}
  }
  setSfx(v:number){
    this.sfx=Math.min(1,Math.max(0,Number.isFinite(v)?v:0));
    try{this.store?.setItem('kr_lantern_sfx',String(Math.round(this.sfx*100)));}catch{/* Session only. */}
    this.audioEvent();
  }
  claw(r:KoiRun){
    if(r.treasure<10)return '';
    r.treasure-=10;
    const roll=this.random();
    if(roll<.2){
      const missing=[0,1,2].filter(i=>!(this.cards&(1<<i)));
      if(missing.length){
        const bit=1<<missing[Math.min(missing.length-1,Math.floor(this.random()*missing.length))];
        this.cards|=bit;
        try{this.store?.setItem('kr_lantern_cards',String(this.cards));}catch{/* Session only. */}
        if(this.cards===7){
          this.cards=0;this.safeWins++;
          try{this.store?.setItem('kr_lantern_cards','0');}catch{/* Session only. */}
          r.collect(100);r.towers++;r.spins+=3;
          return 'safe';
        }
        return 'keycard';
      }
      r.collect(8);return 'bank';
    }
    if(roll<.5){r.pending+=10;r.marked++;r.balls++;return 'rare';}
    r.pending+=4;return 'drops';
  }
  tick(ms:number){
    this.tide=Math.max(0,this.tide-ms);
    if((this.noticeMs=Math.max(0,this.noticeMs-ms))===0)this.notice='';
    if(this.left && (this.left=Math.max(0,this.left-ms))===0){
      this.progress=this.stage=0;this.show('Voyage ended');
    }
  }
  reset(){
    this.history.length=0;this.revision++;
    this.cursor=0;
    this.opened=this.lost=this.duplicates=this.finals=0;
    this.tide=this.charge=this.stage=this.progress=this.left=this.rounds=this.noticeMs=0;
    this.notice='';
  }
}
