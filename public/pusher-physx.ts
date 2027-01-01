// Original adapter. Vendor provenance and redistribution notices: docs/physx-vendor-notices.md.
// @ts-ignore Browser serves the pinned installed ESM and adjacent WASM directly.
import PhysX from '/node_modules/physx-js-webidl/physx-js-webidl.mjs';

/** Shared collision/render dimensions. Hole centers are (orbit*cos(a),0,orbit*sin(a)), a=2π*k/holes. */
export const ROULETTE_GEOMETRY = Object.freeze({
  thickness:.10, holeSegments:16, sectorArcSegments:8, plateSlope:.20,
  rimSegments:48, rimWidth:.06, rimHeight:.40, rimSlope:.10
});

function rouletteValid(radius:number,holes:number,holeRadius:number,holeOrbit:number):boolean {
  return [radius,holes,holeRadius,holeOrbit].every(Number.isFinite) &&
    Number.isInteger(holes) && holes>=3 && holes<=12 && holeRadius>0 &&
    holeOrbit>holeRadius && holeOrbit+holeRadius<radius-ROULETTE_GEOMETRY.rimWidth-ROULETTE_GEOMETRY.rimSlope &&
    holeRadius<holeOrbit*Math.sin(Math.PI/holes);
}

// A prism is a flattened XYZ vertex list: first n bottom vertices in CCW XZ
// order, then the matching n top vertices. n = prism.length/6 (3 or 4).
// Render caps as fans and sides as indexed quads; cook the same vertices as a convex.
// For rendering: bottom cap [0,i,i+1], top cap [n,n+i+1,n+i];
// side quads [i,n+i,n+j] and [i,n+j,j], j=(i+1)%n. The cap planes
// can slope: use the supplied Y coordinates, not an assumed flat disk.

/** Convex prisms partition the plate; no collider or render face spans a hole. */
export function roulettePlateGeometry(radius:number,holes:number,holeRadius:number,holeOrbit:number):number[][] {
  if(!rouletteValid(radius,holes,holeRadius,holeOrbit))return [];
  const g=ROULETTE_GEOMETRY,result:number[][]=[],tau=2*Math.PI;
  for(let k=0;k<holes;k++){
    const a=k*tau/holes,cx=holeOrbit*Math.cos(a),cz=holeOrbit*Math.sin(a);
    const boundary:number[][]=[[0,0]];
    for(let j=0;j<=g.sectorArcSegments;j++){
      const b=a-Math.PI/holes+j*tau/holes/g.sectorArcSegments;
      boundary.push([radius*Math.cos(b),radius*Math.sin(b)]);
    }
    const angles:number[]=[];
    for(let j=0;j<g.holeSegments;j++)angles.push(j*tau/g.holeSegments);
    for(const [x,z] of boundary)angles.push((Math.atan2(z-cz,x-cx)+tau)%tau);
    angles.sort((x,y)=>x-y);
    const unique=angles.filter((v,i)=>!i || v-angles[i-1]>1e-8);
    const outer=(angle:number)=>{
      const dx=Math.cos(angle),dz=Math.sin(angle);let distance=Infinity;
      for(let i=0;i<boundary.length;i++){
        const [x,z]=boundary[i],[bx,bz]=boundary[(i+1)%boundary.length],ex=bx-x,ez=bz-z;
        const denominator=dx*ez-dz*ex;
        if(Math.abs(denominator)<1e-10)continue;
        const t=((x-cx)*ez-(z-cz)*ex)/denominator;
        const u=((x-cx)*dz-(z-cz)*dx)/denominator;
        if(t>0 && u>=-1e-8 && u<=1+1e-8)distance=Math.min(distance,t);
      }
      return [cx+distance*dx,cz+distance*dz];
    };
    for(let j=0;j<unique.length;j++){
      const u=unique[j],v=unique[(j+1)%unique.length];
      const poly=[[cx+holeRadius*Math.cos(u),cz+holeRadius*Math.sin(u)],outer(u),outer(v),
        [cx+holeRadius*Math.cos(v),cz+holeRadius*Math.sin(v)]];
      // Triangulate before lifting the surface: a warped quad's convex hull
      // would not match the renderer's diagonal. Each triangular prism has
      // exactly .10 vertical thickness and a gentle trough at the hole orbit.
      // This is passive gravity guidance, not a force, teleport or hidden disk.
      const triangles=[[poly[0],poly[1],poly[2]],[poly[0],poly[2],poly[3]]];
      for(const triangle of triangles){
        result.push([-.5,.5].flatMap(side=>triangle.flatMap(([x,z])=>
          [x,side*g.thickness+g.plateSlope*Math.abs(Math.hypot(x,z)-holeOrbit),z])));
      }
    }
  }
  return result;
}

