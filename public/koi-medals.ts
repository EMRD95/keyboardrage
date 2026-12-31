import * as THREE from 'three';
import type { Frame } from './koi-art.js';
import { FESTIVAL_CAPACITY as CAPACITY, EDGE, THICK, WIDTH, MEDAL, type KoiTable } from './koi-table.js';

// The screen projection is shared by the pusher, its contact shadows and the
// real cylinder meshes. Depth testing sorts tips, stacked coins and tumbles.
const project = `
attribute vec4 pose; // world XYZ, face denomination
attribute vec4 info; // PhysX quaternion XYZW
attribute float castSize;
uniform vec4 screen; // width, height, deck y, deck depth
uniform float diameter;
vec4 project(vec3 p) {
  float mag = .74 / (1. - .26 * p.z / ${EDGE});
  vec2 pixel = vec2((p.x-${WIDTH/2})*diameter, screen.w*p.z/${EDGE} - p.y*diameter*.84) * mag;
  pixel += vec2(screen.x*.5,screen.z);
  return vec4(pixel.x*2./screen.x-1., 1.-pixel.y*2./screen.y, max(-.96,.41-p.z*.04-p.y*.018),1.);
}
`;
const metalVertex=project+`
varying vec3 local;
varying vec3 face;
varying vec3 n;
varying vec3 props;
varying float screenY;
vec3 rotateQ(vec3 p) {
  return p+2.*cross(info.xyz,cross(info.xyz,p)+info.w*p);
}
void main() {
  local=position; face=normal; n=rotateQ(normal);
  props=vec3(pose.w,clamp(.94+min(pose.y,1.)*.06,.29,1.),info.y*info.w*2.);
  gl_Position=project(pose.xyz+rotateQ(position)*castSize);
  screenY=(1.-gl_Position.y)*.5*screen.y;
}`;
const metalPixel=`
uniform sampler2D gifts;
uniform sampler2D sakura;
uniform sampler2D prize;
uniform float well;
varying vec3 local;
varying vec3 face;
varying vec3 n;
varying vec3 props;
varying float screenY;
const vec3 SPEC_DIR = normalize(vec3(-.44,0.,.86));
const vec3 KEY_DIR = normalize(vec3(-.57,.82,.39));
void main() {
  if(screenY>=well) discard;
  vec3 rgb;
  if(abs(local.y)>.0799) {
    vec2 st = local.xz * vec2(.998,-.998) + .5;
    rgb = texture2D(sakura,st).rgb;
    float r=length(local.xz);
    rgb*=.84+.13*abs(n.y);
    float streak = dot(local.xz,vec2(.79,.62))+.39*sin(props.z*1.6)+.52*n.x;
    rgb+= vec3(.16,.15,.13)*pow(max(0.,1.-abs(streak)*4.),3.);
    rgb=mix(rgb,vec3(1.,.84,.42),.63*smoothstep(.479,.497,r));
  } else {
    float spec=pow(max(0.,dot(normalize(n),SPEC_DIR)),12.);
    float ridge=sin(atan(local.z,local.x)*80.);
    float rim=smoothstep(.059,.079,abs(local.y));
    rgb=mix(vec3(.4,.13,.024),vec3(.99,.54,.06),.4+.34*ridge+.23*n.z);
    rgb+=vec3(.65,.61,.41)*(spec*.52+rim*.38);
  }
  if(props.x>=32. && abs(local.y)>.0799){
    float id=floor(props.x-32.+.5);
    vec2 uv=local.xz*.998+.5;
    rgb=texture2D(gifts,(vec2(mod(id,4.),floor(id/4.))+uv)/vec2(4.,3.)).rgb;
  } else if(props.x>10. && abs(local.y)>.0799) {
    rgb=texture2D(prize,local.xz * vec2(.998,-.998) + .5).rgb;
  } else if(props.x>2.) {
    float lum=dot(rgb,vec3(.35,.52,.13));
    vec3 tint=props.x>4. ? vec3(1.25,.25,.16) : vec3(.09,1.12,1.04);
    vec3 enamel=tint*lum+vec3(.83,.74,.57)*smoothstep(.72,1.07,lum);
    rgb=mix(rgb,enamel,1.-smoothstep(.393,.416,length(local.xz)));
  }
  gl_FragColor=vec4(rgb*props.y*(.89+.14*max(0.,dot(n,KEY_DIR))),1.);
}`;
// Depth-tested contact decals also shade the course *below* a stacked coin.
const shadeVertex=project+`
varying float overLip;
varying vec2 v;
varying float weight;
void main() {
  v=position.xy;
  float up=abs(1.-2.*dot(info.xz,info.xz));
  float foot=pose.y-${THICK/2}*up-.5*sqrt(max(0.,1.-up*up));
  weight=step(-.04,foot)*step(foot,1.8);
  float z=pose.z+v.y*1.35+.066;
  overLip=z-${EDGE};
  gl_Position=project(vec3(pose.x+v.x*1.35+.027,foot+.009,z));
}`;
const shadePixel=`
varying float overLip;
varying vec2 v;
varying float weight;
void main(){if(overLip>0.)discard;float a=1.-smoothstep(.28,.5,length(v));gl_FragColor=vec4(.04,.009,.006,weight*a*.54);}`;

