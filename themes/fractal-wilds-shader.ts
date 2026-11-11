// True volumetric fractal, using the same Kleinian folds as FractalWorlds.
// A single fullscreen raymarch replaces the rejected low-poly landscape.
export const FRACTAL_WILDS_FRAGMENT = `
precision highp float;
varying vec2 vUv;
uniform vec2 uResolution;
uniform vec3 uCamera;
uniform vec3 uForward;
uniform float uTime;
uniform float uSeed;

vec4 kleinianDE(vec3 p) {
  p = (mod(p + 50.0, 100.0) - 50.0) / 10.0;
  float scale = 1.0;
  vec3 orbitTrap = vec3(1000.0);
  for (int i = 0; i < 8; i++) {
    p = clamp(p, -vec3(1.0,1.0,1.3), vec3(1.0,1.0,1.3)) * 2.0 - p;
    float r2 = dot(p,p);
    float k = max(2.0 / max(r2,0.0001),0.025);
    p *= k; scale *= k;
    if(i < 6) orbitTrap = min(orbitTrap,abs(p));
  }
  float r = length(p.xy);
  float d = abs(max(r-4.0,-r*p.z/4.0)/max(abs(scale),0.001)*10.0);
  return vec4(d,orbitTrap);
}
// Avoid orbit-trap bookkeeping during marching, shadows and normals.
vec2 flightCenter(float z) {
  return vec2(6.*sin(z*.019)+3.*sin(z*.043),4.*cos(z*.025)+2.*sin(z*.057));
}
float distanceField(vec3 p) {
  vec3 worldP=p;
  p = (mod(p + 50.0, 100.0) - 50.0) / 10.0;
  float scale = 1.0;
  for (int i = 0; i < 8; i++) {
    p = clamp(p, -vec3(1.0,1.0,1.3), vec3(1.0,1.0,1.3))*2.0-p;
    float k = max(2.0/max(dot(p,p),0.0001),0.025);
    p *= k; scale *= k;
  }
  float r = length(p.xy);
  float raw=abs(max(r-4.0,-r*p.z/4.0)/max(abs(scale),0.001)*10.0);
  float passage=1.8-length(worldP.xy-flightCenter(worldP.z));
  return max(raw,passage)/1.2;
}
vec3 normalAt(vec3 p, float e) {
  vec2 k=vec2(1.,-1.);
  return normalize(k.xyy*distanceField(p+k.xyy*e)+k.yyx*distanceField(p+k.yyx*e)
    +k.yxy*distanceField(p+k.yxy*e)+k.xxx*distanceField(p+k.xxx*e));
}
float shadowAt(vec3 p,vec3 light) {
  float shade=1.,t=.025;
  for(int i=0;i<12;i++) {
    float d=distanceField(p+light*t);
    shade=min(shade,8.*d/t);
    t+=clamp(d,.025,.7);
    if(t>5. || shade<.08) break;
  }
  return clamp(shade,.08,1.);
}
vec3 palette(float t,float phase) {
  // Saturated spectral bands on adjacent folds, not one global tint.
  vec3 a=.5+.5*cos(6.28318*(vec3(.0,.33,.67)+t*.78+phase));
  return .018+pow(a,vec3(1.7))*.98;
}
vec3 atmosphere(vec3 rd) {
  vec3 horizon=mix(vec3(.08,.045,.18),palette(rd.y*.3,uCamera.z*.003)*.22,.45);
  vec3 zenith=vec3(.012,.018,.065);
  vec3 sky=mix(horizon,zenith,smoothstep(-.25,.85,rd.y));
  float sun=pow(max(dot(rd,normalize(vec3(-.5,.7,-.4))),0.),24.);
  return sky+sun*vec3(.65,.43,.22);
}
void main(){
  vec2 uv=vUv*2.-1.; uv.x*=uResolution.x/max(1.,uResolution.y);
  vec3 forward=normalize(uForward);
  vec3 right=normalize(cross(forward,vec3(0.,1.,0.)));
  vec3 up=cross(right,forward);
  vec3 rd=normalize(forward+.80*(uv.x*right+uv.y*up));
  float travel=.008;
  bool hit=false;
  // Pixel-footprint epsilon preserves fine nearby folds while avoiding
  // wasting iterations on details smaller than a pixel in the distance.
  for(int i=0;i<112;i++) {
    float d=distanceField(uCamera+rd*travel);
    float epsilon=max(.00065,travel*.00032);
    if(d<epsilon){hit=true;break;}
    travel+=max(d*.85,epsilon*.45);
    if(travel>120.)break;
  }
  vec3 color=atmosphere(rd);
  if(hit && travel<120.) {
    vec3 p=uCamera+rd*travel;
    vec4 de=kleinianDE(p);
    vec3 n=normalAt(p,max(.0009,travel*.00025));
    vec3 light=normalize(vec3(-.5,.7,-.4));
    float shadow=shadowAt(p+n*.006,light);
    float ao=1.;
    for(int i=1;i<=3;i++) {
      float r=float(i)*.075;
      ao-=(r-distanceField(p+n*r))*.9;
    }
    ao=clamp(ao,.18,1.);
    float phase=uCamera.z*.004+uSeed*.0001+uTime*.008;
    float orbit=log(1.+de.y*2.+de.z*3.+de.w*2.5)+p.y*.045+p.z*.018;
    float veins=.5+.5*sin(orbit*19.+sin(orbit*7.));
    vec3 base=palette(orbit+veins*.2,phase);
    // Material detail is orbit-dependent, not placed polygonal ornaments.
    base=mix(base,palette(orbit+.45,phase),pow(veins,12.)*.4);
    float diffuse=max(dot(n,light),0.);
    float hemi=.5+.5*n.y;
    color=base*(vec3(.12,.18,.23)*ao+vec3(1.,.96,.92)*diffuse*shadow*1.65+hemi*.17);
    vec3 halfVector=normalize(light-rd);
    float spec=pow(max(dot(n,halfVector),0.),36.);
    float fresnel=pow(1.-max(dot(n,-rd),0.),3.);
    color+=vec3(.65,.85,.82)*spec*shadow*.38;
    color+=base*fresnel*ao*.15;
    // Fine luminous seams illuminate cavities without flattening the volume.
    color+=palette(orbit+.28,phase)*pow(veins,16.)*.2;
    float fog=1.-exp(-travel*.005);
    color=mix(color,atmosphere(rd),fog);
  }
  color*=1.25;
  color=color/(1.+color);
  float edge=smoothstep(.3,1.45,length((vUv-.5)*2.));
  color*=1.-edge*.18;
  gl_FragColor=vec4(color,1.);
}
`;
