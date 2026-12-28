import type { Frame } from './koi-art.js';
import type { KoiRun } from './koi-engine.js';
import type { PhysXPusherWorld } from './pusher-physx.js';

// One unit = one coin diameter. Y is height, +Z runs towards the player.
export const WIDTH=20.65, EDGE=12.88, THICK=.16, CAPACITY=720;
export const PAY_WIDTH=WIDTH*.34;
const DT=1/120, STROKE=2.5, HEIGHT=.78;
const SIDES=5, ROWS=8, TOWER_SIZE=SIDES*ROWS, BED=2*THICK+.004;
type Press={x:number; z:number; base:number; hub:number; id:number; sides:number; rows:number};
export type Medal = {
  id:number; x:number; y:number; z:number; qx:number; qy:number; qz:number; qw:number;
  value:number; tower:number; exit:0|1|-1;
  word?:string; age:number; origin?:KoiRun['mints'][number];
};

export class KoiTable {
  readonly disks:Medal[]=[];
  face=STROKE;
  lost=0;
  won=0;
  built=0;
  private lane=0;
  private volleyWait=0;
  private volleyIndex=0;
  private fed=false;
  private presses:Press[]=[];
  private pressTime=0;
  private nextRow=0;
  // Credits transferred to the active press but not yet made into actors.
  building=0;
  private px:PhysXPusherWorld['imports'];
  private ram:number;
  private clock=0;
  private phase=0;
  private pose:Float32Array;
  constructor(private world:PhysXPusherWorld,private payout:(x:number,value:number)=>void) {
    const memory=new WebAssembly.Memory({initial:1});
    world.setMemory(memory);
    this.pose=new Float32Array(memory.buffer,0,7);
    const p=this.px=world.imports;
    if(!p.px_init(-38))throw new Error('Cannot start the coin table');
    const mid=WIDTH/2;
    p.px_box(mid,-.24,EDGE/2,mid,.24,EDGE/2,0,0);
    this.ram=p.px_box(mid,HEIGHT/2,STROKE/2,mid-.005,HEIGHT/2-.003,STROKE/2,0,1);
    // The rear stop clears the sliding block. Its side guides end at the open gutters.
    p.px_box(mid,HEIGHT+2,-.12,mid,1.99,.12,0,0);
    for(const x of [-.12,WIDTH+.12])p.px_box(x,1.5,1.54,.12,1.5,1.54,0,0);
    for(let row=0;row<11;row++)for(let col=0;col<20;col++) {
      const x=.54+col*1.004+(row%2)*.49,z=3.06+row*.884;
      this.add(x,THICK*.5+.002,z);
      if(row>=2 && row<=8 && col>0 && col<19)this.add(x+.016*Math.sin(row),1.5*THICK+.004,z);
    }
    for(const side of [-1,1])this.install(mid+side*5.9,6.7,6,9);
    this.install(mid,8.48,5,6);
  }
  private add(x:number,y:number,z:number,tower=0,value=1) {
    const id=this.px.px_coin(x,y,z,.5,THICK,.035);
    if(!id)throw new Error('Coin creation failed');
    this.px.px_config(id,0,.76,1,1);
    const a=id*1.19998,qy=Math.sin(a),qw=Math.cos(a);
    this.px.px_place(id,x,y,z,0,qy,0,qw);
    const c:Medal={id,x,y,z,qx:0,qy,qz:0,qw,value,tower,exit:0,age:0};
    this.disks.push(c);
    return c;
  }
  // A mandrel fits in the hollow centre of each tower. The joints grip
  // individual medals, not a visual stack. Removing the mandrel releases all
  // its joints and the disks leave with their instantaneous rigid-body motion.
  private install(x:number,z:number,sides:number,rows:number) {
    const press={x,z,sides,rows,base:BED,id:this.presses.length+1,hub:0};
    this.presses.push(press);
    for(let i=0;i<rows;i++)this.course(press,i);
  }
  private course(p:Press,row:number) {
    if(!row)p.hub=this.px.px_box(p.x,p.base+.1,p.z,.08,.06,.08,0,1);
    const radius=.509/Math.sin(Math.PI/p.sides);
    for(let i=0;i<p.sides;i++) {
      const a=(2*i+row%2)*Math.PI/p.sides;
      const value=row===p.rows-1 && i%2===0 ? (p.id%3===0?5:3):1;
      const c=this.add(p.x+Math.sin(a)*radius,p.base+(row+.5)*THICK+.003+row*.001,
        p.z+Math.cos(a)*radius,p.id,value);
      if(!this.px.px_fixed_joint(p.hub,c.id))throw Error('Tower grip failed');
    }
  }
  // Find the top of the moving stock under a new course. A tipped coin
  // occupies up to a full diameter vertically; its centre alone is not safe.
  private roof(p:Press) {
    let y=BED;
    for(const c of this.disks){
      if(c.tower===p.id || (c.x-p.x)**2+(c.z-p.z)**2>1.91**2)continue;
      const dot=Math.abs(1-2*(c.qx*c.qx+c.qz*c.qz));
      y=Math.max(y,c.y+THICK*.5*dot+.5*Math.sqrt(Math.max(0,1-dot*dot))+.012);
    }
    return y;
  }
  private press(run:KoiRun) {
    const p=this.presses[this.built%this.presses.length];
    // A freshly built tower can end up above a high spot. Let the lift
    // follow the stock back down instead of leaving it hanging in the air.
    for(const seat of this.presses) {
      if(seat.base<=BED || (this.building && seat===p))continue;
      const level=Math.max(seat.base-.55*DT,this.roof(seat));
      if(level>=seat.base-.0001)continue;
      seat.base=level;
      this.px.px_target(seat.hub,seat.x,level+.1,seat.z,0,0,0,1);
    }
    if(!this.building) {
      if(!run.towers || this.disks.length+TOWER_SIZE>CAPACITY-20)return;
      run.towers--;this.building=TOWER_SIZE;
      this.pressTime=0;this.nextRow=.76;
    }
    this.pressTime+=DT;
    if(this.pressTime<=.38) {
      // Lift off the bed before rolling over the leading edge. A quick
      // forward tilt lets inertia carry the crown farther than the foot.
      const t=this.pressTime/.38,angle=.61*t*t;
      // The outside lifts face their adjacent gutters. A short throw
      // leaves a mound underneath the press and eventually jams the deck.
      const side=Math.sign(p.x-WIDTH/2);
      this.px.px_target(p.hub,p.x+side*.69*t*t,p.base+.1+.76*t,p.z+1.09*t*t,Math.sin(angle/2),0,0,Math.cos(angle/2));
      return;
    }
    if(this.building===TOWER_SIZE && p.hub) {
      this.px.px_remove(p.hub);p.hub=0;
      p.id=4+this.built;p.sides=SIDES;p.rows=ROWS;
    }
    if(this.pressTime<this.nextRow)return;
    const roof=this.roof(p),row=ROWS-this.building/SIDES;
    if(!row) {
      if(roof>1.25)return;
      p.base=roof;
    } else if(roof>p.base+row*(THICK+.001))return;
    this.course(p,row);
    this.nextRow=this.pressTime+.11;
    this.building-=SIDES;
    if(!this.building)this.built++;
  }
  // Invert the cabinet projection at the throat, not at screen centre. The
  // body keeps its identity from the final space through impact to settlement.
  private mint(run:KoiRun,frame?:Frame) {
    const m=run.mints[0];
    if(!m || this.disks.length+this.building>=CAPACITY)return;
    for(const z of [1.32,2.4,.62]) {
      const scale=frame?frame.unit*frame.magnify(z):1;
      const x=WIDTH/2+(m.x-.5)*(frame?frame.w/scale:WIDTH);
      const y=frame?(frame.y(z)-m.y*frame.h)/(.84*scale):7;
      if(this.disks.some(c=>(x-c.x)**2+(y-c.y)**2+(z-c.z)**2<1.06))continue;
      const c=this.add(x,y,z,0,m.tier==='gold'?5:m.tier==='silver'?3:1);
      c.word=m.text;c.origin=m;
      c.qx=Math.sin(.56);c.qw=Math.cos(.56);c.qy=0;
      this.px.px_place(c.id,x,y,z,c.qx,0,0,c.qw);
      this.px.px_velocity(c.id,0,0,0,-1.45*Math.sqrt(19/y),.52,.1);
      run.mints.shift();run.pending--;return;
    }
  }
  update(dt:number,run:KoiRun,frame?:Frame) {
    if(!(dt>0) || !Number.isFinite(dt))return;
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
    const x=WIDTH/2+offset*1.08,y=2.46,z=3.68;
    if(this.disks.some(c=>(x-c.x)**2+(y-c.y)**2+(z-c.z)**2<1.06))return;
    const koi=run.sprintKoi>0;
    const c=this.add(x,y,z,0,koi?25:1);
    this.px.px_velocity(c.id,offset*.24,-.35,1.15,4,offset*.7,-2.4);
    if(koi){run.sprintKoi--;run.marked--;}
    run.pending--;run.sprintFeed--;
    this.volleyWait=.066;this.volleyIndex++;
  }
  // Loose credits wait for a free lane on the return stroke.
  private feed(run:KoiRun) {
    if(this.fed || this.phase<.475 || this.phase>.5)return;
    this.fed=true;
    // Two staggered rows fit the open stroke. Stop before the reserved
    // word slots even in a long sprint and never overdraw queued credit.
    for(let i=0;i<40 && run.pending>run.mints.length+run.sprintFeed && this.disks.length+this.building<CAPACITY-8;i++) {
      const x=.635+(this.lane++*7%20)*1.02,z=i<20?1.83:.74;
      if(this.disks.some(c=>(x-c.x)**2+(z-c.z)**2<1.032 && c.y<1.4))continue;
      const koi=run.marked>run.sprintKoi;
      this.add(x,.29,z,0,koi?25:1);
      if(koi)run.marked--;
      run.pending--;
    }
  }
  private step(run:KoiRun) {
    const p=this.px,a=this.pose;
    this.phase=(this.phase+DT*(.44+run.drive*.13+Math.min(.33,run.pending*.012)))%1;
    if(this.phase<.4)this.fed=false;
    this.press(run);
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
        p.px_remove(c.id);
        this.disks[i]=this.disks[this.disks.length-1];this.disks.pop();
      }
    }
  }
  dispose(){this.world.dispose();}
}
