import type { KoiRun } from './koi-engine.js';

// Separate drum strips. Each index is a physical stop; only the centre row pays.
export const STRIPS=[
  [0,2,4,1,3,5,2,4,1,5,3,2],
  [0,4,2,3,5,1,4,2,1,3,2,5],
  [0,5,3,4,2,1,5,2,3,1,4,2]
];
export class Slots {
  position=[1,3,5];
  stopped=3;busy=false;resolved=0;bounces=0;result='';
  private from=[0,0,0];private travel=[0,0,0];
  private age=0;private speed=1;
  constructor(private random:()=>number=Math.random){}
  get line(){return this.position.map((p,i)=>STRIPS[i][Math.round(p)%12]);}
  start(r:KoiRun){
    if(this.busy || !r.spins)return false;
    this.speed=r.festival?.turbo?3:Math.min(3,1+(r.spins-1)*.32);
    this.busy=true;this.stopped=0;this.result='';this.age=0;r.spins--;
    for(let i=0;i<3;i++){
      this.from[i]=this.position[i];
      const stop=Math.floor(this.random()*12);
      this.travel[i]=12+i*4+(stop-this.from[i]-i*4+24)%12;
    }
    return true;
  }
  update(dt:number,r:KoiRun){
    if(!(dt>0) || !Number.isFinite(dt))return;
    if(!this.busy && (!r.festival?.auto || !this.start(r)))return;
    this.age+=Math.min(.067,dt)*this.speed;
    if(this.stopped===3){if(this.age>=2.16)this.busy=false;return;}
    for(let i=this.stopped;i<3;i++){
      const t=Math.min(1,this.age/(.82+i*.32));
      this.position[i]=(this.from[i]+this.travel[i]*t*(2-t))%12;
      if(t===1){this.stopped++;this.bounces++;}
    }
    if(this.stopped<3)return;
    const [a,b,c]=this.line;
    if(a===b && b===c){
      switch(a){
        case 0:r.towers++;r.collect(50);this.result='777 +50 & TOWER';break;
        case 1:r.balls+=2;this.result='+2 BALLS';break;
        case 2:r.pending+=6;this.result='+6 DROPS';break;
        case 3:r.collect(20);this.result='+20 BANK';break;
        case 4:r.towers++;this.result='BAR TOWER';break;
        case 5:r.marked++;r.pending++;this.result='CLOVER KOI';break;
      }
    }else if(a===b || b===c || a===c){r.collect(3);this.result='PAIR +3';}
    else this.result='NO MATCH';
    this.resolved++;r.festival?.signal(r,3);
  }
}

// Pocket centres, clockwise from twelve o'clock. Radii are relative to the
// outside of the bowl. Both rendering and contacts use this same layout.
export const POCKETS=['koi','house','ball','house','tower','house','house','house'] as const;
export const TRACK=.873, DIAMOND=.79, FRET=.425, CUP=.359, BALL=.038;
const TAU=Math.PI*2,PITCH=TAU/POCKETS.length,H=1/240;
const wrap=(angle:number,step:number)=>angle-step*Math.round(angle/step);

export class Wheel {
  angle=0; omega=0;
  ball=0; speed=0; radius=TRACK; radial=0;
  bounces=0; resolved=0; pocket=-1;
  result=''; busy=false;
  private hold=0;
  private clock=0;
  private rate=1;
  constructor(private random:()=>number=Math.random) {}