/** Matching closed polygonal outer lip, bottom at plate midplane, top at rimHeight. */
export function rouletteRimGeometry(radius:number):number[][] {
  if(!Number.isFinite(radius) || radius<=ROULETTE_GEOMETRY.rimWidth)return [];
  const g=ROULETTE_GEOMETRY,result:number[][]=[];
  for(let i=0;i<g.rimSegments;i++){
    const a=i*2*Math.PI/g.rimSegments,b=(i+1)*2*Math.PI/g.rimSegments;
    // Beveled inside face returns balls toward the hole orbit physically.
    // The lower edge stays outside every hole; no ramp bridges an opening.
    const inner=radius-g.rimWidth,lower=inner-g.rimSlope;
    result.push([
      lower*Math.cos(a),0,lower*Math.sin(a), radius*Math.cos(a),0,radius*Math.sin(a),
      radius*Math.cos(b),0,radius*Math.sin(b), lower*Math.cos(b),0,lower*Math.sin(b),
      inner*Math.cos(a),g.rimHeight,inner*Math.sin(a), radius*Math.cos(a),g.rimHeight,radius*Math.sin(a),
      radius*Math.cos(b),g.rimHeight,radius*Math.sin(b), inner*Math.cos(b),g.rimHeight,inner*Math.sin(b)
    ]);
  }
  return result;
}

type Body = { actor: any; dynamic: boolean; kinematic: boolean; sleepingAtRead?: boolean };

/** One independent PhysX module/scene per cabinet; the caller owns fixed stepping. */
export class PhysXPusherWorld {
  readonly imports: Record<string, (...args: number[]) => any>;
  private memory?: WebAssembly.Memory;
  private poseView?: Float32Array;
  private poseBuffer?: ArrayBufferLike;
  private bodies = new Map<number, Body>();
  private nextBody = 1;
  private nextJoint = 1;
  private joints = new Map<number, {joint:any; head:number; prize:number}>();
  private scene: any;
  private physics: any;
  private foundation: any;
  private allocator: any;
  private errors: any;
  private dispatcher: any;
  private material: any;
  private disposed = false;
  private medalMaterial:any;
  private shelfMaterial:any;
  private towerMaterial:any;
  private dies = new Map<string,{mesh:any;geometry:any}>();
  private profile?: { facets:number; collisionFacets?:number; collisionBevel?:boolean; bevel:number; grip:number; slide:number; bed:number; iterations?:number; sleep?:number; tray?:number; traySlide?:number };

  // Opt in before scene creation. Native cabinets keep their original ABI and solver.
  useMedals(profile: NonNullable<PhysXPusherWorld['profile']>) {
    if(this.scene)throw Error('Medal profile must precede scene creation');
    this.profile=profile;
  }

  static async create(options: { dynamicCCD?: 'sweep' | 'speculative' } = {}): Promise<PhysXPusherWorld> {
    const p = await PhysX();
    return new PhysXPusherWorld(p, options.dynamicCCD ?? 'sweep');
  }

