import { PhysXPusherWorld } from './pusher-physx.js';
import type { NativeBody, NativeSnapshot } from './pusher-native-runtime.js';
export type DeluxeBody = NativeBody;
export type DeluxeSnapshot = NativeSnapshot & {
  hopperX:number; combo:number; capacitor:number; reelAngleA:number; reelAngleB:number; reelAngleC:number;
  reelsQueued:number; reelsActive:number; eventCode:number; flipperAngle:number; overdriveTime:number;
  towersBuilt:number; wordCount:number; pointerAngle:number; hopperTargetX:number; cleanWords:number;
  reserved:number; poolCapacity:number; rainPending:number; jackpotMeter:number;
  plinkoMask:number; plinkoLastBin:number; rouletteBallActive:number; rouletteBallX:number; rouletteBallY:number;
  rouletteBallZ:number; wheelSector:number; plinkoActiveCount:number; wheelSectors:number; plinkoBinCount:number;
  reelAngleD:number; reelAngleE:number; slotD:number; slotE:number; bonusHighlight:number; readerR:number; readerG:number; readerB:number; snakeJackpot:number; slotWin:number; upperShelfZ:number;
};
type Exports={memory:WebAssembly.Memory;[key:string]:WebAssembly.ExportValue};
const FIELDS:(keyof DeluxeSnapshot)[]=['time','pusherZ','coins','collected','lost','clawPhase','wheelPhase','wheelAngle','clawX','clawY','clawZ','clawGrip','slotA','slotB','slotC','slotPhase','snake','safeMask','vaultOpen','barrier','towerPending','clawQueued','spinQueued','coinPending','bonus','version','skillStop','tiltCooldown','skillCooldown','hopperX','combo','capacitor','reelAngleA','reelAngleB','reelAngleC','reelsQueued','reelsActive','eventCode','flipperAngle','overdriveTime','towersBuilt','wordCount','pointerAngle','hopperTargetX','cleanWords','reserved','poolCapacity','rainPending','jackpotMeter','plinkoMask','plinkoLastBin','rouletteBallActive','rouletteBallX','rouletteBallY','rouletteBallZ','wheelSector','plinkoActiveCount','wheelSectors','plinkoBinCount','reelAngleD','reelAngleE','slotD','slotE','bonusHighlight','readerR','readerG','readerB','snakeJackpot','slotWin','upperShelfZ'];
/** Second-cabinet C mechanics. No simulation fallback, independent module/world. */
export class DeluxePusherRuntime {
  private disposed=false;
  private state!:DeluxeSnapshot;
  private rows:DeluxeBody[]=[];
  private constructor(private world:PhysXPusherWorld,private native:Exports,private onCollect:(count:number)=>void){this.refresh();}
  static async create(onCollect:(count:number)=>void):Promise<DeluxePusherRuntime>{
    const world=await PhysXPusherWorld.create({dynamicCCD:'speculative'});
    try{
      const response=await fetch('/native/pusher-deluxe.wasm');
      if(!response.ok)throw Error(`Overdrive C module unavailable (${response.status})`);
      const {instance}=await WebAssembly.instantiate(await response.arrayBuffer(),{physics:world.imports as WebAssembly.ModuleImports});
      const native=instance.exports as Exports;world.setMemory(native.memory);(native._initialize as Function|undefined)?.();
      const seed=new Uint32Array(1);crypto.getRandomValues(seed);
      if(!(native.machine_init as Function)(seed[0]))throw Error('Overdrive physical cabinet initialization failed');
      return new DeluxePusherRuntime(world,native,onCollect);
    }catch(error){world.dispose();throw error;}
  }
  private call(name:string,...args:number[]):number{return(this.native[name]as Function)(...args)as number;}
  private refresh():void{
    if(this.disposed)return;
    const values=new Float32Array(this.native.memory.buffer),s=this.call('machine_state')>>>2;
    const state={}as DeluxeSnapshot;
    for(let i=0;i<FIELDS.length;i++){const value=values[s+i];if(!Number.isFinite(value))throw Error(`Invalid Overdrive state: ${FIELDS[i]}`);state[FIELDS[i]]=value;}
    if(state.version!==4||this.call('machine_state_size')!==FIELDS.length)throw Error('Coin Pusher II snapshot ABI mismatch (expected4). Rebuild the native module.');
    const p=this.call('machine_poses')>>>2,n=this.call('machine_pose_count');
    if(!Number.isInteger(n)||n<0||n>500)throw Error('Invalid Overdrive physical item count');
    for(let i=0;i<n;i++){
      const o=p+i*9;for(let j=0;j<9;j++)if(!Number.isFinite(values[o+j]))throw Error('Non-finite Overdrive body');
      const row=this.rows[i]??(this.rows[i]={id:0,kind:0,position:[0,0,0],rotation:[0,0,0,1]});
      row.id=values[o];row.kind=values[o+1];for(let j=0;j<3;j++)row.position[j]=values[o+2+j];for(let j=0;j<4;j++)row.rotation[j]=values[o+5+j];
    }
    this.rows.length=n;this.state=state;
  }
  update(seconds:number):void{if(this.disposed||!Number.isFinite(seconds)||seconds<=0)return;this.call('machine_update',Math.min(.1,seconds));this.refresh();const n=this.call('machine_collections');if(n>0)this.onCollect(n);}
  dropCoin(free=false):boolean{if(this.disposed)return false;const ok=!!this.call('machine_drop',free?1:0);if(ok)this.refresh();return ok;}
  triggerClaw():boolean{return !this.disposed&&!!this.call('machine_claw');}
  triggerSpin():boolean{return !this.disposed&&!!this.call('machine_spin');}
  tryTilt():boolean{return !this.disposed&&!!this.call('machine_try_tilt');}
  trySkillStop():boolean{return !this.disposed&&!!this.call('machine_try_skill_stop');}
  wordEvent(tier:number,clean:boolean,chars:number):boolean{
    if(this.disposed||!Number.isInteger(tier)||tier< -2||tier>2||typeof clean!=='boolean'||!Number.isInteger(chars)||chars<0||chars>200)return false;
    return !!this.call('machine_word',tier,clean?1:0,chars);
  }
  snapshot():DeluxeSnapshot{return{...this.state};}
  /** Borrowed, render-only pose pool; consume synchronously and do not mutate. */
  bodies():DeluxeBody[]{return this.rows;}
  dispose():void{if(this.disposed)return;try{this.call('machine_dispose');}finally{this.disposed=true;this.rows=[];this.world.dispose();}}
}
