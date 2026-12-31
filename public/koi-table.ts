import type { Frame } from './koi-art.js';
import type { KoiRun } from './koi-engine.js';
import type { PhysXPusherWorld } from './pusher-physx.js';

// One unit = one coin diameter. Y is height, +Z runs towards the player.
export const WIDTH=20.65, EDGE=12.88, THICK=.16, CAPACITY=1024;
// Two spare stacks for the Festival loader. Loose feed cannot use this space.
export const FESTIVAL_CAPACITY=CAPACITY+80;
export const PAY_WIDTH=WIDTH*.34;
export const MEDAL={facets:32,bevel:.012,grip:0.53,slide:0.43,bed:0.09};
export const HEIGHT=1.31;
const DT=1/120, STROKE=3, HZ=.46;
const LANES=[-8.74,8.74,-5.4,5.4], LOAD_Z=1.45;
const SIDES=5, ROWS=8, TOWER_SIZE=SIDES*ROWS;
export type Medal = {
  id:number; x:number; y:number; z:number; qx:number; qy:number; qz:number; qw:number;
  gift?:number; value:number; tower:number; exit:0|1|-1;
  word?:string; age:number; origin?:KoiRun['mints'][number];
};

export class KoiTable {
  readonly disks:Medal[]=[];
  face=STROKE;
  lost=0;
  won=0;
  built=0;
  private lane=0;
  private feedWait=.12;
  private volleyWait=0;
  private volleyIndex=0;
  private loading:number[]=[];
  private loadTick=0;
  building=0;
  private px:PhysXPusherWorld['imports'];
  private ram:number;
  private clock=0;
  private phase=0;
  private tiltCool=0;
  holding=false;
  private pose:Float32Array;
  constructor(private world:PhysXPusherWorld,private payout:(x:number,value:number)=>void) {
    const memory=new WebAssembly.Memory({initial:1});
    world.setMemory(memory);
    this.pose=new Float32Array(memory.buffer,0,7);
    const p=this.px=world.imports;
    world.useMedals(MEDAL);
    if(!p.px_init(-150))throw new Error('Cannot start the coin table');
    const mid=WIDTH/2;
    p.px_box(mid,-.24,EDGE/2,mid,.24,EDGE/2,0,0);
    this.ram=p.px_box(mid,HEIGHT/2,STROKE/2,mid-.005,HEIGHT/2-.003,STROKE/2,0,1);
    // The rear stop clears the sliding block. Its side guides end at the open gutters.
    p.px_box(mid,HEIGHT+2,-.12,mid,1.99,.12,0,0);
    for(const x of [-.12,WIDTH+.12])p.px_box(x,1.5,1.54,.12,1.5,1.54,0,0);
    this.opening(mid-6.25,6.6,1,6,9);
    this.opening(mid+6.25,6.6,2,6,9);
    this.opening(mid,8.48,3,5,6);
    // Oblique grain directions, clipped to the actual cabinet. The rear
    // face cannot transmit a push down twenty identical parallel files.
    let seed=217;
    const draw=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const fill=(angle:number,count:number,level:number)=>{
      const seats:{x:number;z:number;order:number}[]=[];
      for(let j=-13;j<=13;j++)for(let i=-16;i<=16;i++){
        const u=(i+(j&1)*.5)*1.034,v=j*.9;
        const x=mid+u*Math.cos(angle)-v*Math.sin(angle)+.018*draw();
        const z=7.68+u*Math.sin(angle)+v*Math.cos(angle)+.018*draw();
        if(x<.51 || x>WIDTH-.51 || z<3.54 || z>12.41-level*.42)continue;
        if(level>=2 && this.disks.some(c=>c.tower && (c.x-x)**2+(c.z-z)**2<1.025**2))continue;
        seats.push({x,z,order:draw()});
      }
      if(seats.length<count)throw Error(`Short bed: ${seats.length} < ${count}`);
      seats.sort((a,b)=>a.order-b.order);
      for(const {x,z} of seats.slice(0,count))this.add(x,(level+.5)*THICK+.002*(level+1),z);
    };
    fill(.247,168,0);fill(-.41,154,1);fill(.12,24,2);
  }
  private add(x:number,y:number,z:number,tower=0,value=1) {
    const id=this.px.px_coin(x,y,z,.5,THICK,.035);
    if(!id)throw new Error('Coin creation failed');
    this.px.px_config(id,0,.05,.15,1);
    const a=id*1.19998,qy=Math.sin(a),qw=Math.cos(a);
    this.px.px_place(id,x,y,z,0,qy,0,qw);
    const c:Medal={id,x,y,z,qx:0,qy,qz:0,qw,value,tower,exit:0,age:0};
    this.disks.push(c);
    return c;
  }
  // Opening towers rest on the two loose layers. Each new ring is laid on
  // the exposed floor or on its previous ring. All discs are ordinary actors.
  private ring(x:number,z:number,id:number,sides:number,rows:number,row:number,base:number) {
    const radius=.509/Math.sin(Math.PI/sides);
    const y=base+(row+.5)*THICK+.007+row*.001;
    for(let i=0;i<sides;i++) {
      const a=(2*i+row%2+(base===0?1:0))*Math.PI/sides;
      const value=row===rows-1 && i%2===0 ? (id%3===0?5:3):1;
      this.add(x+Math.sin(a)*radius,y,z+Math.cos(a)*radius,id,value);
    }
  }
  private opening(x:number,z:number,id:number,sides:number,rows:number) {
    for(let row=0;row<rows;row++)this.ring(x,z,id,sides,rows,row,2*THICK);
  }
  // The return stroke alone makes room. Reserve a clear footprint before
  // starting; a blocked lane never consumes a tower credit.
  private occupied2D(x:number,z:number,r2:number) {
    const disks=this.disks;
    for(let i=0;i<disks.length;i++){const c=disks[i];const dx=x-c.x,dz=z-c.z;if(dx*dx+dz*dz<r2)return true;}
    return false;
  }
  private occupied3D(x:number,y:number,z:number,r2:number) {
    const disks=this.disks;
    for(let i=0;i<disks.length;i++){const c=disks[i];const dx=x-c.x,dy=y-c.y,dz=z-c.z;if(dx*dx+dy*dy+dz*dz<r2)return true;}
    return false;
  }
  private loadTowers(run:KoiRun) {
    if(this.phase>=.46 && this.phase<.46+DT*HZ) {
      const start=this.built%LANES.length;
      const cap=run.festival||run.jackpot?FESTIVAL_CAPACITY:CAPACITY;
      for(let i=0;i<LANES.length && run.towers;i++) {
        if(this.disks.length+this.building+TOWER_SIZE>cap-20)break;
        const x=WIDTH/2+LANES[(start+i)%LANES.length];
        if(this.occupied2D(x,LOAD_Z,1.91**2))continue;
        // Festival and Jackpot can launch several reward streams during the same stroke.
        // Lay all eight free courses in the checked volume before simulating.
        if(run.festival||run.jackpot){
          for(let row=0;row<ROWS;row++)this.ring(x,LOAD_Z,this.built+4,SIDES,ROWS,row,0);
          this.built++;run.towers--;continue;
        }
        this.loading.push(x);
        this.building+=TOWER_SIZE;
        run.towers--;
      }
      this.loadTick=0;
    }
    if(!this.loading.length || this.loadTick++%3)return;
    const row=Math.floor((this.loadTick-1)/3);
    for(const [i,x] of this.loading.entries()) {
      this.ring(x,LOAD_Z,this.built+4+i,SIDES,ROWS,row,0);
      this.building-=SIDES;
    }
    if(row===ROWS-1) {
      this.built+=this.loading.length;
      this.loading.length=0;
    }
  }
  // Invert the cabinet projection at the throat, not at screen centre. The
  // body keeps its identity from the final space through impact to settlement.
  private mint(run:KoiRun,frame?:Frame) {
    const m=run.mints[0];
    if(!m || this.disks.length+this.building>=(run.festival||run.jackpot?FESTIVAL_CAPACITY:CAPACITY))return;
    for(const z of [1.32,2.4,.62]) {
      const scale=frame?frame.unit*frame.magnify(z):1;
      const x=WIDTH/2+(m.x-.5)*(frame?frame.w/scale:WIDTH);
      const y=frame?(frame.y(z)-m.y*frame.h)/(.84*scale):7;
      if(this.occupied3D(x,y,z,1.06))continue;
      const c=this.add(x,y,z,0,m.tier==='gold'?5:m.tier==='silver'?3:1);
      if(m.gift!==undefined)c.gift=m.gift;
      c.word=m.text;c.origin=m;
      c.qx=Math.sin(.56);c.qw=Math.cos(.56);c.qy=0;
      this.px.px_place(c.id,x,y,z,c.qx,0,0,c.qw);
      this.px.px_velocity(c.id,0,0,0,17+2*Math.sin(c.id),2.1,1.3*Math.cos(c.id));
      run.mints.shift();run.pending--;return;
    }
  }
  hold(on:boolean){this.holding=on;}
  tilt(){
    if(this.tiltCool>0)return false;
    this.tiltCool=2.4;
    for(const c of this.disks){
      const sway=Math.sin(c.id*2.399);
      this.px.px_impulse(c.id,sway*.010,.004,.014);
    }
    return true;
  }
  update(dt:number,run:KoiRun,frame?:Frame) {
    if(!(dt>0) || !Number.isFinite(dt))return;
    this.tiltCool=Math.max(0,this.tiltCool-dt);
    this.clock+=Math.min(.067,dt);
    while(this.clock+1e-10>=DT) {
      this.clock-=DT;
      this.mint(run,frame);
      this.step(run);
    }
  }
  // The slot just below the marquee fans the sprint out from the centre.
  // Reserve these credits separately from the loose feed and typed coins.
  private volley(run:KoiRun) {
    if(!run.sprintFeed){this.volleyIndex=this.volleyWait=0;return;}
    this.volleyWait-=DT;
    if(this.volleyWait>0 || this.disks.length+this.building>=CAPACITY-8)return;
    const lane=this.volleyIndex%15;
    const offset=Math.ceil(lane/2)*(lane%2?1:-1);
    const x=WIDTH/2+offset*1.08,y=2.46,z=4.1;
    if(this.occupied3D(x,y,z,1.06))return;
    const koi=run.sprintKoi>0;
    const c=this.add(x,y,z,0,koi?25:1);
    this.px.px_velocity(c.id,offset*.24,-.35,1.15,4,offset*.7,-2.4);
    if(koi){run.sprintKoi--;run.marked--;}
    run.pending--;run.sprintFeed--;
    this.volleyWait=.066;this.volleyIndex++;
  }
  // Feed from a distributor above the common blade, never directly
  // inside the moving stock. Backpressure retains unaccepted credits.
  private feed(run:KoiRun) {
    if(run.pending<=run.mints.length+run.sprintFeed || this.disks.length+this.building>=CAPACITY-8)return;
    this.feedWait-=DT;
    if(this.feedWait>0)return;
    for(let i=0;i<20;i++) {
      const n=this.lane++,x=.635+(n*7%20)*1.02;
      if(Math.abs(x-WIDTH/2)>5.8 || (this.building && Math.abs(x-WIDTH/2)>2.7))continue;
      const z=1.48+.77*Math.sin(n*2.39),y=1.86+.16*Math.cos(n*3.1);
      if(this.occupied3D(x,y,z,1.035))continue;
      const koi=run.marked>run.sprintKoi;
      const c=this.add(x,y,z,0,koi?25:1);
      this.px.px_velocity(c.id,0,-.8,.65,1.8*Math.sin(n),.7,1.1*Math.cos(n));
      if(koi)run.marked--;
      run.pending--;this.feedWait=.036;return;
    }
  }
  private step(run:KoiRun) {
    const p=this.px,a=this.pose;
    if(!this.holding){
      this.phase=(this.phase+DT*HZ)%1;
      this.loadTowers(run);
    }
    this.volley(run);
    this.feed(run);
    this.face=STROKE*.5*(1+Math.cos(this.phase*2*Math.PI));
    p.px_target(this.ram,WIDTH/2,HEIGHT/2,this.face-STROKE/2,0,0,0,1);
    p.px_step(DT);
    for(let i=this.disks.length-1;i>=0;i--) {
      const c=this.disks[i];
      c.age+=DT;
      if(c.age>.22 && c.origin){c.origin=undefined;c.word=undefined;}
      p.px_pose(c.id,0);
      c.x=a[0];c.y=a[1];c.z=a[2];c.qx=a[3];c.qy=a[4];c.qz=a[5];c.qw=a[6];
      // Latch the first unsupported edge, not the position at the bottom of
      // the well. A token can drift sideways or tumble across a corner.
      if(!c.exit && (c.z>=EDGE || c.x<0 || c.x>WIDTH))
        c.exit=c.z>=EDGE && Math.abs(c.x-WIDTH/2)<PAY_WIDTH/2 ? 1 : -1;
      if(c.y<=-2.2) {
        if(c.exit===1){this.won++;this.payout(c.x,c.value);}
        else this.lost++;
        if(c.exit===1)run.festival?.signal(run,1);
        if(c.gift!==undefined)run.festival?.land(run,c.gift,c.exit===1);
        p.px_remove(c.id);
        this.disks[i]=this.disks[this.disks.length-1];this.disks.pop();
      }
    }
  }
  dispose(){this.world.dispose();}
}