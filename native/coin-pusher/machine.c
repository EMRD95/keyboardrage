/* Original KeyboardRage cabinet mechanics. MIT, see repository license.
 * No Unity, decompiled game code or extracted assets are used.
 * Physics is supplied by the separately licensed PhysX WASM adapter.
 */
#include <math.h>
#include <stdint.h>
#include <string.h>
#define API(n) __attribute__((export_name(n)))
#define PX(n) __attribute__((import_module("physics"),import_name(#n)))
PX(px_init) int px_init(float);
PX(px_box) int px_box(float,float,float,float,float,float,float,int);
PX(px_coin) int px_coin(float,float,float,float,float,float);
PX(px_pose) void px_pose(int,float*);
PX(px_target) void px_target(int,float,float,float,float,float,float,float);
PX(px_place) void px_place(int,float,float,float,float,float,float,float);
PX(px_velocity) void px_velocity(int,float,float,float,float,float,float);
PX(px_config) void px_config(int,int,float,float,int);
PX(px_impulse) void px_impulse(int,float,float,float);
PX(px_remove) void px_remove(int);
PX(px_step) void px_step(float);
PX(px_fixed_joint) int px_fixed_joint(int,int);
PX(px_remove_joint) void px_remove_joint(int);
PX(px_angular_z) float px_angular_z(int);

#define CAP 224
#define PI 3.14159265358979323846f
#define STEP (1.0f/60.0f)
#define CREDIT_CAP 1000000
/* Keep an unloaded upper stock clear of the face's maximum forward reach. */
#define UPPER_OFFSET .10f

typedef struct { int id,kind,alive,bay,exit; float age,pose[7]; } Token;
static Token tokens[CAP];
static uint32_t rng;
static int initialized, lower_face, upper_face, left_gate, right_gate, wheel, head;
static int joint, grabbed, chosen, claw_phase, wheel_phase, collected, lost, collection_events;
static int claw_queue,spin_queue,coin_queue,tower_queue,bonus,snake,safe_mask;
static int slot_a,slot_b,slot_c,slot_collects;
static float elapsed,motor_time,motor_z,accumulator,claw_time,wheel_time,wheel_angle;
static float claw_x,claw_y,claw_z,grip,target_x,target_z,start_x,start_z;
static float barrier_time,vault_time,slot_time,free_clock,tower_clock,skill_time,last_tilt,last_skill;
static float snapshot[32],pose_buffer[CAP*9];
static int pose_count;

static uint32_t next_random(void) { rng ^= rng<<13; rng ^= rng>>17; rng ^= rng<<5; return rng; }
static float random01(void) { return (next_random()>>8)*(1.0f/16777216.0f); }
static float clamp(float v,float a,float b) { return v<a?a:v>b?b:v; }
static float lerp(float a,float b,float t) { t=clamp(t,0,1); t=t*t*(3-2*t); return a+(b-a)*t; }
static int count_tokens(void) { int n=0;for(int i=0;i<CAP;i++)n+=tokens[i].alive;return n; }
static int feed_open(void) { float p=fmodf(motor_time,4);return p<=.2f||p>=3.4f; }
static int credit(int *queue,int amount) { if(amount<0||*queue>CREDIT_CAP-amount)return 0;*queue+=amount;return 1; }

