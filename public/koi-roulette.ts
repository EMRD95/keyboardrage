import * as THREE from 'three';
import { POCKETS, DIAMOND, FRET, CUP, TRACK, BALL, type Wheel } from './koi-sides.js';
import { emblem, type Frame } from './koi-art.js';

// The rotor, fixed bowl and ball occupy the same depth buffer. Distances are
// in bowl radii. +Z points down the screen, +Y lifts the spindle off the cone.
const TAU=Math.PI*2, pitch=TAU/POCKETS.length;
const GOLD=0, WOOD=1, BLACK=2, ENAMEL=3, CUPPING=4, IVORY=5, STEEL=6;
function enamel(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
  const c=canvas.getContext('2d')!;
  c.translate(512,512);c.scale(650,650);
  const enamel={house:'#0a2031',drops:'#07645f',tower:'#a6261a',ball:'#20438c',koi:'#008770'};
  for(const [i,kind] of POCKETS.entries()){
    c.save();c.rotate(i*pitch);
    c.beginPath();c.moveTo(0,0);c.arc(0,0,.78,-Math.PI/2-pitch*.51,-Math.PI/2+pitch*.51);c.closePath();
    const g=c.createLinearGradient(0,-.765,0,-.41);
    g.addColorStop(0,'#100d17');g.addColorStop(.24,enamel[kind]);
    g.addColorStop(.72,enamel[kind]);g.addColorStop(1,'#130d13');
    c.fillStyle=g;c.fill();
    c.beginPath();c.arc(0,-(FRET+.754)*.5,.159,0,TAU);
    c.fillStyle='#071720cc';c.fill();c.strokeStyle='#dcb05a';c.lineWidth=.009;c.stroke();
    emblem(c,kind,0,-(FRET+.754)*.5,.325);
    c.restore();
  }
  const tex=new THREE.CanvasTexture(canvas);tex.anisotropy=4;return tex;
}

