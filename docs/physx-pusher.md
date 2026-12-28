# KeyboardRage native PhysX cabinet

A separate second machine is available at `?pusher=2`, without replacing this one. See [Coin Pusher II, Overdrive](coin-pusher-overdrive.md) for its one-word coins, French/English, expanded pool and new mechanisms.

## Local play

Open http://127.0.0.1:3000/?pusher=1 or choose **Coin Pusher · PhysX (C/WASM)** in the existing Settings → Themes menu. Start/resume by clicking the normal game surface. Type the ordinary falling words, including their final space. The machine is the full-screen background, not an iframe or another game controller.

- Three clean NORMAL words earn one virtual token and queue its physical feed.
- Three clean SILVER words queue one claw play.
- Three clean GOLD words queue one rotor spin.
- Dirty words contribute nothing. Errors/misses reset the normal streak, not already acquired silver/gold completions. Deliberate game/settings changes reset the meters.
- Feed/claw/spin credits are retained until the machine accepts them. Pause, hidden-page and theme visibility stop active simulation/queue delivery. Earned, unaccepted credits survive restarts/settings changes/theme exit and reentry within the open page. Pending actions and the physical board are not saved across a full page reload/tab close.
- The classic KeyboardRage score remains one point per completed word. The original input, word sprites, local fonts, settings and mobile input are reused. The existing English-only pusher experiment does not overwrite other themes' saved language preference.

## Original code and rights boundary

This implementation intentionally does NOT reuse the decompiled Coin Pusher C, its Unity runtime, WASM, framework JS, extracted scene, meshes, images, sounds or recovered C#. Reskinning that material would not make it freely redistributable.

Machine gameplay is original C in `native/coin-pusher/machine.c`, compiled into `public/native/pusher-machine.wasm`. Actual rigid-body physics is the independently licensed **PhysX 5.12.0** C++ WASM supplied by pinned **physx-js-webidl 2.9.1**. JavaScript adapts the two WASM modules' memory/API and Three.js renders new procedural cabinet/token/keycap assets. All new project code/assets use the repository MIT license; third-party components retain their own licenses.

The native PhysX dependency is a publisher-provided WASM, used unchanged. Its source tag and exact PhysX gitlink, full MIT/Apache-2.0/BSD-3-Clause notices and binary fingerprints are in `docs/physx-vendor-notices.md`. The build copies those notices into `/native/THIRD_PARTY_NOTICES.txt` for web distributions. This is provenance/license engineering, not a legal guarantee covering every jurisdiction or third-party right.

This is NOT the identical Unity engine or its exact trajectories. It uses the same physics-engine family with original machine geometry, control code, tuning and assets. No identical payout distribution, original-game parity or mobile performance guarantee is claimed.

## Mechanical design

- Two stationary supported decks, convex 20-sided rigid tokens and a shared four-second kinematic pushing cycle. Both decks/coins use the same nonzero contact friction. No fake forward impulses or teleported upper-to-lower transport.
- The upper face is deliberately offset at motor Z + .10. The earlier + .35 setting pushed the unloaded PhysX pile off its deck. The corrected reach keeps 72 board tokens stable without input and feeds new tokens behind the pile at Z -.55..-.35 during retraction. The renderer uses the matching reach.
- Front collections and side losses use the first unsupported edge; later drifting in front cannot turn a side loss into a return.
- The claw selects a real prize, moves its gantry, grips it with a PhysX fixed joint preserving relative pose, raises/transports it, and releases it under gravity over the board. The fingers are visual; the grasp constraint is the physical joint, not simulated finger-contact grip. Selection is random among present bay items, not an adaptive near-miss scheme.
- The rotor is an actual locked-axis dynamic rigid body with angular velocity/damping. Its resting rotation selects one of 16 sectors. Numerical rewards are physical token feeds, not immediate wallet fabrication. Other sectors supply a shield, overclock puck, tower cache or gold token.
- Five front collections start the circuit slots. Three matching symbols queue nine tokens and briefly stop the pushing motor; an adjacent pair queues three. Symbols are generated in C, independent of current user performance.
- Seven collected silver physical tokens complete the side trail and queue twelve tokens.
- Collected red/green/blue keycaps unlock the RGB vault and queue 36 tokens.
- Tower-cache prizes queue fifteen real stacked token spawns; body-cap/height/backpressure retains pending credit. Shields raise actual matching side colliders for twelve active seconds.
- The overclock puck detonates after four active seconds on the board and applies a bounded radial PhysX impulse, then is removed. Tilt impulse and a two-second motor clutch are available through the existing Settings menu or Page Up / Page Down during native play. Settings buttons queue the action for resume; the C module enforces three-/four-second active-time cooldowns.

