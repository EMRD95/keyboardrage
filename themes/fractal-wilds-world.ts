// Same eight-fold Kleinian distance estimator as FractalWorlds, mirrored on
// CPU for camera clearance. Keep iteration count, tiling and scale in sync.
export function fractalDistance(x: number, y: number, z: number) {
  const tile = (n: number) => ((n + 50) % 100 + 100) % 100 - 50;
  x = tile(x) / 10; y = tile(y) / 10; z = tile(z) / 10;
  let scale = 1;
  for (let i = 0; i < 8; i++) {
    x = Math.max(-1, Math.min(1, x)) * 2 - x;
    y = Math.max(-1, Math.min(1, y)) * 2 - y;
    z = Math.max(-1.3, Math.min(1.3, z)) * 2 - z;
    const k = Math.max(2 / Math.max(x*x+y*y+z*z, .0001), .025);
    x *= k; y *= k; z *= k; scale *= k;
  }
  const r = Math.hypot(x, y);
  return Math.abs(Math.max(r - 4, -r * z / 4) / Math.max(Math.abs(scale), .001) * 10);
}
// Unbounded, smooth centerline, deliberately not repeated every fractal tile.
// Mirror these frequencies and the passage radius in the GLSL distance field.
export function flightCenter(z: number) {
  return { x: 6*Math.sin(z*.019)+3*Math.sin(z*.043), y: 4*Math.cos(z*.025)+2*Math.sin(z*.057) };
}
export function worldDistance(x: number, y: number, z: number) {
  const center=flightCenter(z);
  const passage=1.8-Math.hypot(x-center.x,y-center.y);
  // Bound the additional slope from the curved passage centerline.
  return Math.max(fractalDistance(x,y,z),passage)/1.2;
}
export function renderSize(width: number, height: number, quality: number) {
  const w = Math.max(1, width), h = Math.max(1, height);
  const scale = Math.min(1, Math.sqrt(921600 / (w * h))) * Math.max(.4, Math.min(1, quality));
  return { width: Math.max(1, Math.floor(w * scale)), height: Math.max(1, Math.floor(h * scale)) };
}