// Bake each assembly into one draw call, not one material per wedge.
class TurnedParts {
  private pos:number[]=[];
  private normal:number[]=[];
  private kind:number[]=[];
  private indices:number[]=[];
  part(g:THREE.BufferGeometry,kind:number) {
    const first=this.kind.length,p=g.getAttribute('position'),n=g.getAttribute('normal');
    for(let i=0;i<p.count;i++) {
      this.pos.push(p.getX(i),p.getY(i),p.getZ(i));
      this.normal.push(n.getX(i),n.getY(i),n.getZ(i));this.kind.push(kind);
    }
    if(g.index)for(let i=0;i<g.index.count;i++)this.indices.push(first+g.index.getX(i));
    else for(let i=0;i<p.count;i++)this.indices.push(first+i);
    g.dispose();
  }
  lathe(k:number,...path:number[][]) {
    this.part(new THREE.LatheGeometry(path.map(([r,y])=>new THREE.Vector2(r,y)),144),k);
  }
  ring(r:number,y:number,d:number,k=GOLD) {
    this.part(new THREE.TorusGeometry(r,d,8,144).rotateX(Math.PI/2).translate(0,y,0),k);
  }
  finish(){
    const g=new THREE.BufferGeometry();g.setIndex(this.indices);
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(this.normal,3));
    g.setAttribute('kind',new THREE.Float32BufferAttribute(this.kind,1));
    return g;
  }
}
function bowl(){
  const b=new TurnedParts();
  b.lathe(WOOD,[.89,-.24],[.985,-.16],[1,-.116],[1,.133],[.988,.156],[.956,.164],[.94,.163]);
  b.ring(.986,-.14,.015);b.ring(.999,-.045,.007);b.ring(.972,.157,.01);
  b.lathe(GOLD,[.954,.16],[.944,.18],[.917,.183],[.909,.167],[.896,.107]);
  b.lathe(BLACK,[.907,.157],[.893,.117],[.882,.095],[.855,.086],[.82,.076]);
  b.lathe(WOOD,[.855,.088],[.768,.024],[.745,.022],[.738,-.1]);
  b.ring(.854,.092,.008);b.ring(.761,.021,.009);b.ring(.907,.138,.005,STEEL);
  for(let i=0;i<8;i++) {
    const angle=i*TAU/8,stone=new THREE.OctahedronGeometry(1).scale(.027,.024,.048);
    stone.translate(0,.071,-DIAMOND).rotateY(-angle);b.part(stone,STEEL);
  }
  return b.finish();
}
function rotor(){
  const b=new TurnedParts();
  b.lathe(ENAMEL,[.754,.021],[FRET,.012]);
  b.lathe(CUPPING,[FRET,.011],[FRET,-.048],[CUP-.066,-.048],[CUP-.07,.006]);
  b.ring(FRET,.012,.008);b.ring(CUP-.07,.013,.012);
  for(let i=0;i<POCKETS.length;i++) {
    const a=-(i+.5)*pitch;
    b.part(new THREE.BoxGeometry(.016,.065,FRET-.305).translate(0,-.013,-CUP).rotateY(a),GOLD);
    b.part(new THREE.BoxGeometry(.01,.012,.754-FRET).rotateX(-.029).translate(0,.019,-(FRET+.754)*.5).rotateY(a),GOLD);
  }
  b.lathe(WOOD,[CUP-.066,.014],[CUP-.084,.042],[CUP-.124,.084],[CUP-.18,.161],[.1,.19]);
  b.ring(CUP-.08,.05,.009);b.ring(CUP-.126,.085,.005);b.ring(CUP-.155,.129,.006);
  b.lathe(GOLD,[.185,.161],[.18,.19],[.165,.202],[.123,.207],[.116,.239],[.067,.278],[.052,.32],[.052,.39]);
  b.ring(.118,.218,.014,BLACK);b.ring(.058,.32,.012);
  for(let i=0;i<4;i++) {
    const a=i*Math.PI/2;
    b.part(new THREE.CylinderGeometry(.013,.019,.218,12).rotateX(Math.PI*.5).translate(0,.346,.13).rotateY(a),GOLD);
    b.part(new THREE.SphereGeometry(.032,14,9).translate(0,.346,.242).rotateY(a),GOLD);
  }
  b.part(new THREE.SphereGeometry(.069,24,16).translate(0,.391,0),GOLD);
  return b.finish();
}
const vertexShader=`
attribute float kind;
uniform vec4 screen;
uniform float radius,angle;
uniform vec3 shift;
varying vec3 local,world,axis;
varying float materialId;
void main(){
  local=position;axis=normal;materialId=kind;
  mat2 r=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
  world=position;world.xz=r*position.xz;world+=shift;axis.xz=r*normal.xz;
  vec2 pixel=screen.xy+vec2(world.x,.827*world.z-.562*world.y)*radius;
  gl_Position=vec4(2.*pixel.x/screen.z-1.,1.-2.*pixel.y/screen.w,.04-.22*dot(world,vec3(0.,.827,.562)),1.);
}`;
const fragmentShader=`
uniform sampler2D finishMap;
uniform vec3 ivory;
uniform vec2 selected;
varying vec3 local,world,axis;
varying float materialId;
void main(){
  vec3 eye=vec3(0.,.827,.562),n=normalize(axis);
  if(dot(n,eye)<0.)n=-n;
  vec3 r=reflect(-eye,n),lightDir=normalize(vec3(-.6,.79,-.23));
  float spec=pow(max(0.,dot(r,lightDir)),32.);
  float key=.63+.42*max(0.,dot(n,lightDir));
  float u=length(local.xz),stripe=pow(max(0.,1.-abs(r.x+.46)*2.7),3.);
  float soft=pow(max(0.,1.-abs(r.y-.51)*2.3),2.);
  float gold=.41+.28*r.y+.14*r.x+.32*stripe+.34*soft;
  vec3 col;
  if(materialId<.5)col=vec3(1.,.72,.35)*gold+vec3(.44,.27,.11);
  else if(materialId<1.5){
    float grain=sin(u*401.+world.y*625.+sin(local.x*29.)+sin(local.z*14.)*3.);
    col=vec3(.38,.115,.045)*(.88+.09*grain+.19*sin(106.*u))*key;
    col+=.18*stripe+.08*soft;
  }else if(materialId<2.5)col=vec3(.033,.045,.052)+.19*soft+.17*stripe;
  else if(materialId<3.5){
    col=texture2D(finishMap,vec2(local.x,-local.z)*.634765625+.5).rgb;
    float highlight=step(${Math.cos(pitch*.5)},dot(local.xz/u,selected));
    col=col*(1.+.42*highlight)+highlight*vec3(.24,.165,.044);
  }
  else if(materialId<4.5){
    vec3 base=texture2D(finishMap,vec2(local.x,-local.z)/u*.456+.5).rgb;
    col=base*(.31+.49*smoothstep(.31,.4,u))+.07*soft;
  }else if(materialId<5.5)col=vec3(1.,.97,.84)*(.45+.54*max(0.,dot(n,lightDir))+.18*dot(n,eye));
  else col=vec3(.59,.67,.73)*(.38+gold);
  col+=vec3(.93,.88,.72)*spec;
  if(materialId<4.5)col*=.32+.68*smoothstep(.012,.062,length(world.xz-ivory.xz-vec2(.01,.014)));
  gl_FragColor=vec4(col,1.);
}`;
export class Roulette {
  private map=enamel();
  private screen=new THREE.Vector4();
  private ivory=new THREE.Vector3();
  private selected=new THREE.Vector2();
  private angle={value:0};
  private radius={value:1};
  private pieces:THREE.Mesh<THREE.BufferGeometry,THREE.ShaderMaterial>[]=[];
  constructor(parent:THREE.Group){
    const orb=new TurnedParts();orb.part(new THREE.SphereGeometry(BALL,20,12),IVORY);
    [bowl(),rotor(),orb.finish()].forEach((g,i)=>{
      const material=new THREE.ShaderMaterial({vertexShader,fragmentShader,
        transparent:true,depthTest:true,depthWrite:true,forceSinglePass:true,side:THREE.DoubleSide,
        uniforms:{screen:{value:this.screen},selected:{value:this.selected},angle:i===1?this.angle:{value:0},radius:this.radius,
          shift:{value:i===2?this.ivory:new THREE.Vector3()},ivory:{value:this.ivory},finishMap:{value:this.map}}
      });
      const m=new THREE.Mesh(g,material);m.frustumCulled=false;
      m.name=['koi-bowl','koi-wheel','koi-ivory'][i];m.renderOrder=-78+i;
      parent.add(m);this.pieces.push(m);
    });
  }
  sync(l:Frame,w:Wheel,reduced:boolean){
    this.screen.set(l.wingX,l.wingY,l.w,l.h);this.radius.value=l.size*.5;
    if(w.pocket!==-1 && w.busy)this.selected.set(Math.sin(w.pocket*pitch),-Math.cos(w.pocket*pitch));
    else this.selected.set(0,0);
    if(reduced && w.busy && !w.result)return;
    this.angle.value=w.angle;
    const y=w.radius>=FRET ? .014+.083*(w.radius-FRET)/(TRACK-FRET) : -.047+.06*(w.radius-CUP)/(FRET-CUP);
    this.ivory.set(Math.sin(w.ball)*w.radius,y+BALL,-Math.cos(w.ball)*w.radius);
  }
  dispose(){for(const m of this.pieces){m.geometry.dispose();m.material.dispose();}this.map.dispose();}
}
