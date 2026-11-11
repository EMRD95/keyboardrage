# Fractal Wilds, raymarched experimental theme

Local URL: http://localhost:3000/. Hard-refresh with Ctrl+Shift+R, then Settings → Themes → Fractal Wilds · Test (3D).

ID: `fractal-wilds-test`. The original `fractal-worlds` implementation is preserved.

## Visual direction

The initial low-poly landscape was rejected and replaced, not decorated with more polygonal objects. The new version renders a genuine volumetric Kleinian fractal with the same eight-fold estimator, scale, tiling and inversion rule as FractalWorlds. Surfaces reveal smaller nested cavities, ridges and folds, with orbit-trap-dependent materials and color, ambient occlusion, directional shadows and depth fog.

This is an abstract fractal environment, not literal forests, terrain meshes or four distinct modeled biomes. The spectral color field mixes saturated cyan, violet, magenta, lime and orange across adjacent folds, with slowly evolving color phase, emissive seams and reduced fog. Colors follow orbit traps and world position, not a single global tint. It is not a port of the complete FractalWorlds.io renderer.

The camera now follows an unbounded, gently curving forward passage carved through the fractal field, rather than wandering or turning back inside a cavity. The centerline is not reset at the 100-unit fractal tile boundaries. Forward speed varies smoothly from 4.4 to 6.8 units/s (previous nominal speed 0.95 units/s), with a wider field of view, subtle lateral drift and smooth look-ahead. The same passage formula is mirrored in the CPU world-distance check and GLSL. Reduced motion still slows travel. This creates an endless-flight illusion with repeating base fractal geometry, not infinitely unique generated worlds.

## Performance and lifecycle

- Two draw calls including the compositing pass, four rasterized triangles; actual workload is in the fragment shader.
- Eight fold iterations, up to 112 primary ray steps, a pixel-footprint-dependent hit threshold, four distance samples for normals, 12 bounded shadow steps and three occlusion samples.
- Distance-only estimator omits orbit-trap bookkeeping except at a surface hit.
- Render target starts at 85% of its capped dimensions, can adapt down to 40%, maximum 921,600 pixels, no high-DPI supersampling and no depth buffer.
- No textures or new application runtime dependencies.
- Hidden themes/documents skip rendering, reduced-motion preference slows travel, and disposal releases the two geometries, materials and target.
- Renderer target and autoClear state restored in `finally`.
- Linear target output converted to screen color space once during compositing.

## Checks

    npm run build
    node --test tests/*.test.js

The tests cover the periodic CPU distance estimator, render-budget bounds, actual raymarching shader selection, hidden rendering, renderer state, preservation of the original registry entry, disposal, 4,000 passage-clearance samples and two minutes of continuous fast forward travel without jumps or tile resets.

Real Chrome checks use the local RTX 3090. The final raymarched version was exercised in the actual game at 1440 × 1000, with a 120-frame sample of 16.7 ms median and 16.8 ms p95 after the colorful endless-flight revision. Desktop GPU results do not establish smartphone performance.

Isolated GL tests rendered checkpoints after 0, 30, 60 and 90 simulated seconds with no JS/shader errors, using two draw calls, two geometries and one render-target texture. The sampled camera advanced over 500 units in 90 seconds; minimum sampled carved-field clearance exceeded 1.26 units. Disposal returned geometry and texture counters to zero. Switching to Minimalist and back succeeded, and a 390 × 844 viewport had no horizontal overflow. This tests responsive layout on the desktop GPU, not phone hardware.

Temporary browser scripts and screenshots: `/home/ubu/.hermes/cache/scratch/keyboardrage-browser-qa/`, with `fractal-v2` names for the raymarched version. Older low-poly screenshots in that directory are obsolete.
