import * as THREE from 'three';
import { TRIAL, type KoiRun } from './koi-engine.js';

// One analytic inlay behind the active sprite. No canvas reads or texture
// uploads on the timer tick. The five small cuts mark the six pace splits.
const fragmentShader=`
varying vec2 v;
uniform float aspect, fill, heat, time, idle;
vec3 ink(float t) {
  vec3 c=mix(vec3(.24,.56,1.),vec3(.03,.85,1.),smoothstep(0.,.1875,t));
  c=mix(c,vec3(.15,1.,.72),smoothstep(.1875,.375,t));
  c=mix(c,vec3(1.,.76,.18),smoothstep(.375,.5625,t));
  c=mix(c,vec3(1.,.32,.19),smoothstep(.5625,.75,t));
  return mix(c,vec3(.96,.32,1.),smoothstep(.75,1.,t));
}
void main(){
  vec2 p=vec2((v.x-.5)*aspect,v.y-.5);
  float edge=.466-length(vec2(max(0.,abs(p.x)-aspect*.5+.5),p.y));
  float aa=max(fwidth(edge),.004);
  float alpha=smoothstep(0.,aa,edge);
  vec3 tint=ink(heat);
  float wave=.044*sin(time*4.+p.y*7.)+.018*sin(time*7.-p.y*12.);
  float head=mix(-.11,aspect+.11,fill)-v.x*aspect+wave;
  float wet=smoothstep(-aa,aa,head);
  float line=1.-smoothstep(.012,.029,abs(head));
  float bevel=1.-smoothstep(.017,.017+aa,edge);
  // Near-black glass so the white word always stays readable; the 15s progression is carried by
  // a thin wet meniscus line with a faint tinted reservoir instead of a bright colored fill.
  vec3 base=vec3(.006,.010,.014);
  vec3 liquid=mix(base,tint,.09+.10*pow(abs(p.y)*2.,2.)+.07*exp(-abs(head)*4.));
  vec3 col=mix(base,liquid,wet);
  col=mix(col,tint,.15*exp(-abs(head)*5.)+.40*line);
  col=mix(col,mix(vec3(.65,.78,.82)*.28,tint*.42,wet),bevel);
  float tick=(1.-smoothstep(.006,.006+aa,abs(fract(v.x*6.+.5)-.5)*aspect/6.))*step(.37,-p.y);
  col+=tick*vec3(.28,.31,.31);
  col=mix(col,base,idle*.45);
  gl_FragColor=vec4(col,alpha*.985);
}`;

export class Gauge {
  private uniforms={aspect:{value:1},fill:{value:0},heat:{value:0},time:{value:0},idle:{value:0}};
  private mesh=new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.ShaderMaterial({
    uniforms:this.uniforms,depthWrite:false,depthTest:false,transparent:true,
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader
  }));
  constructor(parent:THREE.Group){
    this.mesh.name='koi-sprint';this.mesh.renderOrder=-52.5;parent.add(this.mesh);
  }
  place(x:number,y:number,w:number,h:number,r:KoiRun,dt:number,reduced:boolean) {
    this.mesh.position.set(x,-y,0);this.mesh.scale.set(w,h,1);
    const u=this.uniforms,p=r.pace,won=!!r.receipt && r.receipt.tier>0 && r.sprintTime>0 && !r.dirty && !r.warning;
    u.aspect.value=w/h;
    u.fill.value=won?1:p.elapsed/TRIAL;
    const heat=Math.max(0,Math.min(1,((won?r.lastSprint:p.wpm)-40)/160));
    u.heat.value=won ? heat : u.heat.value+(heat-u.heat.value)*(reduced || !p.wpm ? 1:1-Math.exp(-dt*11));
    u.idle.value=!won && p.elapsed?1-p.fuse:0;
    if(!reduced)u.time.value=(u.time.value+dt)%(Math.PI*2);
  }
  dispose(){this.mesh.geometry.dispose();this.mesh.material.dispose();}
}