  private constructor(private readonly p: any, private readonly dynamicCCD: 'sweep' | 'speculative') {
    this.imports = {
      px_init: gravity => this.init(gravity),
      px_box: (x,y,z,hx,hy,hz,mass,kinematic,grip) => {
        const g = new p.PxBoxGeometry(hx,hy,hz);
        try { return this.body(g,x,y,z,mass,!!kinematic,undefined,grip?this.shelfMaterial:undefined); } finally { p.destroy(g); }
      },
      px_coin: (x,y,z,r,h,mass,kinematic) => this.coin(x,y,z,r,h,mass,!!kinematic),
      px_ring: (x,y,z,ringR,halfH,wallHalf,sides,mass) => this.ring(x,y,z,ringR,halfH,wallHalf,sides,mass),
      px_vel: (id,ptr) => this.vel(id,ptr),
      px_sphere: (x,y,z,r,mass) => {
        if(![x,y,z,r,mass].every(Number.isFinite) || r<=0 || mass<=0)return 0;
        const g=new p.PxSphereGeometry(r);
        try{return this.body(g,x,y,z,mass,false);}finally{p.destroy(g);}
      },
      px_pose: (id,ptr) => this.pose(id,ptr),
      px_target: (id,x,y,z,qx,qy,qz,qw) => {
        const b=this.bodies.get(id);if(!b?.kinematic)return;
        const t=this.transform(x,y,z,qx,qy,qz,qw);
        try{b.actor.setKinematicTarget(t);}finally{p.destroy(t);}
      },
      px_place: (id,x,y,z,qx,qy,qz,qw) => {
        const b=this.bodies.get(id);if(!b)return;
        b.sleepingAtRead=false;
        const t=this.transform(x,y,z,qx,qy,qz,qw);
        try{b.actor.setGlobalPose(t);}finally{p.destroy(t);}
      },
      px_config: (id,locks,linear,angular,gravity) => {
        const b=this.bodies.get(id);if(!b?.dynamic)return;
        const flags=new p.PxRigidDynamicLockFlags(locks & 63);
        b.actor.setRigidDynamicLockFlags(flags);p.destroy(flags);
        b.actor.setLinearDamping(Math.max(0,linear));b.actor.setAngularDamping(Math.max(0,angular));
        b.actor.setActorFlag(p.PxActorFlagEnum.eDISABLE_GRAVITY,!gravity);
      },
      px_velocity: (id,vx,vy,vz,ax,ay,az) => {
        const b=this.bodies.get(id);if(!b?.dynamic || b.kinematic)return;
        const v=new p.PxVec3(vx,vy,vz),a=new p.PxVec3(ax,ay,az);
        try{b.actor.setLinearVelocity(v);b.actor.setAngularVelocity(a);}finally{p.destroy(v);p.destroy(a);}
      },
      px_sleep: id => {
        const b=this.bodies.get(id);if(!b?.dynamic || b.kinematic)return;
        b.actor.putToSleep();
      },
      px_iter: (id,pos,vel) => {
        const b=this.bodies.get(id);if(!b?.dynamic || b.kinematic)return;
        b.actor.setSolverIterationCounts(Math.max(1,pos|0),Math.max(1,vel|0));
      },
      px_impulse: (id,x,y,z) => {
        const b=this.bodies.get(id);if(!b?.dynamic || b.kinematic)return;
        const v=new p.PxVec3(x,y,z);
        try{b.actor.addForce(v,p.PxForceModeEnum.eIMPULSE,true);}finally{p.destroy(v);}
      },
      px_roulette: (x,y,z,radius,holes,holeRadius,holeOrbit,mass) => this.roulette(x,y,z,radius,holes,holeRadius,holeOrbit,mass),
      px_angular_y: id => {const b=this.bodies.get(id);return b?.dynamic?b.actor.getAngularVelocity().y:0;},
      px_angular_z: id => {const b=this.bodies.get(id);return b?.dynamic?b.actor.getAngularVelocity().z:0;},
      px_angular_x: id => {const b=this.bodies.get(id);return b?.dynamic?b.actor.getAngularVelocity().x:0;},
      px_attach_box: (id,lx,ly,lz,hx,hy,hz) => this.attachBox(id,lx,ly,lz,hx,hy,hz),
      px_revolute: (anchor,moving,wx,wy,wz,ax,ay,az,lower,upper) =>
        this.revolute(anchor,moving,wx,wy,wz,ax,ay,az,lower,upper),
      px_fixed_joint: (head,prize) => this.fixedJoint(head,prize),
      px_remove_joint: id => this.removeJoint(id),
      px_remove: id => this.remove(id),
      px_step: seconds => {
        if (this.scene && !this.disposed && Number.isFinite(seconds) && seconds > 0) {
          this.scene.simulate(seconds); this.scene.fetchResults(true);
        }
      }
    };
  }

  setMemory(memory: WebAssembly.Memory): void { this.memory = memory; this.poseView = undefined; this.poseBuffer = undefined; }

