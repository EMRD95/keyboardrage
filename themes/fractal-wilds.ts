import * as THREE from 'three';
import type { CustomThreeThemeDefinition, ThreeThemeContext, ThreeThemeRuntime, ThreeThemeResizeInfo, ThreeThemeUpdateInfo } from './types.js';
import { flightCenter, renderSize } from './fractal-wilds-world.js';
import { FRACTAL_WILDS_FRAGMENT } from './fractal-wilds-shader.js';

class FractalWildsBackground implements ThreeThemeRuntime {
  private readonly world = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly target = new THREE.WebGLRenderTarget(1,1,{depthBuffer:false,stencilBuffer:false});
  private readonly position = new THREE.Vector3();
  private readonly forward = new THREE.Vector3(0,0,1);
  private readonly desired = new THREE.Vector3();
  private readonly seed = Math.random()*10000;
  private readonly uniforms = {
    uTime:{value:0},uSeed:{value:this.seed},
    uResolution:{value:new THREE.Vector2(1,1)},
    uCamera:{value:this.position},uForward:{value:this.forward},
  };
  private readonly volume: THREE.Mesh<THREE.PlaneGeometry,THREE.ShaderMaterial>;
  private readonly display: THREE.Mesh<THREE.PlaneGeometry,THREE.ShaderMaterial>;
  private time=0;
  private visible=false;
  private disposed=false;
  private width=1;
  private height=1;
  private quality=.85;
  private frameAverage=16.7;
  private sampleTime=0;
  private readonly reducedMotion=typeof matchMedia==='function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private readonly context: ThreeThemeContext) {
    this.position.z=this.seed%500;
    this.fly(0);
    this.forward.copy(this.desired);
    this.volume=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
      uniforms:this.uniforms,
      vertexShader:`varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:FRACTAL_WILDS_FRAGMENT,depthTest:false,depthWrite:false,
    }));
    this.volume.frustumCulled=false;
    this.world.add(this.volume);
    this.display=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.ShaderMaterial({
      uniforms:{uTexture:{value:this.target.texture}},
      vertexShader:`varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`precision highp float; varying vec2 vUv; uniform sampler2D uTexture;
        void main(){gl_FragColor=texture2D(uTexture,vUv);
          #include <colorspace_fragment>
        }`,depthTest:false,depthWrite:false,
    }));
    this.display.frustumCulled=false;
    this.display.renderOrder=-93;
    this.display.visible=false;
    context.scene.add(this.display);
  }
  private fly(dt:number) {
    // Continuous forward travel through an analytically carved passage. No
    // cavity or tile boundary can stop the camera, no teleport/scene reset.
    const speed=5.6+.8*Math.sin(this.time*.23)+.4*Math.sin(this.time*.47);
    this.position.z+=dt*speed;
    const center=flightCenter(this.position.z);
    this.position.x=center.x+.22*Math.sin(this.time*.55+this.seed);
    this.position.y=center.y+.18*Math.cos(this.time*.43);
    const ahead=flightCenter(this.position.z+6);
    this.desired.set(ahead.x-this.position.x,ahead.y-this.position.y,6).normalize();
    this.forward.lerp(this.desired,1-Math.exp(-dt*3)).normalize();
  }
  setVisible(visible:boolean){this.visible=visible;this.display.visible=visible;}
  resize(info:ThreeThemeResizeInfo){
    this.width=info.width;this.height=info.height;
    this.display.position.set(info.centerX,info.centerY,-500);
    this.display.scale.set(info.visibleWidth,info.visibleHeight,1);
    this.resizeTarget();
  }
  private resizeTarget(){
    const size=renderSize(this.width,this.height,this.quality);
    this.target.setSize(size.width,size.height);
    this.uniforms.uResolution.value.set(size.width,size.height);
  }
  update({deltaTime}:ThreeThemeUpdateInfo){
    if(!this.visible || this.disposed || (typeof document!=='undefined' && document.hidden))return;
    const dt=Math.max(0,Math.min(deltaTime,50))*.001*(this.reducedMotion ? .15 : 1);
    this.time+=dt;this.fly(dt);this.uniforms.uTime.value=this.time;
    this.frameAverage+=(Math.min(deltaTime,100)-this.frameAverage)*.025;
    this.sampleTime+=Math.max(0,Math.min(deltaTime,100));
    if(this.sampleTime>2500){
      const previous=this.quality;
      if(this.frameAverage>24)this.quality=Math.max(.4,this.quality-.1);
      else if(this.frameAverage<18)this.quality=Math.min(1,this.quality+.05);
      if(previous!==this.quality)this.resizeTarget();
      this.sampleTime=0;
    }
    const renderer=this.context.renderer;
    const target=renderer.getRenderTarget(),autoClear=renderer.autoClear;
    try{renderer.autoClear=true;renderer.setRenderTarget(this.target);renderer.render(this.world,this.camera);}
    finally{renderer.setRenderTarget(target);renderer.autoClear=autoClear;}
  }
  dispose(){
    if(this.disposed)return;this.disposed=true;
    this.context.scene.remove(this.display);
    this.volume.geometry.dispose();this.volume.material.dispose();
    this.display.geometry.dispose();this.display.material.dispose();
    this.target.dispose();this.world.clear();
  }
}
export const fractalWildsTheme:CustomThreeThemeDefinition={
  id:'fractal-wilds-test',label:'Fractal Wilds · Test (3D)',
  kind:'three',backgroundType:'custom',renderOrder:-93,
  createBackground:context=>new FractalWildsBackground(context),
};
