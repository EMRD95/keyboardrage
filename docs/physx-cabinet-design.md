# KeyboardRage / split-circuit PhysX cabinet

## Ownership and originality

`public/pusher-native-machine.ts` is an original procedural Three renderer for the existing KeyboardRage background host. It uses the frozen `native/coin-pusher/CONTRACT.md` interface and the new original `machine.c` dimensions for prize shapes. No Unity/decompiled source, extracted assets, downloaded models, copied silhouette, iframe or independent game controller is used.

The visual concept is a **split ergonomic-keyboard circuit sled**: staggered key-module cheeks, exposed rear risers, cyan/magenta inlays and an open central spine. Two small upper stations flank the quiet center falling-word lane: a three-finger claw cache on the left and twelve-contact circuit rotor on the right. The collection edge and on-cabinet progress fascia run across the foreground. The renderer does not modify the original input, settings, HUD, word sprites or game loop.

## Interface and mechanical truth

- Exported `PusherMachine` implements constructor, `ready`, `resize`, `update`, `dropCoin`, `triggerClaw`, `triggerSpin`, `feedback`, `setCounters`, `resetEffects` and `dispose`.
- `MachineCounters` and `MachineFeedback` are **type-only** imports. Emitted runtime imports are only Three at `/node_modules/three/build/three.module.js` and `./pusher-native-runtime.js`; Cannon is not loaded.
- `ready()` awaits actual `NativePusherRuntime.create()`. Loading and failure are rendered on the physical cabinet display and exposed in the canvas accessible label. Loading, failed and disposed machines reject drops/triggers with `false`; there is no substitute simulation or fake payout. A pending runtime completing after disposal is itself disposed.
- Both fixed deck meshes use the exact contract extents/centers. The lower and upper pushing faces use the contract sizes and snapshot `pusherZ + 1.63` / `pusherZ + .35`, at Y `.23` / `.92`. Decorative inlays are children of these moving faces.
- All nine body kinds use runtime position **and quaternion**, including their instanced decorative children. Brass, silver and gold are Y-normal tokens with embossed rings. RGB double-shot keycaps carry ESC/CTRL/ENT legends. Overclock puck, compact cache and shield tiles carry procedural legends. Prize silhouettes match the new C body's dimensions; decorative caps add only a thin raised surface.
- Claw head/fingers/cable use snapshot claw coordinates and grip. Rotor rotation uses `wheelAngle` only. Slots show native symbols and a reduced-motion-aware shutter driven by native remaining slot time. No random decorative result is generated.
- Vault doors use `vaultOpen`, RGB lamps use `safeMask`, paired seven-step silver trails use `snake`, and side shield rails use `barrier`. Native mechanism phases, retained queues, pending coins and cache queue appear on the cabinet status strip. Collection feedback is issued only by the native callback.

## Text, layout and effects

The foreground fascia has three large separate progress areas: **NORMAL /3**, **SILVER / CLAW /3**, **GOLD / SPIN /3**. Its second row shows **RESERVE**, queued **FEED** and physical **RETURN** totals. Textures use local Inter when already available, otherwise local Arial/system sans-serif; there is no font/network request. Counter canvases are dirty-checked and state is copied on receipt, including while native initialization is pending.

The canvas fills its host, is transparent, and has `pointer-events:none`. An orthographic camera fits the entire cabinet's camera-space bounds against both host dimensions, so portrait switches to a width-limited fit without clipping the back crown or foreground fascia. The upper central gap is intentionally unoccupied. Actual word contrast and portrait text legibility still require the parent's integrated browser review; there is no claim that a source/type check proves visual acceptance.

No RAF, timer, input listener, audio, random reward, particle shower or alternate HUD is created. Time is supplied only by the existing game `update(seconds)`; non-positive/invalid updates do nothing, and the forwarded delta is bounded to `.1`. Feedback is a short cabinet-text notice, not an added reward. Reduced motion disables the slot shutter and shortens feedback; real rigid-body/mechanical poses remain truthful. Effects reset on `resetEffects`, and pause freezes them by stopping updates.

## Resource bounds and teardown

Nine instanced body batches and their nine detail batches have a hard visual capacity of 1,024 per kind; body allocation and reward credits remain exclusively native. Geometry/material/texture/InstancedMesh disposal is explicitly tracked, including materials used only by instancing. The renderer releases its WebGL resources, removes its canvas and reduced-motion listener, and disposes native state. No independent event scheduler survives exit.

## Checks actually run

`node --test tests/pusher-native-machine.test.js`: **4 passed, 0 failed**. These check strict renderer compilation against a virtual compile-time copy of the frozen API (not a fake physics implementation), emitted import isolation, absence of independent scheduling/network/random/input/iframe APIs, and required public methods.

A TypeScript `transpileModule` probe reported **zero transpile diagnostics** and confirmed exactly the two allowed runtime imports. `git diff --check -- public/pusher-native-machine.ts docs/physx-cabinet-design.md tests/pusher-native-machine.test.js` completed without whitespace errors.

Whole-project `tsc --noEmit` was blocked by the tool lifecycle scanner because TypeScript's compiler script exceeds its scan cap. An alternative invocation through the TypeScript compiler API did run; at that point it reported existing unresolved `public/game.ts` theme imports and the not-yet-created parent-owned native runtime. The renderer-specific frozen-contract test passes independently. No generated JS was emitted by this worker.

## Remaining integration acceptance

The parent must supply `public/pusher-native-runtime.ts`, wire this class into the existing theme and run its normal build, native/PhysX validation and integrated desktop/portrait browser tests. This worker has not claimed a successful real-PhysX run, screenshot review, GPU profile, momentum/collection trajectory test or mobile FPS measurement. In particular, verify original falling words over the center lane, portrait fascia readability, live claw/rotor/vault/slot transitions, genuine loading failure, pause/resume, theme exit during loading and repeated enter/dispose resource behavior.