  private init(gravity: number): number {
    if (this.disposed) return 0;
    this.clear();
    const p = this.p;
    this.allocator = new p.PxDefaultAllocator();
    this.errors = new p.PxDefaultErrorCallback();
    this.foundation = p.CreateFoundation(p.PHYSICS_VERSION,this.allocator,this.errors);
    const scale = new p.PxTolerancesScale();
    this.physics = p.CreatePhysics(p.PHYSICS_VERSION,this.foundation,scale);
    this.dispatcher = p.DefaultCpuDispatcherCreate(0);
    const desc = new p.PxSceneDesc(scale), v = new p.PxVec3(0,gravity,0);
    desc.gravity = v; desc.cpuDispatcher = this.dispatcher; desc.filterShader = p.DefaultFilterShader();
    desc.flags.raise(p.PxSceneFlagEnum.eENABLE_CCD);
    desc.flags.raise(p.PxSceneFlagEnum.eENABLE_STABILIZATION);
    if(this.profile)desc.solverType=p.PxSolverTypeEnum.eTGS;
    this.scene = this.physics.createScene(desc);
    const f=this.profile;
    this.material = this.physics.createMaterial(f?.bed??.08,f?.bed??.08,.02);
    if(f){
      this.medalMaterial=this.physics.createMaterial(f.grip,f.slide,.025);
      // High-grip slider tray (eMAX): a coin lying on the moving upper shelf rides with the plate
      // instead of slipping behind its stroke, like the belt of a real pusher shelf.
      this.shelfMaterial=this.physics.createMaterial(f.tray??.9,f.traySlide??.8,.012);
      this.shelfMaterial.setFrictionCombineMode(p.PxCombineModeEnum.eMAX);
      // Low sliding friction lets the weighted hollow tower glide forward when pushed by coins.
      this.towerMaterial=this.physics.createMaterial(.07,.045,.015);
    }
    p.destroy(v); p.destroy(desc); p.destroy(scale);
    return this.scene.ptr ? 1 : 0;
  }

  private transform(x:number,y:number,z:number,qx=0,qy=0,qz=0,qw=1): any {
    const p=this.p, v=new p.PxVec3(x,y,z), q=new p.PxQuat(qx,qy,qz,qw);
    const t=new p.PxTransform(v,q); p.destroy(v);p.destroy(q);return t;
  }

  private body(geometry:any,x:number,y:number,z:number,mass:number,kinematic:boolean,medal?:{r:number;h:number},mat?:any): number {
    if (!this.scene || this.disposed) return 0;
    const p=this.p, t=this.transform(x,y,z), dynamic=mass>0 || kinematic;
    const actor=dynamic?this.physics.createRigidDynamic(t):this.physics.createRigidStatic(t);
    p.destroy(t);
    const flags=new p.PxShapeFlags(p.PxShapeFlagEnum.eSIMULATION_SHAPE|p.PxShapeFlagEnum.eSCENE_QUERY_SHAPE);
    const shape=this.physics.createShape(geometry,mat??(medal?this.medalMaterial:this.material),true,flags);
    p.destroy(flags);
    // The vendor default shader ORs word2 into pair flags. Scene/body flags
    // alone do NOT enable sweep CCD contact detection.
    const filter=new p.PxFilterData(1,1,p.PxPairFlagEnum.eDETECT_CCD_CONTACT,0);
    shape.setSimulationFilterData(filter);p.destroy(filter);
    shape.setContactOffset(this.profile?.facets ? .008 : .002);shape.setRestOffset(0);
    actor.attachShape(shape);
    // attachShape takes a reference; release our creator reference, NOT destroy().
    shape.release();
    if(dynamic){
      p.PxRigidBodyExt.prototype.setMassAndUpdateInertia(actor,mass>0?mass:1);
      if(medal && !kinematic) {
        // The hull is faceted, but the mass distribution is a uniform disk.
        const axial=mass*medal.r**2/2, across=axial/2+mass*medal.h**2/12;
        const frame=this.transform(0,0,0), inertia=new p.PxVec3(across,axial,across);
        actor.setCMassLocalPose(frame);actor.setMassSpaceInertiaTensor(inertia);
        p.destroy(inertia);p.destroy(frame);
        actor.setRigidBodyFlag(p.PxRigidBodyFlagEnum.eENABLE_GYROSCOPIC_FORCES,true);
        actor.setMaxAngularVelocity(60);
        actor.setMaxDepenetrationVelocity(2);
      }
      actor.setSolverIterationCounts(medal?(this.profile?.iterations??20):8,2);
      actor.setSleepThreshold(this.profile?.sleep??.00005);
      actor.setLinearDamping(.02);actor.setAngularDamping(.05);
      actor.setRigidBodyFlag(p.PxRigidBodyFlagEnum.eKINEMATIC,kinematic);
      actor.setRigidBodyFlag(kinematic||this.dynamicCCD==='speculative'?p.PxRigidBodyFlagEnum.eENABLE_SPECULATIVE_CCD:p.PxRigidBodyFlagEnum.eENABLE_CCD,true);
    }
    this.scene.addActor(actor);
    const id=this.nextBody++;this.bodies.set(id,{actor,dynamic,kinematic});return id;
  }

