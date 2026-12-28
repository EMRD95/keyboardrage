import * as THREE from 'three';
import type { Pen } from './koi-art.js';

// Physical panels in an orthographic scene. A change to a counter never
// regenerates the backdrop, and moving the blade only changes its transform.
export class Panel {
  private canvas=document.createElement('canvas');
  private texture=new THREE.CanvasTexture(this.canvas);
  private material=new THREE.MeshBasicMaterial({map:this.texture,depthTest:false,depthWrite:false,transparent:true});
  private mesh=new THREE.Mesh(new THREE.PlaneGeometry(),this.material);
  constructor(parent:THREE.Group,order:number,name='') {
    this.mesh.name=name;
    this.texture.colorSpace=THREE.SRGBColorSpace;
    this.texture.generateMipmaps=false;this.texture.minFilter=THREE.LinearFilter;
    this.mesh.renderOrder=order;parent.add(this.mesh);
  }
  draw(w:number,h:number,res:number,paint:(c:Pen,w:number,h:number)=>void) {
    const width=Math.ceil(w*res), height=Math.ceil(h*res);
    if(this.canvas.width!==width || this.canvas.height!==height) {
      this.texture.dispose();
      this.canvas.width=width; this.canvas.height=height;
    }
    const c=this.canvas.getContext('2d')!;
    c.setTransform(width/w,0,0,height/h,0,0);c.clearRect(0,0,w,h);
    c.save();paint(c,w,h);c.restore();this.texture.needsUpdate=true;
  }
  place(x:number,y:number,w:number,h:number,angle=0) {
    this.mesh.rotation.z=-angle;
    this.mesh.visible=w>.1 && h>.1;
    this.mesh.position.set(x,-y,0);this.mesh.scale.set(w,h,1);
  }
  dispose(){this.texture.dispose();this.material.dispose();this.mesh.geometry.dispose();}
}

