import * as THREE from 'three';
import type { ShaderUniformValue, ThreeThemeDefinition } from './types.js';

function createFractalWorldsUniforms(): Record<string, ShaderUniformValue> {
  const loader = new THREE.TextureLoader();
  const texOpts = {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true
  };

  const albedo = loader.load('/textures/lavaAqua.png', undefined, undefined,
    (err) => console.error('FractalWorlds: lavaAqua load error', err));
  Object.assign(albedo, texOpts);

  const specular = loader.load('/textures/specular01.jpg', undefined, undefined,
    (err) => console.error('FractalWorlds: specular load error', err));
  Object.assign(specular, texOpts);

  const blueNoise = loader.load('/textures/bluenoise.png', undefined, undefined,
    (err) => console.error('FractalWorlds: blueNoise load error', err));
  blueNoise.wrapS = blueNoise.wrapT = THREE.RepeatWrapping;
  blueNoise.magFilter = THREE.NearestFilter;
  blueNoise.minFilter = THREE.NearestFilter;
  blueNoise.generateMipmaps = false;

  const lofiLut = loader.load('/textures/lofiLut.png', undefined, undefined,
    (err) => console.error('FractalWorlds: lofiLut load error', err));
  lofiLut.wrapS = lofiLut.wrapT = THREE.ClampToEdgeWrapping;
  lofiLut.magFilter = THREE.LinearFilter;
  lofiLut.minFilter = THREE.LinearFilter;
  lofiLut.generateMipmaps = false;
  lofiLut.flipY = false;

  return {
    uAlbedo: { value: albedo },
    uSpecular: { value: specular },
    uBlueNoise: { value: blueNoise },
    uLofiLut: { value: lofiLut }
  };
}