  private coin(x:number,y:number,z:number,r:number,h:number,mass:number,kinematic=false):number {
    if(!this.scene || this.disposed)return 0;
    const key=`${r}:${h}`;
    const cached=this.dies.get(key);
    if(cached)return this.body(cached.geometry,x,y,z,mass,kinematic,{r,h});
    const p=this.p, points=new p.PxArray_PxVec3(), v=new p.PxVec3(0,0,0);
    const facets=this.profile?.collisionFacets??this.profile?.facets??20, b=(this.profile?.collisionBevel===false)?0:(this.profile?.bevel??0);
    const rings=b ? [[r-b,-h/2],[r,b-h/2],[r,h/2-b],[r-b,h/2]] : [[r,-h/2],[r,h/2]];
    for(const [radius,y] of rings)for(let i=0;i<facets;i++){
      const a=i*Math.PI/(facets/2);v.x=radius*Math.cos(a);v.y=y;v.z=radius*Math.sin(a);points.pushBack(v);
    }
    const desc=new p.PxConvexMeshDesc(), params=new p.PxCookingParams(this.physics.getTolerancesScale());
    desc.points.count=rings.length*facets;desc.points.stride=12;desc.points.data=points.begin().ptr;
    const flags=new p.PxConvexFlags(p.PxConvexFlagEnum.eCOMPUTE_CONVEX);desc.flags=flags;
    const mesh=p.CreateConvexMesh(params,desc);
    p.destroy(flags);p.destroy(params);p.destroy(desc);p.destroy(v);p.destroy(points);
    if(!mesh.ptr)return 0;
    const geometry=new p.PxConvexMeshGeometry(mesh);
    // Cache each coin die size until clear() (fast instant spawn for normal & giant boss coins!).
    if(this.profile && this.dies.size<4){
      this.dies.set(key,{mesh,geometry});
      return this.body(geometry,x,y,z,mass,kinematic,{r,h});
    }
    try{return this.body(geometry,x,y,z,mass,kinematic,this.profile?{r,h}:undefined);}finally{p.destroy(geometry);mesh.release();}
  }

  private roulette(x:number,y:number,z:number,radius:number,holes:number,holeRadius:number,holeOrbit:number,mass:number):number {
    if(!this.scene || this.disposed || ![x,y,z,mass].every(Number.isFinite) || mass<=0)return 0;
    const pieces=roulettePlateGeometry(radius,holes,holeRadius,holeOrbit);
    if(!pieces.length)return 0;
    pieces.push(...rouletteRimGeometry(radius));
    const p=this.p,t=this.transform(x,y,z),actor=this.physics.createRigidDynamic(t);
    p.destroy(t);
    if(!actor?.ptr)return 0;
    let success=false;
    try{
      for(const vertices of pieces){
        const points=new p.PxArray_PxVec3(),v=new p.PxVec3(0,0,0);
        const desc=new p.PxConvexMeshDesc(),params=new p.PxCookingParams(this.physics.getTolerancesScale());
        const convexFlags=new p.PxConvexFlags(p.PxConvexFlagEnum.eCOMPUTE_CONVEX);
        let mesh:any;
        try{
          for(let i=0;i<vertices.length;i+=3){v.x=vertices[i];v.y=vertices[i+1];v.z=vertices[i+2];points.pushBack(v);}
          desc.points.count=vertices.length/3;desc.points.stride=12;desc.points.data=points.begin().ptr;desc.flags=convexFlags;
          mesh=p.CreateConvexMesh(params,desc);
        }finally{p.destroy(convexFlags);p.destroy(params);p.destroy(desc);p.destroy(v);p.destroy(points);}
        if(!mesh?.ptr)return 0;
        let geometry:any,flags:any,shape:any;
        try{
          geometry=new p.PxConvexMeshGeometry(mesh);
          flags=new p.PxShapeFlags(p.PxShapeFlagEnum.eSIMULATION_SHAPE|p.PxShapeFlagEnum.eSCENE_QUERY_SHAPE);
          shape=this.physics.createShape(geometry,this.material,true,flags);
          if(!shape?.ptr)return 0;
          const filter=new p.PxFilterData(1,1,p.PxPairFlagEnum.eDETECT_CCD_CONTACT,0);
          try{shape.setSimulationFilterData(filter);}finally{p.destroy(filter);}
          shape.setContactOffset(.002);shape.setRestOffset(0);
          if(!actor.attachShape(shape))return 0;
        }finally{
          if(shape?.ptr)shape.release();if(flags)p.destroy(flags);if(geometry)p.destroy(geometry);mesh.release();
        }
      }
      if(!p.PxRigidBodyExt.prototype.setMassAndUpdateInertia(actor,mass))return 0;
      actor.setSolverIterationCounts(8,2);actor.setSleepThreshold(.00005);
      actor.setLinearDamping(.02);actor.setAngularDamping(.05);
      actor.setRigidBodyFlag(p.PxRigidBodyFlagEnum.eENABLE_CCD,true);
      this.scene.addActor(actor);
      const id=this.nextBody++;this.bodies.set(id,{actor,dynamic:true,kinematic:false});success=true;return id;
    }finally{if(!success)actor.release();}
  }

