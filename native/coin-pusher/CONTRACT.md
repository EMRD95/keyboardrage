# Frozen PhysX/C/render integration contract

All new code is original. Do not read/copy decompiled Unity/game C or extracted assets. No commit/push. Existing local work is backed up and must be preserved.

## Layout
Right handed world: X horizontal, Y up, front is +Z. Main lower deck half extents [2.85,.13,3.255], position [0,-.13,-.105]; upper fixed deck half [2.85,.08,2.355], position [0,.57,-1.005]. Rear at z=-3.48; collection front z>3.15 within |x|<=2.85, side loss classified first at |x|>2.85. Coin radius .235, height .075, mass .035. Initial upper 3 rows x10, x=-2.34+col*.52, y=.69,z=.15+row*.5. Lower 4 rows 10/11 alternating, x=-(9+row%2)*.25+col*.5,y=.04,z=1.9+row*.4. Both fixed decks same contact friction; original new machine may calibrate PhysX values, not claim original trajectories.
Pusher motor z=-1.75 + 1.4*(.5-.5*cos(time*pi/2)), 4-second cycle. Lower face half[2.8,.23,.12] at y=.23, z=motor+1.63; upper face half[2.8,.27,.1] at y=.92,z=motor+.10. Feeding only retraction phase <=.2 or >=3.4, feed positions x within ±2.2,y=1.85,z=-.55..-.35. No artificial upper transport.
Extra bay: static box half[1.15,.1,.75] at [-1.55,2.05,-2.5], prizes at y=2.24 in 3x3 grid x[-2.25,-1.55,-.85], z[-3,-2.5,-2]. Claw home [-1.55,4,-2.5], head half[.18,.1,.18]; movable fingers visual. Wheel center[1.6,3.25,-2.65], radius .95, thickness .12, oriented vertically (coin Y normal rotated pi/2 around X), spin about Z. Entire cabinet width ~6.5, height ~5.6, no copied silhouette/art.

## PhysX adapter, worker owns public/pusher-physx.ts
Export `class PhysXPusherWorld` with `static create():Promise<PhysXPusherWorld>`, `imports:Record<string,Function>`, `setMemory(memory:WebAssembly.Memory):void`, `dispose():void`. All native imports below are module `physics`. Body handles positive ints, 0=failure. Adapter must support one world per instance, no shared mutable global simulation. Bodies allocated by methods below, release native wrappers and shapes correctly. No RAF.
C ABI:
int px_init(float gravityY); // clear/reinitialize world, gravity -9.81
int px_box(float x,float y,float z,float hx,float hy,float hz,float mass,int kinematic);
int px_coin(float x,float y,float z,float radius,float height,float mass);
void px_pose(int id,int outputFloatPointer); // x,y,z,qx,qy,qz,qw, allocated in C WASM memory
void px_target(int id,float x,float y,float z,float qx,float qy,float qz,float qw); // kinematic target
void px_place(int id,float x,float y,float z,float qx,float qy,float qz,float qw); // initial spawn pose ONLY
void px_velocity(int id,float vx,float vy,float vz,float ax,float ay,float az);
void px_config(int id,int locks,float linearDamping,float angularDamping,int gravityEnabled); // PhysX lock bits XYZ linear=1/2/4 angularXYZ=8/16/32
void px_impulse(int id,float x,float y,float z);
void px_remove(int id);
void px_step(float seconds); // sync simulate/fetch, caller fixed step
int px_fixed_joint(int kinematicHead,int dynamicPrize); // lock current relative transform, no teleport
void px_remove_joint(int id);
float px_angular_z(int id);

Common material: start static/dynamic friction .08/.08, restitution .02, solver position/velocity iterations >=8/2. Convex 20-sided Y cylinder, correct scale. Actual CCD if supported, stable sleep and small contact offsets; validate actual package API.

## Native runtime, parent owns public/pusher-native-runtime.ts
`export type NativeBody={id:number;kind:number;position:[number,number,number];rotation:[number,number,number,number]}`.
Kinds: 0 brass token,1 silver,2 gold,3 red keycap,4 green keycap,5 blue keycap,6 bomb/overclock puck,7 tower-cache,8 side-shield. Physical wheel/head are NOT in bodies().
`export type NativeSnapshot={time:number;pusherZ:number;coins:number;collected:number;lost:number;clawPhase:number;wheelPhase:number;wheelAngle:number;clawX:number;clawY:number;clawZ:number;clawGrip:number;slotA:number;slotB:number;slotC:number;slotPhase:number;snake:number;safeMask:number;vaultOpen:number;barrier:number;towerPending:number;clawQueued:number;spinQueued:number;coinPending:number;bonus:number;version:number;skillStop:number;tiltCooldown:number;skillCooldown:number}`.
`export class NativePusherRuntime`:
static create(onCollect:(count:number)=>void):Promise<NativePusherRuntime>;
update(seconds:number):void; dropCoin(free?:boolean):boolean; triggerClaw():boolean; triggerSpin():boolean;
setSkillStop(value:boolean):void; tilt():void; tryTilt():boolean; trySkillStop():boolean; snapshot():NativeSnapshot; bodies():NativeBody[]; dispose():void.
Calls return false while loading/disposed/full credit queue, not silently consume credit. update bounded, fixed steps; no timers/RAF. collection callback after removals committed. Native state is local virtual game state, not account ledger.

## Renderer, worker owns public/pusher-native-machine.ts
Export `class PusherMachine` with constructor(host:HTMLElement,onCollect:(count:number)=>void), ready():Promise<void>, resize():void, update(seconds:number):void, dropCoin(free?:boolean):boolean, triggerClaw():boolean, triggerSpin():boolean, triggerTilt():boolean, triggerSkillStop():boolean, feedback(event:MachineFeedback):void, setCounters(state:MachineCounters):void, resetEffects():void, dispose():void.
MachineCounters and MachineFeedback remain imported types from ./pusher-machine.js (types only, not runtime Cannon). Native renderer imports ./pusher-native-runtime.js; parent implements it. Every old counter is provided and optional extra metrics may be added locally, no global debug handle. Root Three browser URL stays /node_modules/three/build/three.module.js. Ready awaits native. Do not create another input field, game controller, event timer or RAF. Catch failure and show honest cabinet loading/error state rather than fall back to Cannon. Procedural keyboard/rage/circuit assets only; locally available fonts or system fonts, no CDN. Visible supports/pushers match contract. Instanced tokens per kind, proper rotations. Counters NORMAL /3, SILVER /3 = CLAW, GOLD /3 = SPIN are on cabinet, no floating HUD. Animate claw/wheel/vault/slots/trail from NativeSnapshot. Responsive camera fitting desktop and portrait, keep falling word center lane readable.

## Word integration, worker owns public/game.ts + public/pusher-engine.ts and tests
Existing reward Reward gains `mechanism:'claw'|'spin'|null`. Normal third clean -> earned1, automatic physical drop using existing paid queue. Silver third -> mechanism claw, earned0, freeDrops0. Gold third -> spin, earned0, freeDrops0. No immediate +2/+5 on rare words, no old 12/32 free shower. Separate rare acquired counts survive dirty/missed words; only common streak breaks on typo. Dirty completions emit no reward feedback. Keep original scores, rank bands and normal input, word effects/announcements/pause. Parent extends theme CoinPusherRuntime with triggerClaw/Spin():boolean; queue a count in Game until accepted, never lose credit during startup/busy machine. Other arcade/classic modes and existing settings are unchanged. You may extend snapshot serialization carefully, test migration and restart.