export const fractalWorldsTheme: ThreeThemeDefinition = {
  id: 'fractal-worlds',
  label: 'FractalWorlds (3D)',
  kind: 'three',
  renderOrder: -93,
  opacity: 0.95,
  fragmentShader: `
  precision highp float;

  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec3 uAccentA;
  uniform vec3 uAccentB;
  uniform float uOpacity;
  uniform sampler2D uAlbedo;
  uniform sampler2D uSpecular;
  uniform sampler2D uBlueNoise;
  uniform sampler2D uLofiLut;

  // ── Aestrethra Kleinian SDF ──
  // EXACT formula from fractalworlds.io deminified source (webcrack):
  //   k = max(2/r², wBias)  — NOT 2/r² + wBias!
  //   input position /= scale(10) before iteration, DE *= scale(10) after
  //   distance = abs(max(len2d-4, -len2d*z/4) / abs(scale) * overallScale)
  //   orbitTrap = vec4(abs(p.xyz), r²) — captured during first 6 iterations
  //   repetition = mod(p+50, 100)-50 — tiles every 100 units
  // Returns: vec4(distance, orbitTrap.xyz) — no struct, WebGL 1.0 safe
  vec4 aestrethraDE(vec3 p, vec3 rot, float wBias) {
    p = mod(p + 50.0, 100.0) - 50.0;
    p /= 10.0; // CRITICAL: scale division — fold bounds become [-10,10] in world space
    float scale = 1.0;
    vec4 orbitTrap = vec4(1e3);
    for (int i = 0; i < 8; i++) {
      p = clamp(p, -rot, rot) * 2.0 - p;
      float r2 = dot(p, p);
      float k = max(2.0 / max(r2, 0.0001), wBias);
      p *= k;
      scale *= k;
      if (i < 6) orbitTrap = min(orbitTrap, vec4(abs(p), r2));
    }
    float len2d = length(p.xy);
    // EXACT DE: abs(max(len2d-4, -len2d*z/4) / abs(scale) * overallScale)
    float d = abs(max(len2d - 4.0, -len2d * p.z / 4.0) / max(abs(scale), 0.001) * 10.0);
    return vec4(d, orbitTrap.xyz);
  }

  // ── Fast DE: skips orbit trap computation ──
  // Used for raymarching, normals, shadows, AO — saves 6 min() calls per step.
  // Full aestrethraDE() with orbit traps is only called once at the hit point.
  float sdFast(vec3 p, vec3 rot, float wBias) {
    p = mod(p + 50.0, 100.0) - 50.0;
    p /= 10.0; // CRITICAL: scale division matches reference
    float scale = 1.0;
    for (int i = 0; i < 8; i++) {
      p = clamp(p, -rot, rot) * 2.0 - p;
      float r2 = dot(p, p);
      float k = max(2.0 / max(r2, 0.0001), wBias);
      p *= k;
      scale *= k;
    }
    float len2d = length(p.xy);
    return abs(max(len2d - 4.0, -len2d * p.z / 4.0) / max(abs(scale), 0.001) * 10.0);
  }

  vec3 calcNormal(vec3 p, vec3 rot, float wBias) {
    float e = 0.005;
    vec2 k = vec2(1.0, -1.0);
    return normalize(
      k.xyy * sdFast(p + k.xyy * e, rot, wBias) +
      k.yyx * sdFast(p + k.yyx * e, rot, wBias) +
      k.yxy * sdFast(p + k.yxy * e, rot, wBias) +
      k.xxx * sdFast(p + k.xxx * e, rot, wBias)
    );
  }

  // ── Soft shadow (IQ-style, 24 iterations for Aestrethra) ──
  // From deminified Zs function: shadowIterations=24 for Aestrethra
  float softShadow(vec3 ro, vec3 rd, float mint, float maxt, float k, vec3 rot, float wBias) {
    float res = 1.0;
    float t = mint;
    for (int i = 0; i < 24; i++) {
      float h = sdFast(ro + rd * t, rot, wBias);
      if (h < 0.0001) return 0.0;
      res = min(res, k * h / t);
      t += clamp(h, 0.01, 0.2);
      if (t > maxt) break;
    }
    return clamp(res, 0.0, 1.0);
  }

  // ── Ambient occlusion (from deminified Qs function) ──
  // Multi-step hemisphere sampling with exponential falloff
  float calcAO(vec3 p, vec3 n, vec3 rot, float wBias) {
    float occ = 0.0;
    float weight = 1.0;
    for (int i = 0; i < 5; i++) {
      float u = 0.01 + 0.11 * pow(float(i), 4.0);
      float d = sdFast(p + n * u, rot, wBias);
      occ += (u - d) * weight;
      weight *= 0.95;
      if (occ > 0.35) break;
    }
    return clamp(1.0 - 3.0 * occ, 0.0, 1.0);
  }

  float hash(vec3 seed) {
    return fract(sin(dot(seed, vec3(12.3456, 78.9012, 34.5678))) * 34567.89012) * 0.1;
  }

  // ── LUT color grading: 256×16 horizontal strip (16³ cube) ──
  // Each blue slice is 16×16 pixels, 16 slices tiled horizontally
  vec3 applyLUT(sampler2D lut, vec3 color, float intensity) {
    vec3 c = clamp(color, 0.0, 1.0);
    float blueSlice = c.b * 15.0;
    float slice0 = floor(blueSlice);
    float slice1 = min(slice0 + 1.0, 15.0);
    float f = fract(blueSlice);
    // UV for slice 0: tile offset + cell center
    vec2 uv0 = vec2((slice0 * 16.0 + c.r * 15.0 + 0.5) / 256.0, (c.g * 15.0 + 0.5) / 16.0);
    // UV for slice 1
    vec2 uv1 = vec2((slice1 * 16.0 + c.r * 15.0 + 0.5) / 256.0, (c.g * 15.0 + 0.5) / 16.0);
    vec3 lut0 = texture2D(lut, uv0).rgb;
    vec3 lut1 = texture2D(lut, uv1).rgb;
    vec3 lutColor = mix(lut0, lut1, f);
    return mix(color, lutColor, intensity);
  }

  // ── Procedural cloudySky environment map ──
  // fractalworlds uses environmentMap: "cloudySky", environmentIntensity: 0.05
  // with useEnvironmentColor: true — reflected env color tints the surface
  vec3 cloudySkyEnv(vec3 dir, vec3 sunDir) {
    float t = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
    // Base sky gradient: warm horizon → cool zenith
    vec3 skyLow = vec3(0.85, 0.82, 0.75);
    vec3 skyHigh = vec3(0.55, 0.65, 0.85);
    vec3 sky = mix(skyLow, skyHigh, pow(t, 0.8));
    // Soft cloud banding via layered sine waves
    float clouds = sin(dir.x * 3.0 + dir.z * 2.0) * 0.3
                 + sin(dir.x * 7.0 - dir.z * 5.0 + 1.5) * 0.15
                 + sin(dir.y * 12.0 + dir.x * 4.0) * 0.1;
    clouds = smoothstep(-0.2, 0.6, clouds);
    vec3 cloudColor = mix(vec3(0.95, 0.93, 0.88), vec3(0.75, 0.78, 0.82), t);
    sky = mix(sky, cloudColor, clouds * 0.4);
    // Sun glow in environment
    float sunDot = max(dot(dir, sunDir), 0.0);
    sky += vec3(1.0, 0.95, 0.8) * pow(sunDot, 16.0) * 0.6;
    sky += vec3(1.0, 0.9, 0.7) * pow(sunDot, 4.0) * 0.15;
    return sky;
  }


  void main() {
    vec2 uv = vUv * 2.0 - 1.0;
    uv.x *= uResolution.x / max(uResolution.y, 1.0);

    // ── Camera: density-tracking orbital flight ──
    // Multi-frequency Lissajous creates a quasi-periodic path that
    // explores the 100-unit tiled space without repeating patterns.
    // Periodic "dive" phases bring the camera close to the fractal
    // core where structure is densest, then sweep back out.
    // Zero extra DE cost — path shape is pure trigonometry.
    float t = uTime;
    float speed = 8.0;

    // 3 incommensurate frequencies for X, 3 for Y — path never repeats
    float cx = sin(t * 0.13) * 5.0 + sin(t * 0.31) * 2.8 + cos(t * 0.07) * 1.5;
    float cy = cos(t * 0.11) * 4.0 + sin(t * 0.29) * 1.8 + cos(t * 0.17) * 1.0;

    // Dive cycle: every ~30s camera sweeps inward toward fractal core
    // where Kleinian folds create the densest detail
    float divePhase = sin(t * 0.21);
    float diveFactor = smoothstep(0.0, 1.0, divePhase) * 0.7; // 0 to 0.7
    cx *= 1.0 - diveFactor; // shrink amplitude during dive
    cy *= 1.0 - diveFactor;

    vec3 ro = vec3(cx, cy, t * speed + sin(t * 0.17) * 5.0);

    // Look-ahead: compute camera position ~1.2s ahead for smooth tracking
    float laT = t + 1.2;
    float laCx = sin(laT * 0.13) * 5.0 + sin(laT * 0.31) * 2.8 + cos(laT * 0.07) * 1.5;
    float laCy = cos(laT * 0.11) * 4.0 + sin(laT * 0.29) * 1.8 + cos(laT * 0.17) * 1.0;
    float laDive = smoothstep(0.0, 1.0, sin(laT * 0.21)) * 0.7;
    laCx *= 1.0 - laDive;
    laCy *= 1.0 - laDive;

    vec3 lookAt = vec3(
      mix(ro.x, laCx, 0.55),
      mix(ro.y, laCy, 0.55),
      ro.z + 10.0
    );
    vec3 forward = normalize(lookAt - ro);
    vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
    vec3 up = cross(right, forward);
    vec3 rd = normalize(forward + right * uv.x * 0.55 + up * uv.y * 0.55);

    // ── Kleinian params: EXACT fractalworlds.io Aestrethra ──
    // parameters: {x:1, y:1, z:1.3, w:0.025}
    // parametersOffset: {x:0.2, y:0.2, z:0.05, w:0.025}
    vec3 rot = vec3(
      1.0 + sin(uTime * 0.05) * 0.2,
      1.0 + cos(uTime * 0.06) * 0.2,
      1.3 + sin(uTime * 0.07) * 0.05
    );
    float wBias = 0.025 + sin(uTime * 0.04) * 0.025;

    vec3 lightPos = vec3(0.0, 50.0, -60.0);
    vec3 lightDir = normalize(lightPos - ro);
    vec3 sunColor = vec3(1.0, 0.984, 0.898);

    // ── Blue noise temporal jitter (anti-banding) ──
    // fractalworlds deminified ($s function):
    //   noise = fract(blueNoise.g + frameIndex * goldenRatio) * noiseIntensity
    // Used as initial ray offset for temporal dithering
    vec2 noiseUV = gl_FragCoord.xy / 512.0;
    float blueNoiseVal = texture2D(uBlueNoise, noiseUV).g;
    float jitter = fract(blueNoiseVal + uTime * 0.61803398875);

    // ── Raymarch ──
    // Performance-optimized: adaptive stepping, early fog exit, hit refinement.
    // Reference cameraFar=100, surfaceDistance=0.0005
    float tDist = jitter * 0.01; // small initial offset from blue noise
    float dist;
    const int MAX_STEPS = 128;
    const float MAX_DIST = 100.0;
    const float HIT_THRESH = 0.0005;

    // Steps fog accumulator (stepsFogIntensity: 0.05)
    float stepsFogAccum = 0.0;
    bool hit = false;

    for (int i = 0; i < MAX_STEPS; i++) {
      vec3 pos = ro + rd * tDist;
      dist = sdFast(pos, rot, wBias);
      if (abs(dist) < HIT_THRESH) { hit = true; break; }
      if (tDist > MAX_DIST) break;
      // Steps fog: accumulate volumetric fog per step
      stepsFogAccum += max(0.0, dist) * 0.05;
      // Early fog exit: if accumulated fog >1.0, surface contribution is negligible
      if (stepsFogAccum > 1.5) break;
      // Adaptive step: use relaxation — overshoot prevention near surface,
      // faster traversal when far from geometry (up to 2x step).
      float relax = min(1.0 + dist, 2.0);
      tDist += dist * relax;
    }

    vec3 color;

    // Clamp steps fog
    stepsFogAccum = clamp(stepsFogAccum, 0.0, 1.0);

    if (hit && tDist < MAX_DIST) {
      vec3 hitPos = ro + rd * tDist;

      // ── Discontinuity refinement (binary search, 4 iterations) ──
      // Matches reference discontinuityReductionIterations: refines the hit
      // point by halving the step each iteration to avoid surface acne.
      {
        float refine = 0.5;
        for (int j = 0; j < 4; j++) {
          float d = sdFast(hitPos, rot, wBias);
          hitPos += rd * (d < HIT_THRESH ? -refine : refine);
          refine *= 0.5;
        }
      }
      vec3 normal = calcNormal(hitPos, rot, wBias);
      float diff = clamp(dot(normal, lightDir), 0.0, 1.0);

      // ── Soft shadow (24 iterations, Aestrethra shadowIterations) ──
      // IQ-style: res = min(res, k*h/t), early exit at t>maxt
      // shadowSoftness=8 (default), shadowIntensity=1.0
      float shadow = softShadow(hitPos + normal * 0.01, lightDir, 0.02, 10.0, 8.0, rot, wBias);

      // ── Ambient occlusion (5 steps, exponential falloff) ──
      float ao = calcAO(hitPos, normal, rot, wBias);

      // ── Orbit trap → lavaAqua texture ──
      // fractalworlds deminified (tr function, line 3466): normal-weighted orbit trap
      //   uv.x = (normal.x * trap.x + normal.y * trap.y + normal.z * trap.z) / 3 + offset
      // This creates orientation-dependent coloring — faces pointing X sample trap.x
      // more, Y faces sample trap.y more, Z faces sample trap.z more.
      vec4 de = aestrethraDE(hitPos, rot, wBias);
      float orbitVal = (normal.x * de.y + normal.y * de.z + normal.z * de.w) / 3.0 + 0.9;
      vec3 texColor = texture2D(uAlbedo, vec2(orbitVal, 0.5)).rgb;

      // ── Specular texture triplanar (ar function, line 3501) ──
      // Samples specular01.jpg with triplanar mapping weighted by normal.
      // Each face orientation gets different specular intensity from the texture,
      // breaking up the uniform Blinn-Phong into per-tile variation.
      vec3 specW = abs(normal);
      specW /= (specW.x + specW.y + specW.z + 0.001); // normalize weights
      float specTex = texture2D(uSpecular, hitPos.yz * 0.5).r * specW.x
                    + texture2D(uSpecular, hitPos.zx * 0.5).g * specW.y
                    + texture2D(uSpecular, hitPos.xy * 0.5).b * specW.z;
      // Edge factor: or() function — faces pointing along one axis get 0,
      // diagonal faces get higher values → rim/edge specular boost
      vec3 absN = normalize(abs(normal));
      float edgeFactor = clamp(1.0 - max(max(absN.x, absN.y), absN.z), 0.0, 1.0);

      // ── PBR-like lighting with shadow + AO ──
      // ambientIntensity: 0.15, sunIntensity: 4, metallic: 0.2, roughness: 0.8
      // AO modulates ambient, shadow modulates diffuse
      float ambient = 0.15 * ao;
      vec3 surfaceColor = texColor * (ambient + diff * shadow * 0.6) * sunColor * 2.0;

      // Specular: GGX-inspired with texture-modulated roughness
      // roughness = clamp(specTex * roughness + edgeFactor * someScale, 0.04, 1)
      // The specular texture adds per-orientation variation, edgeFactor adds rim
      float roughMod = clamp(specTex * 0.8 + edgeFactor * 0.15, 0.04, 1.0);
      float specPow = 2.0 / (roughMod * roughMod) - 2.0; // GGX→Blinn-Phong mapping
      specPow = clamp(specPow, 4.0, 128.0);
      vec3 halfVec = normalize(lightDir - rd);
      float spec = pow(max(dot(normal, halfVec), 0.0), specPow);
      // Schlick Fresnel for specular
      float specFresnel = 0.04 + 0.96 * pow(clamp(1.0 - max(dot(normal, -rd), 0.0), 0.0, 1.0), 5.0);
      // Metallic blend: F0 = mix(0.04, texColor, metallic=0.2)
      vec3 F0 = mix(vec3(0.04), texColor, 0.2);
      vec3 specColor = F0 + (vec3(1.0) - F0) * specFresnel;
      surfaceColor += specColor * spec * shadow * max(dot(normal, lightDir), 0.0) * 0.5;

      // ── Environment map reflection (cloudySky, intensity 0.05) ──
      // Fresnel-weighted reflection with texture-modulated roughness
      vec3 reflDir = reflect(rd, normal);
      vec3 envColor = cloudySkyEnv(reflDir, lightDir);
      // use environment Fresnel from specular section (specFresnel already computed)
      // envStrength = environmentIntensity * (1-rough²) — rougher surfaces reflect less
      float envStrength = 0.05 * (1.0 - roughMod * roughMod);
      // useEnvironmentColor: true — env color tints the surface
      surfaceColor += envColor * specFresnel * envStrength * texColor;
      // Add subtle specular environment reflection for non-metallic
      surfaceColor += envColor * spec * 0.02;

      // ── Fog: fogIntensity 0.03 ──
      vec3 fogSky = vec3(0.898, 0.933, 1.0) * 0.5;
      vec3 fogSun = sunColor * pow(max(dot(rd, lightDir), 0.0), 8.0) * 1.0;
      vec3 fogColor = fogSky + fogSun;
      float fogAmount = 1.0 - exp(-tDist * 0.03);
      // Steps fog: apply volumetric fog accumulated during raymarch
      vec3 stepsFogColor = vec3(0.898, 0.933, 1.0);
      surfaceColor = mix(surfaceColor, stepsFogColor, stepsFogAccum * 0.5);
      color = mix(surfaceColor, fogColor, fogAmount);
    } else {
      // Background: cloudySky environment visible through fog
      vec3 bgSky = cloudySkyEnv(rd, lightDir);
      vec3 fogSky = vec3(0.898, 0.933, 1.0) * 0.5;
      vec3 fogSun = sunColor * pow(max(dot(rd, lightDir), 0.0), 32.0) * 2.0;
      color = mix(fogSky + fogSun, bgSky, 0.3);
    }

    // ── Tone mapping: exposure 1.5, Reinhard ──
    color *= 1.5;
    color = color / (color + 1.0);

    // ── LUT color grading: lofi, intensity 0.5 ──
    color = applyLUT(uLofiLut, color, 0.5);

    // ── Film grain: blue noise temporal dithering ──
    // Reduces color banding and adds lo-fi texture
    float grain = (fract(blueNoiseVal + uTime * 0.61803398875) - 0.5) * 0.06;
    color += grain;

    // ── Vignette: intensity 0.5 ──
    float cd = length(uv * vec2(1.0, uResolution.y / uResolution.x));
    color *= 1.0 - smoothstep(0.3, 1.4, cd) * 0.5;

    gl_FragColor = vec4(color, uOpacity);
  }
`,
  createUniforms: createFractalWorldsUniforms
};