  private ring(x:number,y:number,z:number,ringR:number,halfH:number,wallHalf:number,sides:number,mass:number):number {
    if(!this.scene || this.disposed || ![x,y,z,ringR,halfH,wallHalf,mass].every(Number.isFinite) ||
      !Number.isInteger(sides) || sides<3 || sides>16 || ringR<=wallHalf || halfH<=0 || wallHalf<=0 || mass<=0)return 0;
    const p=this.p,t=this.transform(x,y,z),actor=this.physics.createRigidDynamic(t);
    p.destroy(t);
    if(!actor?.ptr)return 0;
    const mat=this.towerMaterial??this.medalMaterial??this.material;
    const hx=ringR*Math.sin(Math.PI/sides);
    let ok=false;
    try{
      for(let i=0;i<sides;i++){
        const a=(i*2*Math.PI)/sides;
        const g=new p.PxBoxGeometry(hx,halfH,wallHalf);
        const flags=new p.PxShapeFlags(p.PxShapeFlagEnum.eSIMULATION_SHAPE|p.PxShapeFlagEnum.eSCENE_QUERY_SHAPE);
        const local=this.transform(Math.sin(a)*ringR,0,Math.cos(a)*ringR,0,Math.sin(a*0.5),0,Math.cos(a*0.5));
        let shape:any;
        try{
          shape=this.physics.createShape(g,mat,true,flags);
          if(!shape?.ptr)return 0;
          shape.setLocalPose(local);
          const filter=new p.PxFilterData(1,1,p.PxPairFlagEnum.eDETECT_CCD_CONTACT,0);
          try{shape.setSimulationFilterData(filter);}finally{p.destroy(filter);}
          shape.setContactOffset(this.profile?.facets?.008:.002);shape.setRestOffset(0);
          if(!actor.attachShape(shape))return 0;
        }finally{
          if(shape?.ptr)shape.release();
          p.destroy(local);p.destroy(flags);p.destroy(g);
        }
      }
      if(!p.PxRigidBodyExt.prototype.setMassAndUpdateInertia(actor,mass))return 0;
      // Weighted arcade base: lower center of mass so coin pushes slide the tower before tipping at the lip.
      const cm=this.transform(0,-halfH*0.72,0);
      try{actor.setCMassLocalPose(cm);}finally{p.destroy(cm);}
      actor.setSolverIterationCounts(12,4);
      actor.setSleepThreshold(.002);
      actor.setLinearDamping(.12);actor.setAngularDamping(.35);
      actor.setMaxDepenetrationVelocity(2.5);
      actor.setRigidBodyFlag(this.dynamicCCD==='speculative'?p.PxRigidBodyFlagEnum.eENABLE_SPECULATIVE_CCD:p.PxRigidBodyFlagEnum.eENABLE_CCD,true);
      this.scene.addActor(actor);
      const id=this.nextBody++;this.bodies.set(id,{actor,dynamic:true,kinematic:false});ok=true;return id;
    }finally{if(!ok)actor.release();}
  }

  private vel(id:number,ptr:number):void {
    const b=this.bodies.get(id);if(!b?.dynamic || !this.memory)return;
    if(ptr<0 || ptr%4 || ptr+24>this.memory.buffer.byteLength)throw new RangeError('px_vel needs six aligned floats');
    if(!this.poseView || this.poseBuffer!==this.memory.buffer){
      this.poseBuffer=this.memory.buffer;
      this.poseView=new Float32Array(this.memory.buffer);
    }
    const base=ptr>>2,out=this.poseView;
    const lv=b.actor.getLinearVelocity(),lx=lv.x,ly=lv.y,lz=lv.z;
    const av=b.actor.getAngularVelocity();
    out[base]=lx;out[base+1]=ly;out[base+2]=lz;
    out[base+3]=av.x;out[base+4]=av.y;out[base+5]=av.z;
  }

  wakeDynamic(id: number): void {
    const b = this.bodies.get(id);
    if (b?.dynamic && !b.kinematic && b.actor.isSleeping()) b.actor.wakeUp();
  }

