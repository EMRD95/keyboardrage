import { PhysXPusherWorld } from './pusher-physx.js';

export type NativeBody = { id: number; kind: number; position: [number, number, number]; rotation: [number, number, number, number] };
export type NativeSnapshot = {
  time:number; pusherZ:number; coins:number; collected:number; lost:number;
  clawPhase:number; wheelPhase:number; wheelAngle:number; clawX:number; clawY:number; clawZ:number; clawGrip:number;
  slotA:number; slotB:number; slotC:number; slotPhase:number; snake:number; safeMask:number; vaultOpen:number;
  barrier:number; towerPending:number; clawQueued:number; spinQueued:number; coinPending:number; bonus:number; version:number; skillStop:number; tiltCooldown:number; skillCooldown:number;
};
type NativeExports = { memory: WebAssembly.Memory; [key: string]: WebAssembly.ExportValue };
const FIELDS: (keyof NativeSnapshot)[] = ['time','pusherZ','coins','collected','lost','clawPhase','wheelPhase','wheelAngle','clawX','clawY','clawZ','clawGrip','slotA','slotB','slotC','slotPhase','snake','safeMask','vaultOpen','barrier','towerPending','clawQueued','spinQueued','coinPending','bonus','version','skillStop','tiltCooldown','skillCooldown'];

/** Original C mechanics, actual independently licensed PhysX WASM solver. No Unity binary or fallback. */
export class NativePusherRuntime {
  private disposed=false;
  private state!:NativeSnapshot;
  private currentBodies:NativeBody[]=[];
  private constructor(private readonly world:PhysXPusherWorld, private readonly native:NativeExports, private readonly onCollect:(count:number)=>void) { this.refresh(); }
  static async create(onCollect:(count:number)=>void):Promise<NativePusherRuntime> {
    const world=await PhysXPusherWorld.create();
    try {
      const response=await fetch('/native/pusher-machine.wasm');
      if(!response.ok)throw new Error(`C cabinet WASM unavailable (${response.status})`);
      const bytes=await response.arrayBuffer();
      const result=await WebAssembly.instantiate(bytes,{physics:world.imports as WebAssembly.ModuleImports});
      const native=result.instance.exports as NativeExports;
      world.setMemory(native.memory);
      (native._initialize as Function|undefined)?.();
      const seed=new Uint32Array(1);crypto.getRandomValues(seed);
      if(!(native.machine_init as Function)(seed[0]))throw new Error('C cabinet initialization failed');
      return new NativePusherRuntime(world,native,onCollect);
    } catch(error) {world.dispose();throw error;}
  }
  private call(name:string,...args:number[]):number {return (this.native[name] as Function)(...args) as number;}
  private refresh():void {
    if(this.disposed)return;
    const floats=new Float32Array(this.native.memory.buffer);
    const statePointer=this.call('machine_state')>>>2;
    this.state={} as NativeSnapshot;
    FIELDS.forEach((field,index)=>{this.state[field]=floats[statePointer+index];});
    const pointer=this.call('machine_poses')>>>2, count=this.call('machine_pose_count');
    if(!Number.isInteger(count)||count<0||count>224)throw new Error('Invalid native cabinet body count');
    const bodies:NativeBody[]=[];
    for(let i=0;i<count;i++) {
      const p=pointer+i*9;
      const values=Array.from(floats.subarray(p,p+9));
      if(values.some(value=>!Number.isFinite(value)))throw new Error('Non-finite PhysX body pose');
      bodies.push({id:values[0],kind:values[1],position:values.slice(2,5) as [number,number,number],rotation:values.slice(5,9) as [number,number,number,number]});
    }
    this.currentBodies=bodies;
  }
  update(seconds:number):void {
    if(this.disposed||!Number.isFinite(seconds)||seconds<=0)return;
    this.call('machine_update',Math.min(.1,seconds));
    this.refresh();
    const collected=this.call('machine_collections');
    if(collected>0)this.onCollect(collected);
  }
  dropCoin(free=false):boolean {if(this.disposed)return false;const result=!!this.call('machine_drop',free?1:0);if(result)this.refresh();return result;}
  triggerClaw():boolean {return !this.disposed&&!!this.call('machine_claw');}
  triggerSpin():boolean {return !this.disposed&&!!this.call('machine_spin');}
  setSkillStop(value:boolean):void {if(!this.disposed)this.call('machine_skill_stop',value?1:0);}
  tryTilt():boolean {return !this.disposed&&!!this.call('machine_try_tilt');}
  trySkillStop():boolean {return !this.disposed&&!!this.call('machine_try_skill_stop');}
  tilt():void {if(!this.disposed)this.call('machine_tilt');}
  snapshot():NativeSnapshot {return {...this.state};}
  bodies():NativeBody[] {return this.currentBodies.map(body=>({...body,position:[...body.position],rotation:[...body.rotation]}));}
  dispose():void {
    if(this.disposed)return;
    this.call('machine_dispose');this.disposed=true;this.currentBodies=[];this.world.dispose();
  }
}