  update(dt:number,run:KoiRun) {
    if(!(dt>0) || !Number.isFinite(dt))return;
    if(!this.busy) {
      if(!run.spins)return;
      this.rate=Math.min(5,1+(run.spins-1)*.84);
      run.spins--;this.busy=true;this.pocket=-1;this.result='';this.clock=0;
      // Randomise only the launch, never a winning pocket or a target angle.
      this.angle%=TAU;this.omega=5.1+this.random()*1.45;
      this.ball=TAU*this.random();this.speed=-13.6-this.random()*4.6;
      this.radius=TRACK;this.radial=0;
    }
    if(this.result) {
      this.hold-=dt;
      if(this.hold<=0)this.busy=false;
      return;
    }
    this.clock+=Math.min(.067,dt)*this.rate;
    while(this.clock>=H && !this.result){this.clock-=H;this.step(run);}
  }
  private step(run:KoiRun) {
    this.omega=Math.max(0,this.omega-H*(1.07+.13*this.omega));
    const offset=wrap(this.ball-this.angle,PITCH);
    this.angle+=H*this.omega;
    if(this.radius>FRET) {
      // Polar acceleration on the sloping track: centrifugal term vs. gravity.
      this.radial+=H*(this.speed*this.speed*this.radius-18-3.1*this.radial);
      this.speed+=H*(-.49-2*this.radial/this.radius)*this.speed;
      this.radius+=H*this.radial;
      if(this.radius>TRACK){this.radius=TRACK;this.radial=0;}
      this.ball+=H*this.speed;
      // Eight fixed diamonds deflect the ivory ball on the way down the bowl.
      const x=wrap(this.ball,TAU/8)*this.radius,y=this.radius-DIAMOND;
      const d=Math.hypot(x,y);
      if(d<.059 && d>0) {
        const impulse=(this.speed*this.radius*x+this.radial*y)/d;
        if(impulse<0) {
          this.speed-=1.62*impulse*x/(d*this.radius);
          this.radial-=1.62*impulse*y/d;
          this.bounces++;
        }
      }
      return;
    }
    // In the pocket ring the ball can skate across raised brass dividers
    // while it has enough radial energy. Deeper hits bounce in the rotor frame.
    this.radial+=H*(190*(CUP-this.radius)-13*this.radial);
    this.radius=Math.min(FRET,this.radius+this.radial*H);
    let relative=this.speed-this.omega;
    relative-=H*(relative*5.7+offset*101);
    let next=offset+H*relative;
    const side=Math.sign(next),reach=PITCH/2-BALL/this.radius*.77;
    if(Math.abs(next)>reach && side*relative>0) {
      if(this.radius>FRET-.04 && Math.abs(relative)>3.5) {
        if(Math.abs(next)>PITCH/2){relative*=.83;this.radial*=.83;this.bounces++;}
      } else {
        next=reach*side;
        relative*=-.52;this.bounces++;
      }
    }
    this.speed=relative+this.omega;
    this.ball+=next-offset+H*this.omega;
    if(this.omega || Math.abs(this.speed)>.012 || Math.abs(next)>.005 || Math.abs(this.radial)>.02)return;
    const index=Math.round((this.ball-this.angle)/PITCH);
    this.pocket=(index%POCKETS.length+POCKETS.length)%POCKETS.length;
    switch(POCKETS[this.pocket]) {
      case 'koi': run.pending++;run.marked++;this.result='KOI ×25';break;
      case 'tower': run.towers++;this.result='+1 TOWER';break;
      case 'ball': run.balls++;this.result='+1 BALL';break;
      case 'house': this.result='HOUSE';break;
    }
    this.resolved++;
    this.hold=run.spins>4?.56:run.spins?.94:1.45;
  }
}

// Physics and artwork use the same local 100 x 100 playfield. A scored
// lane is determined by the actual exit, not by a preselected animation.
export const BUMPERS=[[31,27,9],[69,27,9],[50,48,8],[15,48,3],[85,48,3]] as const;
export const BAT=23, HINGE=19, AXIS=70, RADIUS=3.8;
export const CUTS=[35,65];
const STEP=1/120;
type Ball={x:number;y:number;vx:number;vy:number;age:number;hits:number};

export class PinBoard {
  readonly balls:Ball[]=[];
  readonly light=BUMPERS.map(()=>0);
  readonly bats=[.43,.43];
  private pulse=[0,0];
  private serial=0;
  private stepTime=0;
  private launch=0;
  private keyId=0;
  private remaining=0;
  receipt='';
  reward:''|'spin'|'drops'='';
  amount=0;
  scored=0;
  bumps=0;
  returns=0;
  lane=-1;