  // An actor's first sleeping sample still contains its final solver pose. Only skip subsequent
  // sleeping reads; this avoids the seven WebIDL component reads for stationary stock.
  readMovingPose(id: number, ptr: number): boolean {
    const b = this.bodies.get(id);
    if (!b) return false;
    const sleeping = b.dynamic && !b.kinematic && b.actor.isSleeping();
    const unchanged = sleeping && b.sleepingAtRead;
    b.sleepingAtRead = sleeping;
    if (unchanged) return false;
    this.pose(id, ptr);
    return true;
  }

  private pose(id:number,ptr:number):void {
    const b=this.bodies.get(id);if(!b || !this.memory)return;
    if(ptr<0 || ptr%4 || ptr+28>this.memory.buffer.byteLength)throw new RangeError('px_pose needs seven aligned floats');
    if(!this.poseView || this.poseBuffer!==this.memory.buffer){
      this.poseBuffer=this.memory.buffer;
      this.poseView=new Float32Array(this.memory.buffer);
    }
    const base=ptr>>2, t=b.actor.getGlobalPose(), v=t.p, q=t.q;
    const out=this.poseView;
    out[base]=v.x; out[base+1]=v.y; out[base+2]=v.z;
    out[base+3]=q.x; out[base+4]=q.y; out[base+5]=q.z; out[base+6]=q.w;
  }

  private attachBox(id:number,lx:number,ly:number,lz:number,hx:number,hy:number,hz:number):number {
    const b=this.bodies.get(id);
    if(!b || this.disposed || ![lx,ly,lz,hx,hy,hz].every(Number.isFinite) || Math.min(hx,hy,hz)<=0)return 0;
    const p=this.p, mass=b.dynamic?b.actor.getMass():0;
    const geometry=new p.PxBoxGeometry(hx,hy,hz);
    const flags=new p.PxShapeFlags(p.PxShapeFlagEnum.eSIMULATION_SHAPE|p.PxShapeFlagEnum.eSCENE_QUERY_SHAPE);
    const local=this.transform(lx,ly,lz);
    let shape:any;
    try{
      shape=this.physics.createShape(geometry,this.material,true,flags);
      if(!shape.ptr)return 0;
      shape.setLocalPose(local);
      const filter=new p.PxFilterData(1,1,p.PxPairFlagEnum.eDETECT_CCD_CONTACT,0);
      try{shape.setSimulationFilterData(filter);}finally{p.destroy(filter);}
      shape.setContactOffset(.002);shape.setRestOffset(0);
      if(!b.actor.attachShape(shape))return 0;
      // Redistribute the SAME total mass over all attached shapes. The SDK
      // recomputes center of mass and principal inertia, not just scalar mass.
      if(b.dynamic && !p.PxRigidBodyExt.prototype.setMassAndUpdateInertia(b.actor,mass)){
        b.actor.detachShape(shape);return 0;
      }
      return 1;
    }finally{
      if(shape?.ptr)shape.release();
      p.destroy(local);p.destroy(flags);p.destroy(geometry);
    }
  }

  private revolute(anchor:number,moving:number,wx:number,wy:number,wz:number,
    ax:number,ay:number,az:number,lower:number,upper:number):number {
    const a=this.bodies.get(anchor),b=this.bodies.get(moving);
    if(!a || !b?.dynamic || b.kinematic || anchor===moving ||
      ![wx,wy,wz,ax,ay,az,lower,upper].every(Number.isFinite))return 0;
    const length=Math.hypot(ax,ay,az);if(length<1e-10)return 0;
    ax/=length;ay/=length;az/=length;
    // Shortest-arc quaternion from the SDK joint's +X to the world axis.
    // -X needs an explicit 180-degree rotation (the cross product is zero).
    let jx=0,jy:number,jz:number,jw:number;
    if(ax < -1+1e-10){jy=1;jz=0;jw=0;}
    else{const s=Math.sqrt(2*(1+ax));jy=-az/s;jz=ay/s;jw=s/2;}
    const localFrame=(actor:any)=>{
      // Snapshot each borrowed component before any later value-return call.
      const t=actor.getGlobalPose(),v=t.p,q=t.q;
      const dx=wx-v.x,dy=wy-v.y,dz=wz-v.z;
      const qx=-q.x,qy=-q.y,qz=-q.z,qw=q.w;
      const tx=2*(qy*dz-qz*dy),ty=2*(qz*dx-qx*dz),tz=2*(qx*dy-qy*dx);
      return this.transform(
        dx+qw*tx+qy*tz-qz*ty,dy+qw*ty+qz*tx-qx*tz,dz+qw*tz+qx*ty-qy*tx,
        qw*jx+qx*jw+qy*jz-qz*jy,
        qw*jy-qx*jz+qy*jw+qz*jx,
        qw*jz+qx*jy-qy*jx+qz*jw,
        qw*jw-qx*jx-qy*jy-qz*jz);
    };
    const frame0=localFrame(a.actor),frame1=localFrame(b.actor),p=this.p;
    let joint:any;
    try{joint=p.RevoluteJointCreate(this.physics,a.actor,frame0,b.actor,frame1);}
    finally{p.destroy(frame0);p.destroy(frame1);}
    if(!joint.ptr)return 0;
    joint.setConstraintFlag(p.PxConstraintFlagEnum.eCOLLISION_ENABLED,false);
    if(lower<upper){
      const limit=new p.PxJointAngularLimitPair(lower,upper);
      try{joint.setLimit(limit);}finally{p.destroy(limit);}
      joint.setRevoluteJointFlag(p.PxRevoluteJointFlagEnum.eLIMIT_ENABLED,true);
    }
    const id=this.nextJoint++;this.joints.set(id,{joint,head:anchor,prize:moving});return id;
  }