Rotor sector order at index 0..15:
`2, 3, 4, 6, 8, 12, 3, 5, SHIELD, 4, OVERCLOCK, 8, TOWER(15), 3, GOLD, 6`.
Labels on the rendered rotor match this table. Spin energy is randomized; actual stopping dynamics determine the sector. Equal sector geometry is NOT a claim of equal statistical probability. Payout rates have not been calibrated against a large-run distribution.

Native-load failure keeps its honest cabinet explanation, dismisses the spinner and offers an accessible retry without discarding earned waiting actions.

The cabinet counters display NORMAL /3 → COIN, SILVER /3 → CLAW and GOLD /3 → SPIN, plus reserve/feed/returns. All assets are procedural original geometry/canvas artwork; no CDN art/font is introduced. The simulation uses the existing game RAF, not a private timer. Token geometry is instanced and GPU/native resources are disposed on teardown.

## Build and modify

JavaScript dependency install and ordinary build:

    npm ci
    npm run build
    npm start

The checked-in C WASM is verified against the C source/artifact SHA-256 before TypeScript compilation. A stale C source causes a useful build failure rather than silently shipping the old binary.

After changing C, activate Emscripten (the tested compiler is recorded in `public/native/pusher-machine.build.json`):

    source /path/to/emsdk/emsdk_env.sh
    npm run build:native
    npm run build

Alternatively set `EMCC=/absolute/path/to/emcc` for `npm run build:native`. No proprietary compiler/editor or original game installation is needed. PhysX is a separate package WASM; this command recompiles our original C mechanics, not the vendor SDK.

Main sources:

- `native/coin-pusher/machine.c`: all native machine state, action queues, mechanical timing and prize transitions.
- `public/pusher-physx.ts`: real PhysX bodies/contacts/kinematic targets/joints, C memory bridge.
- `public/pusher-native-runtime.ts`: C WASM loading and safe snapshots/callbacks.
- `public/pusher-native-machine.ts`: new cabinet rendering/labels/animations.
- `public/pusher-engine.ts`, `public/game.ts`: clean-word tier thresholds and existing-game integration.
- `themes/coin-pusher.ts`: passive theme lifecycle/readiness/visibility.

The old Cannon implementation is retained for history/regression tests; it is not loaded by the active PhysX theme. Its previous shower rewards and measurements do not describe this version.

## Verification

    npm run build
    node --test tests/*.test.js
    node --experimental-vm-modules --test tests/pusher-native-integration.test.js
    NODE_PATH=/path/to/playwright/node_modules node scripts/test-pusher-native-browser.cjs
    NODE_PATH=/path/to/playwright/node_modules node scripts/test-pusher-native-resilience.cjs

The native integration tests run the actual compiled C AND unchanged installed PhysX WASM, not a mock physics implementation. They verify a fully moving untouched board over sixteen simulated seconds, real upper-to-lower transport and later returns under loaded input, no rear spill in the scenario, joint lift/release, rotor settling, and controlled physical pressure requiring an additional token before payout. Separate explicitly controlled collector fixtures exercise vault/tower/shield/slots/silver-trail/puck transitions, not natural prize occurrence probabilities.

`pusher-native-kernel.test.js` is explicitly a C state-machine unit fixture with stub physics; it is not used to claim collision fidelity. Primitive PhysX tests separately cover momentum, mass/impulse, CCD versus a thin wall, memory growth, joints and native lifecycle.

The browser test types via the real keyboard pipeline, uses controlled tier/word placement fixtures, checks dirty rare words, action thresholds, pause, existing theme switching/classic scoring/reentry, desktop/portrait size and missing resources/ranked calls. It instruments only test-fetched modules, never a shipped global debug hook. It hashes the actual C bytes passed to WebAssembly.instantiate and compares the build manifest. Native/rendered state and captures are saved under `$TMPDIR/keyboardrage-physx-native-qa`.

## Prototype limits

The wallet remains browser-local `kr_pusher_v1`, with the existing initial/daily credits. Storage and local clock are user-controlled; recreated seed tokens, unsaved board state and pending actions make it unsuitable for a secure account economy. No real money/cash-out/purchases, ranked payout or multiplayer ledger is implemented.

Long sessions, exhaustive prize distributions, save/replay of rigid bodies and exact Unity numerical equivalence are not certified. Visual/playability acceptance remains a user playtest, not a claim of perfection.

An npm audit during this work reported five advisories in existing dependency chains (body-parser, follow-redirects, mongoose, proxy-addr, qs), none listing physx-js-webidl. They have not been silently auto-upgraded in this gameplay change. Review them before production deployment. No push, commit or public deployment is part of this work.
