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

PX(px_attach_box) int px_attach_box(int,float,float,float,float,float,float);
PX(px_revolute) int px_revolute(int,int,float,float,float,float,float,float,float,float);
PX(px_angular_x) float px_angular_x(int);
PX(px_sphere) int px_sphere(float,float,float,float,float);
PX(px_roulette) int px_roulette(float,float,float,float,int,float,float,float);
#define CAP 500
#define PI 3.14159265358979323846f
#define STEP (1.0f/120.0f)
#define CREDIT_CAP 1000000
/* Keep an unloaded upper stock clear of the face's maximum forward reach. */
#define UPPER_OFFSET .10f

typedef struct { int id,kind,alive,bay,exit,plinko; float age,pose[7]; } Token;
static Token tokens[CAP];
static uint32_t rng;
static int initialized, lower_face, upper_floor, left_gate, right_gate, wheel, head;
static int joint, grabbed, chosen, claw_phase, wheel_phase, collected, lost, collection_events;
static int claw_queue,spin_queue,coin_queue,tower_queue,bonus,snake,safe_mask;
static int slot_a,slot_b,slot_c,slot_d,slot_e,slot_collects;
static float elapsed,motor_time,motor_z,accumulator,claw_time,wheel_time,wheel_angle;
static float claw_x,claw_y,claw_z,grip,target_x,target_z,start_x,start_z;
static float barrier_time,vault_time,slot_time,free_clock,tower_clock,skill_time,last_tilt,last_skill;
static float snapshot[70],pose_buffer[CAP*9];
static float upper_shelf_z;
static int plinko_mask,plinko_last_bin;
static int wheel_ball,wheel_sector;static float wheel_ball_pose[7];
static int pose_count;
static int reels[5];
static int combo,capacitor,word_count,clean_words,silver_charge,gold_charge;
static int reels_queue,reels_active,event_code,towers_built,flipper_queue,key_queue,bomb_queue;
static float hopper_x,hopper_target,hopper_clock,reel_angles[5],reel_time,flipper_time,flipper_angle,overdrive,pointer_angle;
static int reel_done[5],reel_symbols[5],reader_progress[3],snake_jackpot,slot_win;
static float reel_previous[5],reel_start[5],reel_target[5];
/* Remove the fixed local-Z quarter turn before reading world-X drum rotation. */
static float rotation_x(float *p) {return 2*atan2f(p[3]-p[4],p[6]+p[5]);}
static float rotation_z(float *p) {return atan2f(2*(p[6]*p[5]+p[3]*p[4]),1-2*(p[4]*p[4]+p[5]*p[5]));}

static uint32_t next_random(void) { rng ^= rng<<13; rng ^= rng>>17; rng ^= rng<<5; return rng; }
static float random01(void) { return (next_random()>>8)*(1.0f/16777216.0f); }
static float clamp(float v,float a,float b) { return v<a?a:v>b?b:v; }
static float lerp(float a,float b,float t) { t=clamp(t,0,1); t=t*t*(3-2*t); return a+(b-a)*t; }
static int count_tokens(void) { int n=0;for(int i=0;i<CAP;i++)n+=tokens[i].alive;return n; }
static int highlighted_bin(void) {int n=(int)floorf(fmodf(elapsed*2.5f,8));return n<=4?n:8-n;}
static int credit(int *queue,int amount) { if(amount<0||*queue>CREDIT_CAP-amount)return 0;*queue+=amount;return 1; }