  private fixedJoint(head:number,prize:number):number {
    const a=this.bodies.get(head),b=this.bodies.get(prize);
    if(!a?.kinematic || !b?.dynamic || b.kinematic || head===prize)return 0;
    // Use the current prize pose as the shared world joint frame. Copy values
    // immediately: WebIDL value-return helpers may reuse native static storage.
    const at=a.actor.getGlobalPose(), ap=at.p, aq=at.q;
    const ax=ap.x,ay=ap.y,az=ap.z,qx=-aq.x,qy=-aq.y,qz=-aq.z,qw=aq.w;
    const bt=b.actor.getGlobalPose(), bp=bt.p,bq=bt.q;
    const dx=bp.x-ax,dy=bp.y-ay,dz=bp.z-az;
    const tx=2*(qy*dz-qz*dy),ty=2*(qz*dx-qx*dz),tz=2*(qx*dy-qy*dx);
    const frame0=this.transform(
      dx+qw*tx+qy*tz-qz*ty,dy+qw*ty+qz*tx-qx*tz,dz+qw*tz+qx*ty-qy*tx,
      qw*bq.x+qx*bq.w+qy*bq.z-qz*bq.y,
      qw*bq.y-qx*bq.z+qy*bq.w+qz*bq.x,
      qw*bq.z+qx*bq.y-qy*bq.x+qz*bq.w,
      qw*bq.w-qx*bq.x-qy*bq.y-qz*bq.z);
    const frame1=this.transform(0,0,0);
    let joint:any;
    try{joint=this.p.FixedJointCreate(this.physics,a.actor,frame0,b.actor,frame1);}
    finally{this.p.destroy(frame0);this.p.destroy(frame1);}
    if(!joint.ptr)return 0;
    const id=this.nextJoint++;this.joints.set(id,{joint,head,prize});return id;
  }

  private removeJoint(id:number):void {
    const entry=this.joints.get(id);if(!entry)return;
    entry.joint.release();this.joints.delete(id);
  }

  private remove(id:number):void {
    const b=this.bodies.get(id);if(!b)return;
    for(const [jid,j] of this.joints)if(j.head===id || j.prize===id)this.removeJoint(jid);
    b.actor.release();this.bodies.delete(id);
  }

  private clear():void {
    for(const id of this.bodies.keys())this.remove(id);
    this.scene?.release();this.scene=undefined;
    for(const d of this.dies.values()){this.p.destroy(d.geometry);d.mesh.release();}
    this.dies.clear();
    this.towerMaterial?.release();this.towerMaterial=undefined;
    this.shelfMaterial?.release();this.shelfMaterial=undefined;
    this.medalMaterial?.release();this.medalMaterial=undefined;
    this.material?.release();this.material=undefined;
    if(this.dispatcher)this.p.destroy(this.dispatcher);this.dispatcher=undefined;
    this.physics?.release();this.physics=undefined;
    this.foundation?.release();this.foundation=undefined;
    if(this.errors)this.p.destroy(this.errors);this.errors=undefined;
    if(this.allocator)this.p.destroy(this.allocator);this.allocator=undefined;
  }
  dispose():void {if(this.disposed)return;this.clear();this.memory=undefined;this.disposed=true;}
}