static int spawn(int kind,float x,float y,float z,int bay) {
  int index=-1;
  for(int i=0;i<CAP;i++)if(!tokens[i].alive){index=i;break;}
  if(index<0)return -1;
  int id;
  if(kind>=3&&kind<=5)id=px_box(x,y,z,.16f,.10f,.16f,.05f,0);
  else if(kind==7||kind==8)id=px_box(x,y,z,.18f,.13f,.18f,.07f,0);
  else id=px_coin(x,y,z,kind==6?.27f:.235f,kind==6?.13f:.075f,.035f);
  if(!id)return -1;
  Token *t=&tokens[index];memset(t,0,sizeof(*t));t->alive=1;t->id=id;t->kind=kind;t->bay=bay;
  px_config(id,0,.10f,.16f,1);px_pose(id,t->pose);
  return index;
}
static void erase_token(int i) {
  if(!tokens[i].alive)return;
  if(grabbed==i&&joint){px_remove_joint(joint);joint=0;grabbed=-1;}
  px_remove(tokens[i].id);tokens[i].alive=0;
}
static int drop(int kind) {
  if(!feed_open())return 0;
  int i=spawn(kind,(random01()-.5f)*4.25f,1.85f,-.55f+random01()*.2f,0);
  if(i<0)return 0;
  float a=.12f+random01()*.34f;
  px_place(tokens[i].id,tokens[i].pose[0],tokens[i].pose[1],tokens[i].pose[2],sinf(a/2),0,0,cosf(a/2));
  px_velocity(tokens[i].id,(random01()-.5f)*.12f,-.25f,.12f,.3f,.15f,.1f);
  return 1;
}
static void refill_bay(void) {
  for(int slot=0;slot<9;slot++) {
    float x=-2.25f+(slot%3)*.7f,z=-3.0f+(slot/3)*.5f;int occupied=0;
    for(int i=0;i<CAP;i++)if(tokens[i].alive&&tokens[i].bay&&i!=grabbed) {
      float dx=tokens[i].pose[0]-x,dz=tokens[i].pose[2]-z;if(dx*dx+dz*dz<.12f)occupied=1;
    }
    if(!occupied)spawn(1+slot%8,x,2.26f,z,1);
  }
}
static void burst_impulse(float x,float y,float z) {
  for(int i=0;i<CAP;i++)if(tokens[i].alive&&!tokens[i].bay) {
    float dx=tokens[i].pose[0]-x,dy=tokens[i].pose[1]-y,dz=tokens[i].pose[2]-z;
    float d=sqrtf(dx*dx+dy*dy+dz*dz);
    if(d<1.65f){float f=.035f*(1-d/1.65f);float inv=1.0f/(d+.18f);px_impulse(tokens[i].id,dx*inv*f,.018f+f, dz*inv*f);}
  }
}
static void on_collect(int kind) {
  collected++;collection_events++;
  if(++slot_collects>=5&&slot_time<=0){slot_collects=0;slot_time=1.2f;}
  if(kind==1&&++snake>=7){snake=0;credit(&coin_queue,12);bonus++;}
  if(kind>=3&&kind<=5){safe_mask|=1<<(kind-3);if(safe_mask==7){safe_mask=0;vault_time=5;credit(&coin_queue,36);bonus++;}}
  if(kind==7){credit(&tower_queue,15);bonus++;}
  if(kind==8){barrier_time=12;bonus++;}
}
static void process_tokens(void) {
  for(int i=0;i<CAP;i++)if(tokens[i].alive) {
    Token*t=&tokens[i];px_pose(t->id,t->pose);t->age+=STEP;
    if(t->bay){if(i!=grabbed&&t->pose[1]<1.8f)t->bay=0;else continue;}
    if(i==grabbed)continue;
    float x=t->pose[0],y=t->pose[1],z=t->pose[2];
    if(!t->exit&&fabsf(x)>2.85f)t->exit=2;
    if(!t->exit&&z>3.15f&&fabsf(x)<=2.85f)t->exit=1;
    if(t->kind==6&&t->age>4.0f&&y<1.2f){burst_impulse(x,y,z);erase_token(i);continue;}
    if((t->exit&&y<-.32f)||y<-5||z<-5){int kind=t->kind,front=t->exit==1;erase_token(i);if(front)on_collect(kind);else lost++;}
  }
}
static void begin_claw(void) {
  int candidates[9],n=0;
  for(int i=0;i<CAP&&n<9;i++)if(tokens[i].alive&&tokens[i].bay)candidates[n++]=i;
  if(!n){refill_bay();return;}
  chosen=candidates[next_random()%n];target_x=tokens[chosen].pose[0];target_z=tokens[chosen].pose[2];
  start_x=claw_x;start_z=claw_z;claw_phase=1;claw_time=0;claw_queue--;
}
static void update_claw(void) {
  if(!claw_phase){if(claw_queue>0)begin_claw();return;}
  claw_time+=STEP;float t=claw_time;
  if(t<1.1f){claw_phase=1;claw_x=lerp(start_x,target_x,t/1.1f);claw_z=lerp(start_z,target_z,t/1.1f);claw_y=4;grip=0;}
  else if(t<2.2f){claw_phase=2;claw_x=target_x;claw_z=target_z;claw_y=lerp(4,2.55f,(t-1.1f)/1.1f);}
  else if(t<2.6f){claw_phase=3;grip=(t-2.2f)/.4f;}
  else if(t<3.8f){claw_phase=4;claw_y=lerp(2.55f,4,(t-2.6f)/1.2f);}
  else if(t<5.2f){claw_phase=5;claw_x=lerp(target_x,0,(t-3.8f)/1.4f);claw_z=lerp(target_z,.65f,(t-3.8f)/1.4f);claw_y=4;}
  else if(t<5.6f){claw_phase=6;grip=0;if(joint){px_remove_joint(joint);joint=0;if(grabbed>=0){tokens[grabbed].bay=0;tokens[grabbed].age=0;}grabbed=-1;}}
  else if(t<7.0f){claw_phase=7;claw_x=lerp(0,-1.55f,(t-5.6f)/1.4f);claw_z=lerp(.65f,-2.5f,(t-5.6f)/1.4f);claw_y=4;}
  else {claw_phase=0;grip=0;refill_bay();}
  px_target(head,claw_x,claw_y,claw_z,0,0,0,1);
  if(claw_phase==3&&grip>.6f&&joint==0&&chosen>=0&&tokens[chosen].alive){
    float h[7];px_pose(head,h);float dx=h[0]-tokens[chosen].pose[0],dy=h[1]-tokens[chosen].pose[1],dz=h[2]-tokens[chosen].pose[2];
    if(dx*dx+dy*dy+dz*dz<.36f){joint=px_fixed_joint(head,tokens[chosen].id);if(joint)grabbed=chosen;}
  }
}
static void update_wheel(void) {
  float p[7];px_pose(wheel,p);wheel_angle=2*atan2f(p[5],p[6]);
  if(!wheel_phase){if(spin_queue){spin_queue--;wheel_phase=1;wheel_time=0;px_velocity(wheel,0,0,0,0,0,8+random01()*6);}return;}
  wheel_time+=STEP;
  if((wheel_time>1.2f&&fabsf(px_angular_z(wheel))<.18f)||wheel_time>12){
    px_velocity(wheel,0,0,0,0,0,0);wheel_phase=0;
    float angle=fmodf(wheel_angle+2*PI,2*PI);if(angle<0)angle+=2*PI;
    int sector=((int)(angle*(8/PI)))%16;
    const int payouts[16]={2,3,4,6,8,12,3,5,0,4,0,8,0,3,0,6};
    if(payouts[sector])credit(&coin_queue,payouts[sector]);
    else if(sector==8)barrier_time=12;
    else if(sector==10){if(!drop(6))credit(&coin_queue,2);}
    else if(sector==12)credit(&tower_queue,15);
    else if(sector==14){if(!drop(2))credit(&coin_queue,3);}
    bonus++;
  }
}
static void fixed_step(void) {
  elapsed+=STEP;if(skill_time>0)skill_time-=STEP;else motor_time+=STEP;
  motor_z=-1.75f+1.4f*(.5f-.5f*cosf(motor_time*PI/2));
  px_target(lower_face,0,.23f,motor_z+1.63f,0,0,0,1);
  px_target(upper_face,0,.92f,motor_z+UPPER_OFFSET,0,0,0,1);
  if(barrier_time>0)barrier_time=fmaxf(0,barrier_time-STEP);
  if(vault_time>0)vault_time=fmaxf(0,vault_time-STEP);
  px_target(left_gate,-2.97f,barrier_time>0?.60f:-1.8f,2.25f,0,0,0,1);
  px_target(right_gate,2.97f,barrier_time>0?.60f:-1.8f,2.25f,0,0,0,1);
  update_claw();update_wheel();
  if(slot_time>0){slot_time-=STEP;if(slot_time<=0){slot_time=0;slot_a=next_random()%4;slot_b=next_random()%4;slot_c=next_random()%4;if(slot_a==slot_b&&slot_b==slot_c){credit(&coin_queue,9);skill_time=2;bonus++;}else if(slot_a==slot_b||slot_b==slot_c)credit(&coin_queue,3);}}
  free_clock+=STEP;if(coin_queue&&free_clock>=.12f&&drop(0)){coin_queue--;free_clock=0;}
  tower_clock+=STEP;
  if(tower_queue&&tower_clock>=.12f&&feed_open()){
    float y=.74f;
    for(int j=0;j<CAP;j++)if(tokens[j].alive&&!tokens[j].bay){
      float dx=tokens[j].pose[0]-1.65f,dz=tokens[j].pose[2]-.9f;
      if(dx*dx+dz*dz<.24f&&tokens[j].pose[1]+.085f>y)y=tokens[j].pose[1]+.085f;
    }
    if(y<3.4f){int i=spawn(0,1.65f,y,.9f,0);if(i>=0){tower_queue--;tower_clock=0;}}
  }
  px_step(STEP);process_tokens();
}
API("machine_init") int machine_init(uint32_t seed) {
  if(!px_init(-9.81f))return 0;
  memset(tokens,0,sizeof(tokens));rng=seed?seed:0x6b726167u;
  elapsed=motor_time=accumulator=0;motor_z=-1.75f;claw_x=-1.55f;claw_y=4;claw_z=-2.5f;
  claw_phase=wheel_phase=collected=lost=collection_events=claw_queue=spin_queue=coin_queue=tower_queue=bonus=snake=safe_mask=0;
  claw_time=wheel_time=wheel_angle=barrier_time=vault_time=slot_time=free_clock=tower_clock=skill_time=grip=0;
  last_tilt=last_skill=-100;slot_a=slot_b=slot_c=slot_collects=0;joint=0;grabbed=chosen=-1;
  px_box(0,-.13f,-.105f,2.85f,.13f,3.255f,0,0);
  px_box(0,.57f,-1.005f,2.85f,.08f,2.355f,0,0);
  px_box(0,.65f,-3.48f,3.05f,.7f,.12f,0,0);
  px_box(-2.98f,.95f,-1.85f,.12f,.5f,1.65f,0,0);px_box(2.98f,.95f,-1.85f,.12f,.5f,1.65f,0,0);
  px_box(-1.55f,2.05f,-2.5f,1.15f,.1f,.75f,0,0);
  /* Prize-bay walls are actual collision supports, not decoration. */
  px_box(-2.78f,2.3f,-2.5f,.08f,.25f,.82f,0,0);px_box(-.32f,2.3f,-2.5f,.08f,.25f,.82f,0,0);
  px_box(-1.55f,2.3f,-3.32f,1.3f,.25f,.08f,0,0);px_box(-1.55f,2.3f,-1.68f,1.3f,.25f,.08f,0,0);
  lower_face=px_box(0,.23f,motor_z+1.63f,2.8f,.23f,.12f,0,1);
  upper_face=px_box(0,.92f,motor_z+UPPER_OFFSET,2.8f,.27f,.10f,0,1);
  left_gate=px_box(-2.97f,-1.8f,2.25f,.1f,.7f,.9f,0,1);right_gate=px_box(2.97f,-1.8f,2.25f,.1f,.7f,.9f,0,1);
  head=px_box(claw_x,claw_y,claw_z,.18f,.1f,.18f,0,1);
  wheel=px_coin(1.6f,3.25f,-2.65f,.95f,.12f,1);
  px_place(wheel,1.6f,3.25f,-2.65f,.70710678f,0,0,.70710678f);px_config(wheel,31,0,.9f,0);
  for(int row=0;row<3;row++)for(int col=0;col<10;col++)spawn(0,-2.34f+col*.52f,.69f,.15f+row*.5f,0);
  for(int row=0;row<4;row++)for(int col=0;col<10+row%2;col++)spawn(0,-(9+row%2)*.25f+col*.5f,.04f,1.9f+row*.4f,0);
  refill_bay();initialized=1;return 1;
}
API("machine_update") void machine_update(float seconds) {if(!initialized||!isfinite(seconds)||seconds<=0)return;accumulator+=fminf(seconds,.1f);int steps=0;while(accumulator+1e-7f>=STEP&&steps++<6){fixed_step();accumulator-=STEP;} }
API("machine_drop") int machine_drop(int free_drop) {(void)free_drop;return initialized&&drop(0);}
API("machine_claw") int machine_claw(void) {return initialized&&credit(&claw_queue,1);}
API("machine_spin") int machine_spin(void) {return initialized&&credit(&spin_queue,1);}
API("machine_skill_stop") void machine_skill_stop(int enabled) {skill_time=enabled?2:0;}
API("machine_tilt") void machine_tilt(void) {if(!initialized)return;for(int i=0;i<CAP;i++)if(tokens[i].alive&&!tokens[i].bay)px_impulse(tokens[i].id,(random01()-.5f)*.008f,.006f,.018f);}
API("machine_try_tilt") int machine_try_tilt(void) {if(!initialized||elapsed-last_tilt<3)return 0;last_tilt=elapsed;machine_tilt();return 1;}
API("machine_try_skill_stop") int machine_try_skill_stop(void) {if(!initialized||elapsed-last_skill<4)return 0;last_skill=elapsed;machine_skill_stop(1);return 1;}
API("machine_collections") int machine_collections(void) {int result=collection_events;collection_events=0;return result;}
API("machine_state") float* machine_state(void) {
  snapshot[0]=elapsed;snapshot[1]=motor_z;snapshot[2]=(float)count_tokens();snapshot[3]=collected;snapshot[4]=lost;
  snapshot[5]=claw_phase;snapshot[6]=wheel_phase;snapshot[7]=wheel_angle;snapshot[8]=claw_x;snapshot[9]=claw_y;snapshot[10]=claw_z;snapshot[11]=grip;
  snapshot[12]=slot_a;snapshot[13]=slot_b;snapshot[14]=slot_c;snapshot[15]=slot_time;snapshot[16]=snake;snapshot[17]=safe_mask;snapshot[18]=vault_time;
  snapshot[19]=barrier_time;snapshot[20]=tower_queue;snapshot[21]=claw_queue;snapshot[22]=spin_queue;snapshot[23]=coin_queue;snapshot[24]=bonus;snapshot[25]=1;snapshot[26]=fmaxf(0,skill_time);snapshot[27]=fmaxf(0,3-(elapsed-last_tilt));snapshot[28]=fmaxf(0,4-(elapsed-last_skill));
  return snapshot;
}
API("machine_poses") float* machine_poses(void) {pose_count=0;for(int i=0;i<CAP;i++)if(tokens[i].alive){float*p=&pose_buffer[pose_count*9];p[0]=tokens[i].id;p[1]=tokens[i].kind;memcpy(p+2,tokens[i].pose,7*sizeof(float));pose_count++;}return pose_buffer;}
API("machine_pose_count") int machine_pose_count(void) {return pose_count;}
API("machine_dispose") void machine_dispose(void) {if(!initialized)return;if(joint){px_remove_joint(joint);joint=0;}for(int i=0;i<CAP;i++)erase_token(i);initialized=0;}