  update(dt:number,run:KoiRun) {
    if(!(dt>0) || !Number.isFinite(dt))return;
    if(this.keyId!==run.keyId && !this.balls.some(b=>b.age>5)) {
      this.keyId=run.keyId;
      const bat=this.keyId%2;
      if(this.pulse[bat]<=0)this.pulse[bat]=.245;
    }
    const rate=1+Math.min(run.festival?2.75:1.25,Math.max(0,run.balls-1)*.19);
    this.stepTime+=Math.min(.067,dt)*rate;
    while(this.stepTime>=STEP) {this.stepTime-=STEP;this.step(run);}
  }
  private step(run:KoiRun) {
    this.launch-=STEP;
    this.remaining-=STEP;
    if(this.remaining<=0){this.receipt='';this.lane=-1;this.reward='';this.amount=0;}
    for(let i=0;i<2;i++) {
      this.pulse[i]=Math.max(0,this.pulse[i]-STEP);
      this.bats[i]=.43-.98*Math.sin(Math.PI*this.pulse[i]/.245);
    }
    for(let i=0;i<this.light.length;i++)this.light[i]=Math.max(0,this.light[i]-STEP*4.8);
    if(run.balls && this.balls.length<3 && this.launch<=0) {
      this.launch=.48;
      run.balls--;
      const kick=29+this.serial*19%45;
      this.balls.push({x:50,y:7,vx:++this.serial%2?kick:-kick,vy:16,age:0,hits:0});
    }
    for(let i=this.balls.length-1;i>=0;i--) {
      const b=this.balls[i];
      b.age+=STEP;b.vy+=STEP*155;
      b.x+=b.vx*STEP; b.y+=b.vy*STEP;
      if(b.x<7 || b.x>93) {b.vx*=-.82;b.x=Math.max(7,Math.min(93,b.x));}
      if(b.y<6){b.vy=Math.abs(b.vy)*.73;b.y=6;}
      for(let j=0;j<BUMPERS.length;j++) {
        const [x,y,radius]=BUMPERS[j];
        if(this.bounce(b,x,y,radius+RADIUS,b.age>3?.45:.76)) {
          this.light[j]=1;this.bumps++;
          if(b.age<1.4) {b.vx+=(b.x>x?1:-1)*14;b.vy-=22;}
        }
      }
      for(let j=0;j<2;j++) {
        const side=j?-1:1, pivot=j?100-HINGE:HINGE;
        const dx=side*Math.cos(this.bats[j]),dy=Math.sin(this.bats[j]);
        const t=Math.max(0,Math.min(BAT,(b.x-pivot)*dx+(b.y-AXIS)*dy));
        const x=pivot+t*dx, y=AXIS+t*dy;
        if(this.bounce(b,x,y,2.4+RADIUS,.35) && b.y<y && this.pulse[j]>.09 && b.hits<2) {
          b.vy=-79-1.4*t; b.vx+=side*(20+t);
          b.hits++;this.returns++;
          if(this.returns%6===0)run.towers++;
        }
      }
      if(b.y>=87) {
        this.balls.splice(i,1);this.scored++;this.remaining=1;run.festival?.signal(run,2);
        this.lane=b.x<CUTS[0]?0:b.x>CUTS[1]?2:1;
        if(this.lane===1) { run.spins++;this.receipt='+1 SPIN';this.reward='spin';this.amount=1; }
        else {run.pending+=3;this.receipt='+3 DROPS';this.reward='drops';this.amount=3;}
      }
    }
  }
  private bounce(b:Ball,x:number,y:number,r:number,k:number) {
    const dx=b.x-x,dy=b.y-y, d2=dx*dx+dy*dy;
    if(d2>=r*r)return false;
    const d=Math.sqrt(d2)||.001, nx=dx/d,ny=dy/d;
    b.x=x+nx*r;b.y=y+ny*r;
    const normal=nx*b.vx+ny*b.vy;
    if(normal>=0)return false;
    b.vx-=(1+k)*normal*nx;b.vy-=(1+k)*normal*ny;
    return normal< -2;
  }
}