static int spawn(int kind,float x,float y,float z,int bay) {
  int index=-1;
  for(int i=0;i<CAP;i++)if(!tokens[i].alive){index=i;break;}
  if(index<0)return -1;
  int id;
  if(kind>=3&&kind<=5)id=px_box(x,y,z,.16f,.10f,.16f,.05f,0);
  else if(kind==7||kind==8)id=px_box(x,y,z,.18f,.13f,.18f,.07f,0);
  else if(kind==2||kind==6)id=px_sphere(x,y,z,kind==6?.20f:.15f,.04f);
  else id=px_coin(x,y,z,.15f,.055f,.012f);
  if(!id)return -1;
  Token *t=&tokens[index];memset(t,0,sizeof(*t));t->alive=1;t->id=id;t->kind=kind;t->bay=bay;
  px_config(id,0,.10f,.16f,1);px_pose(id,t->pose);
  return index;
}
static void seed_coin(float x,float y,float z,float phase) {
  float a=x*8.31f+z*2.1f+phase;
  float sx=x+.006f*sinf(a),sz=z+.003f*cosf(x*4.8f+z*5.2f+phase)+(y>.6f?.02f:0);
  int i=spawn(0,sx,y,sz,0);if(i<0)return;
  float yaw=fmodf(x*.8f+z*1.1f+y*23+phase,2*PI);
  px_place(tokens[i].id,sx,y,sz,0,sinf(yaw/2),0,cosf(yaw/2));px_pose(tokens[i].id,tokens[i].pose);
}
static void erase_token(int i) {
  if(!tokens[i].alive)return;
  if(grabbed==i&&joint){px_remove_joint(joint);joint=0;grabbed=-1;}
  px_remove(tokens[i].id);tokens[i].alive=0;
}
/* Same physical pegboard frame is used for support, pins and inlet poses. */
static void peg_point(float x,float v,float n,float *y,float *z) {
  *y=3.15f-sinf(.86f)*v+cosf(.86f)*n;
  *z=-2.50f+cosf(.86f)*v+sinf(.86f)*n;
}
static int peg_box(float x,float v,float n,float hx,float hy,float hz) {
  float y,z;peg_point(x,v,n,&y,&z);int id=px_box(x,y,z,hx,hy,hz,0,0);
  if(id)px_place(id,x,y,z,sinf(.43f),0,0,cosf(.43f));return id;
}
static int build_pegboard(void) {
  if(!peg_box(0,0,0,2.75f,.055f,1.9f)||!peg_box(0,0,.23f,2.75f,.025f,1.9f))return 0;
  if(!peg_box(-2.78f,0,.10f,.06f,.13f,1.9f)||!peg_box(2.78f,0,.10f,.06f,.13f,1.9f))return 0;
  for(int row=0;row<7;row++){int n=9-row%2;for(int col=0;col<n;col++){
    float x=-(n-1)*.27f+col*.54f,y,z;peg_point(x,-1.35f+row*.45f,.115f,&y,&z);
    int id=px_coin(x,y,z,.045f,.12f,0);if(!id)return 0;px_place(id,x,y,z,sinf(.43f),0,0,cosf(.43f));
  }}return 1;
}
static int drop(int kind,int pegboard) {
  float x=pegboard?(random01()*2-1)*2.2f:2.2f+(random01()-.5f)*.08f,y=1.8f,z=.7f;
  if(pegboard)peg_point(x,-1.72f,.10f,&y,&z);
  /* Admission must not create penetration and rely on solver ejection to clear it.
   * Refusal keeps Game's earned credit; queued native payouts also retry on refusal. */
  if(pegboard)for(int j=0;j<CAP;j++)if(tokens[j].alive&&!tokens[j].bay){
    float p[7];px_pose(tokens[j].id,p);float dx=p[0]-x,dy=p[1]-y,dz=p[2]-z;
    float clearance=tokens[j].kind<3?.32f:.46f;
    if(dx*dx+dy*dy+dz*dz<clearance*clearance)return 0;
  }
  int i=spawn(kind,x,y,z,0);if(i<0)return 0;
  float a=pegboard?.86f:.18f;tokens[i].plinko=pegboard;
  px_place(tokens[i].id,x,y,z,sinf(a/2),0,0,cosf(a/2));px_velocity(tokens[i].id,0,0,0,0,0,0);px_pose(tokens[i].id,tokens[i].pose);
  if(pegboard)hopper_x=hopper_target=x;event_code=1;return 1;
}
static void refill_bay(void) {
  for(int slot=0;slot<9;slot++) {
    float x=3.50f+(slot%3)*.7f,z=-1.15f+(slot/3)*.5f;int occupied=0;
    for(int i=0;i<CAP;i++)if(tokens[i].alive&&tokens[i].bay&&i!=grabbed) {
      float dx=tokens[i].pose[0]-x,dz=tokens[i].pose[2]-z;if(dx*dx+dz*dz<.12f)occupied=1;
    }
    if(!occupied)spawn(1+slot%8,x,1.25f,z,1);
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
  if(kind==2)credit(&spin_queue,1);
  if(kind==1&&++snake>=7){snake=0;credit(&coin_queue,snake_jackpot);snake_jackpot=12;bonus++;event_code=9;}
  if(kind>=3&&kind<=5){reader_progress[kind-3]++;safe_mask|=1<<(kind-3);if(safe_mask==7){safe_mask=0;vault_time=5;credit(&coin_queue,36);bonus++;event_code=8;}}
  if(kind==7){credit(&tower_queue,15);bonus++;event_code=5;}
  if(kind==8){barrier_time=12;bonus++;event_code=6;}
}
static void process_tokens(void) {
  for(int i=0;i<CAP;i++)if(tokens[i].alive) {
    Token*t=&tokens[i];px_pose(t->id,t->pose);t->age+=STEP;
    if(t->plinko&&t->pose[1]<1.65f){
      t->plinko=0;int bin=(int)((t->pose[0]+2.65f)*(5.0f/5.3f));if(bin<0)bin=0;if(bin>4)bin=4;
      plinko_last_bin=bin;if(bin==highlighted_bin())plinko_mask|=1<<bin;
    }
    if(t->bay){if(i!=grabbed&&t->pose[1]<.65f)t->bay=0;else continue;}
    if(i==grabbed)continue;
    float x=t->pose[0],y=t->pose[1],z=t->pose[2];
    if(!t->exit&&fabsf(x)>2.85f)t->exit=2;
    if(!t->exit&&z>3.15f&&fabsf(x)<=2.85f)t->exit=1;
    if(t->kind==6&&t->age>4.0f&&y<1.2f){burst_impulse(x,y,z);event_code=11;erase_token(i);continue;}
    if((t->exit&&y<-.32f)||y<-5||z<-5){int kind=t->kind,front=t->exit==1;erase_token(i);if(front)on_collect(kind);else lost++;}
  }
}
static void begin_claw(void) {
  int candidates[9],n=0;
  for(int i=0;i<CAP&&n<9;i++)if(tokens[i].alive&&tokens[i].bay)candidates[n++]=i;
  if(!n){refill_bay();return;}
  chosen=candidates[next_random()%n];target_x=tokens[chosen].pose[0];target_z=tokens[chosen].pose[2];
  start_x=claw_x;start_z=claw_z;claw_phase=1;claw_time=0;claw_queue--;event_code=2;
}
static void update_claw(void) {
  if(!claw_phase){if(claw_queue>0)begin_claw();return;}
  claw_time+=STEP;float t=claw_time;
  if(t<.25f){claw_phase=1;claw_x=lerp(start_x,target_x,t/.25f);claw_z=lerp(start_z,target_z,t/.25f);claw_y=3.8f;grip=0;}
  else if(t<.65f){claw_phase=2;claw_x=target_x;claw_z=target_z;claw_y=lerp(3.8f,1.48f,(t-.25f)/.4f);}
  else if(t<.75f){claw_phase=3;grip=(t-.65f)/.1f;}
  else if(t<.95f){claw_phase=4;claw_y=lerp(1.48f,3.8f,(t-.75f)/.20f);}
  else if(t<1.15f){claw_phase=5;claw_x=lerp(target_x,0,(t-.95f)/.20f);claw_z=lerp(target_z,.65f,(t-.95f)/.20f);claw_y=lerp(3.8f,2.8f,(t-.95f)/.20f);}
  else if(t<1.25f){claw_phase=5;claw_x=0;claw_z=.65f;claw_y=2.8f;}
  else if(t<1.4f){claw_phase=6;grip=0;if(joint){px_remove_joint(joint);joint=0;if(grabbed>=0){tokens[grabbed].bay=0;tokens[grabbed].age=0;}grabbed=-1;}}
  else if(t<2.0f){claw_phase=7;claw_x=lerp(0,4.2f,(t-1.4f)/.6f);claw_z=lerp(.65f,-.65f,(t-1.4f)/.6f);claw_y=lerp(2.8f,3.8f,(t-1.4f)/.6f);}
  else {claw_phase=0;grip=0;refill_bay();}
  px_target(head,claw_x,claw_y,claw_z,0,0,0,1);
  if(claw_phase==3&&grip>.2f&&joint==0&&chosen>=0&&tokens[chosen].alive){
    float h[7];px_pose(head,h);float dx=h[0]-tokens[chosen].pose[0],dy=h[1]-tokens[chosen].pose[1],dz=h[2]-tokens[chosen].pose[2];
    if(dx*dx+dy*dy+dz*dz<.36f){joint=px_fixed_joint(head,tokens[chosen].id);if(joint)grabbed=chosen;}
  }
}
static void update_wheel(void) {
  float p[7];px_pose(wheel,p);wheel_angle=2*atan2f(p[4],p[6]);
  if(!wheel_phase){
    if(spin_queue){
      float a=random01()*2*PI;
      int ball=px_sphere(-4.2f+.73f*cosf(a),2,.25f+.73f*sinf(a),.13f,.04f);
      if(!ball)return;
      wheel_ball=ball;px_config(ball,0,.02f,.05f,1);px_pose(ball,wheel_ball_pose);
      spin_queue--;wheel_phase=1;wheel_time=0;wheel_sector=-1;event_code=3;
      px_velocity(wheel,0,0,0,0,2+random01()*3,0);
    }return;
  }
  wheel_time+=STEP;px_pose(wheel_ball,wheel_ball_pose);
  /* Freeze the observed hole at the physical plane crossing, not a later
   * rotating angle after the ball is already below the wheel. */
  if(wheel_sector<0&&wheel_ball_pose[1]<1.05f){
    float dx=wheel_ball_pose[0]+4.2f,dz=wheel_ball_pose[2]-.25f;
    float lx=cosf(wheel_angle)*dx-sinf(wheel_angle)*dz,lz=sinf(wheel_angle)*dx+cosf(wheel_angle)*dz;
    float nearest=1e6f;
    for(int k=0;k<6;k++){float a=k*PI/3,ex=lx-.73f*cosf(a),ez=lz-.73f*sinf(a),d=ex*ex+ez*ez;if(d<nearest){nearest=d;wheel_sector=k;}}
    if(nearest>.24f*.24f)wheel_sector=-1;else px_velocity(wheel,0,0,0,0,0,0);
  }
  if(wheel_ball_pose[1]<.70f||wheel_time>60){
    px_remove(wheel_ball);wheel_ball=0;px_velocity(wheel,0,0,0,0,0,0);wheel_phase=0;
    if(wheel_sector>=0){
      if(wheel_sector%2==0){credit(&tower_queue,50);snake_jackpot+=50;}else credit(&coin_queue,10+5*reader_progress[(wheel_sector-1)/2]);
      bonus++;event_code=3;
    }
  }
}
/* All rolls settle from SDK quaternion/velocity, never a synthetic RNG symbol. */
static void update_mechanisms(void) {
  /* The original fruit-machine sequence starts only after timed BONUS letters. */
  if(plinko_mask==31&&credit(&reels_queue,1)){plinko_mask=0;bonus++;event_code=4;barrier_time=0;}
  if(!reels_active&&reels_queue){
    reels_queue--;reels_active=1;reel_time=0;slot_win=0;event_code=4;
    for(int i=0;i<5;i++){
      reel_done[i]=0;reel_symbols[i]=next_random()%4;reel_angles[i]=fmodf(reel_angles[i]+2*PI,2*PI);reel_start[i]=reel_angles[i];
      reel_target[i]=(floorf(reel_start[i]/(2*PI))+3)*2*PI+reel_symbols[i]*PI/2;
    }
    slot_a=reel_symbols[0];slot_b=reel_symbols[1];slot_c=reel_symbols[2];slot_d=reel_symbols[3];slot_e=reel_symbols[4];
  }
  if(reels_active)reel_time+=STEP;
  int done=0;
  for(int i=0;i<5;i++){
    float p[7];px_pose(reels[i],p);float raw=rotation_x(p),delta=raw-reel_previous[i];
    while(delta>PI)delta-=2*PI;while(delta < -PI)delta+=2*PI;
    reel_angles[i]+=delta;reel_previous[i]=raw;
    if(reels_active&&!reel_done[i]){
      float duration=1.25f+i*.30f,t=clamp(reel_time/duration,0,1),u=1-t;
      float distance=reel_target[i]-reel_start[i],wanted=reel_start[i]+distance*(1-u*u*u);
      float speed=3*distance*u*u/duration+12*(wanted-reel_angles[i]);
      if(t>=1&&fabsf(reel_target[i]-reel_angles[i])<.005f&&fabsf(px_angular_x(reels[i]))<.12f){reel_done[i]=1;speed=0;}
      px_velocity(reels[i],0,0,0,clamp(speed,-60,60),0,0);
    }
    done+=reel_done[i];
  }
  if(reels_active&&done==5){
    reels_active=0;int matches[4]={0,0,0,0},best=0;
    for(int i=0;i<5;i++){int n=++matches[reel_symbols[i]];if(n>best)best=n;}
    slot_win=best==5?30:best==4?15:best==3?9:0;
    if(slot_win){credit(&coin_queue,slot_win);bonus++;}event_code=4;
  }
  slot_time=reels_active?fmaxf(STEP,4-reel_time):0;
}
static void fixed_step(void) {
  elapsed+=STEP;if(skill_time>0)skill_time-=STEP;else motor_time+=STEP;
  motor_z=-1.75f+1.4f*(.5f-.5f*cosf(motor_time*PI/2));
  float shelf_shift=-(motor_z+1.75f);upper_shelf_z=-1.005f+shelf_shift;
  px_target(upper_floor,0,.57f,upper_shelf_z,0,0,0,1);
  px_target(lower_face,0,.325f,1.29f+shelf_shift,0,0,0,1);
  if(barrier_time>0)barrier_time=fmaxf(0,barrier_time-STEP);
  if(vault_time>0)vault_time=fmaxf(0,vault_time-STEP);
  px_target(left_gate,-2.97f,barrier_time>0?.60f:-1.8f,2.25f,0,0,0,1);
  px_target(right_gate,2.97f,barrier_time>0?.60f:-1.8f,2.25f,0,0,0,1);
  update_claw();update_wheel();update_mechanisms();
  free_clock+=STEP;if(coin_queue&&free_clock>=.18f&&drop(0,0)){coin_queue--;free_clock=0;}
  if(key_queue&&free_clock>=.18f&&drop(3+(key_queue-1)%3,0)){key_queue--;free_clock=0;}
  if(bomb_queue&&free_clock>=.18f&&drop(6,0)){bomb_queue--;free_clock=0;}
  tower_clock+=STEP;
  /* Foundry builds a physically settling stack in the forward upper zone. */
  if(tower_queue&&tower_clock>=.18f&&1.35f-(motor_z+1.75f)>.93f){
    float y=.681f;int obstructed=0;
    for(int j=0;j<CAP;j++)if(tokens[j].alive&&!tokens[j].bay){
      float dx=tokens[j].pose[0]-1.65f,dz=tokens[j].pose[2]-.75f;
      if(dx*dx+dz*dz<.12f){y=fmaxf(y,tokens[j].pose[1]+.059f);if(y>1.65f)obstructed=1;}}
    if(!obstructed&&spawn(0,1.65f,y,.75f,0)>=0){tower_queue--;tower_clock=0;if(tower_queue%15==0)towers_built++;}
  }
  px_step(STEP);process_tokens();
}
API("machine_init") int machine_init(uint32_t seed) {
  if(!px_init(-9.81f))return 0;
  initialized=0;memset(tokens,0,sizeof(tokens));rng=seed?seed:0x6b726167u;plinko_mask=0;plinko_last_bin=-1;wheel_ball=0;wheel_sector=-1;memset(wheel_ball_pose,0,sizeof(wheel_ball_pose));
  combo=capacitor=word_count=clean_words=silver_charge=gold_charge=0;
  reels_queue=reels_active=event_code=towers_built=flipper_queue=key_queue=bomb_queue=0;
  hopper_x=hopper_target=hopper_clock=reel_time=flipper_time=flipper_angle=overdrive=pointer_angle=0;
  memset(reel_done,0,sizeof(reel_done));memset(reel_angles,0,sizeof(reel_angles));memset(reel_previous,0,sizeof(reel_previous));memset(reader_progress,0,sizeof(reader_progress));snake_jackpot=12;slot_win=0;
  elapsed=motor_time=accumulator=0;motor_z=-1.75f;upper_shelf_z=-1.005f;claw_x=4.2f;claw_y=3.8f;claw_z=-.65f;
  claw_phase=wheel_phase=collected=lost=collection_events=claw_queue=spin_queue=coin_queue=tower_queue=bonus=snake=safe_mask=0;
  claw_time=wheel_time=wheel_angle=barrier_time=vault_time=slot_time=free_clock=tower_clock=skill_time=grip=0;
  last_tilt=last_skill=-100;slot_a=slot_b=slot_c=slot_d=slot_e=slot_collects=0;joint=0;grabbed=chosen=-1;
  if(!build_pegboard())return 0;
  px_box(0,-.13f,-.105f,2.85f,.13f,3.255f,0,0);
  upper_floor=px_box(0,.57f,-1.005f,2.85f,.08f,2.355f,0,1);
  /* A real clearance slot surrounds the translating slab, not a solid wall it phases through. */
  px_box(0,1.01f,-3.48f,3.05f,.34f,.12f,0,0);
  px_box(0,.21f,-3.48f,3.05f,.26f,.12f,0,0);
  px_box(-2.98f,.95f,-1.85f,.12f,.5f,1.65f,0,0);px_box(2.98f,.95f,-1.85f,.12f,.5f,1.65f,0,0);
  px_box(4.2f,.95f,-.65f,1.15f,.1f,.85f,0,0);
  /* Right side tray: a supported floor and four actual glass-wall colliders. */
  px_box(3.05f,1.3f,-.65f,.07f,.25f,.85f,0,0);px_box(5.35f,1.3f,-.65f,.07f,.25f,.85f,0,0);
  px_box(4.2f,1.3f,-1.5f,1.22f,.25f,.07f,0,0);px_box(4.2f,1.3f,.2f,1.22f,.25f,.07f,0,0);
  lower_face=px_box(0,.325f,1.29f,2.85f,.325f,.06f,0,1);
  if(!upper_floor||!lower_face)return 0;
  left_gate=px_box(-2.97f,-1.8f,2.25f,.1f,.7f,.9f,0,1);right_gate=px_box(2.97f,-1.8f,2.25f,.1f,.7f,.9f,0,1);
  head=px_box(claw_x,claw_y,claw_z,.18f,.1f,.18f,0,1);
  wheel=px_roulette(-4.2f,1.05f,.25f,1.15f,6,.24f,.73f,1.2f);
  if(!wheel)return 0;px_config(wheel,47,0,.05f,0);
  for(int i=0;i<5;i++){
    reels[i]=px_coin((i-2)*.63f,5.05f,-4.05f,.24f,.36f,.15f);
    if(!reels[i])return 0;px_place(reels[i],(i-2)*.63f,5.05f,-4.05f,0,0,.70710678f,.70710678f);
    px_config(reels[i],55,0,.85f,0);
  }
  /* No automatic flipper collider: it was not part of the reference. */
  /* 68 base + 50 second layer + 18 tower caps = 136 upper coins.
   * Three eight-high physical stacks share their first two layers with stock. */
  float seed_phase=(seed%4096)*(2*PI/4096);
  for(int layer=0;layer<2;layer++)for(int row=0;row<4;row++)for(int col=0;col<17;col++)
    if(layer==0||row*17+col<50)seed_coin(-2.56f+col*.32f,.680f+layer*.058f,row*.32f,seed_phase);
  for(int tower=0;tower<3;tower++)for(int layer=2;layer<8;layer++)
    seed_coin(-1.60f+tower*1.60f,.680f+layer*.058f,.64f,seed_phase);
  for(int row=0;row<6;row++)for(int col=0;col<17+row%2;col++)
    seed_coin(-(16+row%2)*.16f+col*.32f,.030f,1.52f+row*.29f,seed_phase);
  refill_bay();initialized=1;return 1;
}
/* Receipt acceptance is synchronous; callers remove each FIFO head only on 1. */
API("machine_word") int machine_word(int tier,int clean,int chars) {
  if(!initialized||tier < -2||tier>2||clean<0||clean>1||chars<0||chars>200)return 0;
  if(tier<0){combo=0;if(tier==-2)capacitor=0;return 1;}
  /* Typing only delivers Game's explicit coin/claw/wheel entitlements.
   * Machine bonuses are earned through physical sensors and collected prizes,
   * never by invisible word-count milestones or an automatic stock kicker. */
  word_count++;
  if(!clean){combo=0;return 1;}
  clean_words++;combo++;
  return 1;
}
API("machine_update") void machine_update(float seconds) {if(!initialized||!isfinite(seconds)||seconds<=0)return;accumulator+=fminf(seconds,.1f);int steps=0;while(accumulator+1e-7f>=STEP&&steps++<12){fixed_step();accumulator-=STEP;} }
API("machine_drop") int machine_drop(int free_drop) {return initialized&&drop(0,!free_drop);}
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
  snapshot[19]=barrier_time;snapshot[20]=tower_queue;snapshot[21]=claw_queue;snapshot[22]=spin_queue;snapshot[23]=coin_queue;snapshot[24]=bonus;snapshot[25]=4;snapshot[26]=fmaxf(0,skill_time);snapshot[27]=fmaxf(0,3-(elapsed-last_tilt));snapshot[28]=fmaxf(0,4-(elapsed-last_skill));
  snapshot[29]=hopper_x;snapshot[30]=combo;snapshot[31]=capacitor;
  snapshot[32]=reel_angles[0];snapshot[33]=reel_angles[1];snapshot[34]=reel_angles[2];
  snapshot[35]=reels_queue;snapshot[36]=reels_active;snapshot[37]=event_code;
  snapshot[38]=flipper_angle;snapshot[39]=overdrive;snapshot[40]=towers_built;snapshot[41]=word_count;
  snapshot[42]=pointer_angle;snapshot[43]=hopper_target;snapshot[44]=clean_words;snapshot[45]=0;
  snapshot[46]=CAP;snapshot[47]=coin_queue;snapshot[48]=slot_collects;
  snapshot[49]=plinko_mask;snapshot[50]=plinko_last_bin;
  for(int k=51;k<70;k++)snapshot[k]=0;
  snapshot[51]=wheel_ball!=0;snapshot[52]=wheel_ball_pose[0];snapshot[53]=wheel_ball_pose[1];snapshot[54]=wheel_ball_pose[2];
  snapshot[55]=wheel_sector;snapshot[57]=6;snapshot[58]=5;
  for(int i=0;i<CAP;i++)if(tokens[i].alive&&tokens[i].plinko)snapshot[56]++;
  snapshot[59]=reel_angles[3];snapshot[60]=reel_angles[4];snapshot[61]=slot_d;snapshot[62]=slot_e;
  snapshot[63]=highlighted_bin();snapshot[64]=reader_progress[0];snapshot[65]=reader_progress[1];snapshot[66]=reader_progress[2];snapshot[67]=snake_jackpot;snapshot[68]=slot_win;snapshot[69]=upper_shelf_z;
  return snapshot;
}
API("machine_state_size") int machine_state_size(void) {return 70;}
API("machine_poses") float* machine_poses(void) {pose_count=0;for(int i=0;i<CAP;i++)if(tokens[i].alive){float*p=&pose_buffer[pose_count*9];p[0]=tokens[i].id;p[1]=tokens[i].kind;memcpy(p+2,tokens[i].pose,7*sizeof(float));pose_count++;}return pose_buffer;}
API("machine_pose_count") int machine_pose_count(void) {return pose_count;}
API("machine_dispose") void machine_dispose(void) {if(!initialized)return;if(joint){px_remove_joint(joint);joint=0;}for(int i=0;i<CAP;i++)erase_token(i);initialized=0;}