export class MedalBatch {
  private pose = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY*4),4).setUsage(THREE.DynamicDrawUsage);
  private info = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY*4),4).setUsage(THREE.DynamicDrawUsage);
  private screen = new THREE.Vector4();
  private diameter = {value:1};
  private well = {value:0};
  private size=new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY),1).setUsage(THREE.DynamicDrawUsage);
  private face: THREE.Texture;
  private gifts?: THREE.Texture;
  private prize: THREE.Texture;
  private meshes: THREE.Mesh<THREE.InstancedBufferGeometry,THREE.ShaderMaterial>[] = [];


  constructor(group:THREE.Group,image:HTMLImageElement,koi:HTMLImageElement,sheet?:HTMLCanvasElement) {
    if(sheet){this.gifts=new THREE.CanvasTexture(sheet);this.gifts.flipY=false;}
    this.prize=new THREE.Texture(koi); this.prize.needsUpdate=true;
    this.face = new THREE.Texture(image); this.face.needsUpdate=true;
    for (const body of [false,true]) {
      const h=THICK/2,b=MEDAL.bevel;
      const shape = body ? new THREE.LatheGeometry([
        new THREE.Vector2(0,-h),new THREE.Vector2(.5-b,-h),new THREE.Vector2(.5,b-h),
        new THREE.Vector2(.5,h-b),new THREE.Vector2(.5-b,h),new THREE.Vector2(0,h)
      ],MEDAL.facets) : new THREE.PlaneGeometry();
      const geometry=new THREE.InstancedBufferGeometry();
      geometry.index=shape.index;
      for(const key of Object.keys(shape.attributes))geometry.setAttribute(key,shape.attributes[key]);
      geometry.setAttribute('pose',this.pose);geometry.setAttribute('info',this.info);
      geometry.setAttribute('castSize',this.size);geometry.instanceCount=0;
      const material=new THREE.ShaderMaterial({
        uniforms:{gifts:{value:this.gifts??this.face},screen:{value:this.screen},diameter:this.diameter,well:this.well,sakura:{value:this.face},prize:{value:this.prize}},
        vertexShader:body?metalVertex:shadeVertex,fragmentShader:body?metalPixel:shadePixel,
        transparent:true,depthTest:true,depthWrite:body,side:THREE.DoubleSide,forceSinglePass:true
      });
      const mesh=new THREE.Mesh(geometry,material);
      mesh.frustumCulled=false; mesh.renderOrder=body?-62:-61;
      this.meshes.push(mesh); group.add(mesh);
    }
  }
  resize(l:Frame) { this.screen.set(l.w,l.h,l.deck,l.depth);this.diameter.value=l.unit;this.well.value=l.front; }
  update(board:KoiTable,reduced:boolean) {
    let i=0;
    for(const c of board.disks) {
      this.pose.setXYZW(i,c.x,c.y,c.z,c.gift===undefined?c.value:32+c.gift);
      this.info.setXYZW(i,c.qx,c.qy,c.qz,c.qw);
      // Only the first instant of minting changes the die's apparent size.
      // The centre, orientation and entire free fall are the solver's pose.
      const appear=!reduced && c.origin ? Math.min(1,c.age/.13) : 1;
      this.size.setX(i,appear*appear*(3-2*appear));i++;
    }
    this.meshes[0].geometry.instanceCount=this.meshes[1].geometry.instanceCount=i;
    // Upload only the active slice of instanced attributes instead of the entire 1104-slot capacity.
    this.pose.clearUpdateRanges(); this.pose.addUpdateRange(0, i * 4);
    this.info.clearUpdateRanges(); this.info.addUpdateRange(0, i * 4);
    this.size.clearUpdateRanges(); this.size.addUpdateRange(0, i);
    this.pose.needsUpdate=this.info.needsUpdate=this.size.needsUpdate=true;
  }
  dispose() {
    for(const mesh of this.meshes) {mesh.geometry.dispose();mesh.material.dispose();}
    this.gifts?.dispose();this.face.dispose();this.prize.dispose();
  }
}