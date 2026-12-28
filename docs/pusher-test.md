# Coin Pusher, historical Cannon prototype

The active `coin-pusher` theme now uses original C/WASM mechanics and independently licensed PhysX, with a new cabinet and claw/spin tier rewards. See [the current native PhysX guide](physx-pusher.md). The sections below document the earlier Cannon implementation and its measurements, not the current physics backend or reward policy.

## Local test

Open http://localhost:3000/?pusher=1 or select **Coin Pusher · Test (3D)** under the existing Settings → Themes menu. `/pusher.html` is only a redirect to the original game, not a separate interface.

The separate prototype controller, input field, language menu and split-panel layout were removed. The original Game class, falling-word sprites, Roboto font, native keyboard/dead-key handling, hidden mobile input, WPM controls, settings menu and score counter are reused.

## Behavior

- The machine is a centered, responsive full-screen background behind the original word canvas. It is created lazily through the theme registry and has no independent animation loop.
- This experiment is English-only. It does not overwrite the saved language preference for other themes. Unsupported language/frequency/semantic controls are hidden only while this theme is selected.
- Actual original English dictionary ranks drive the word pool: 86% ranks 1–200, 12% ranks 201–1,000, 2% ranks 1,001–10,000. Grammar/numbers still use the existing game settings and original completion mechanism, including the final space.
- Silver and gold words descend more slowly, with factors 1.35 and 1.75, and longer words receive additional time. The queued word stream moves at the active word's speed so different tiers cannot overtake each other.
- Three clean normal words mint one virtual coin; silver and gold do not advance this normal-word meter. A clean silver word adds two coins and advances its own 0..3 meter; the third clean silver triggers 12 free physical drops. A clean gold adds five coins and advances a separate meter; the third clean gold triggers 32 free physical drops. Common words do not interrupt the silver/gold meters. A typo or missed word resets only the normal clean streak: completed clean silver/gold words stay acquired. A rare word containing any typing error earns no tier progress even when later completed. Intentional game/settings resets still clear the meters, but never the wallet.
- Tier bursts are guaranteed at their displayed thresholds, not randomized slot rolls. Free drops add no reserve balance by themselves; only physically collected pieces credit the wallet. Legacy save fields remain compatible but no slot-symbol interface remains.
- Newly earned coins are played automatically, debited only after the background accepts a real physical coin. Free bonuses rain in bounded volleys of three pieces every 120 ms of active time, alongside one paid drop every 480 ms. A full board or closed feed bay retains pending drops instead of silently charging or spawning beyond the cap. The bay opens during retraction, so volleys may span multiple strokes; no falling coin is inserted behind an advancing face. The reserve, clean/silver/gold meters, exact reward thresholds, queued drops and collection count are a dirty-updated CanvasTexture on the cabinet marquee. The old floating footer counter panel is hidden, not replaced with another window.
- Real cannon-es cylinder contacts, pusher movement, front collections and side losses determine physical returns. Initial board has 72 pieces (30 upper, 42 lower); active cap is 160. Both decks are fixed supports with the same nonzero contact friction; only their vertical pushing faces move. The marquee announces minted coins and silver/gold showers. Cabinet celebrations share one 96-instance sparkle batch; each completed normal/silver/gold meter receives a single localized 0.45-second tint flash, with no full-screen strobe. Completed full-word sprites briefly pop, rise and fade using at most 16 ghosts plus one 400-point batch (384 sparks and 16 procedural +1 glyphs); each clean word gets a small rising +1 in that same draw, denoting one clean word rather than extra money. Typing gets a small scale pulse. A word containing any typo triggers no positive completion feedback, ghost, +1 or threshold flash. No effect owns a timer, DOM popup or RAF. Reduced motion suppresses word and cabinet particle animation, while preserving exact rewards. Gameplay, effect clocks, physics and drop queues pause through the original settings/pause handling and on document hiding.
- A missed word breaks only normal progress, preserves silver/gold successes, and the experiment continues, rather than publishing a result or redirecting to the ranked result page.
- Switching away through the original theme menu hides/freezes the machine and restores ordinary game behavior. Theme transitions invalidate pending classic sessions/results.

## Persistence and limits

The local wallet uses `kr_pusher_v1`, starts at 30, caps at 100,000 and adds 20 per complete 24 hours with at most three catch-up periods. It is a browser-local prototype, not a secure account ledger. No account credits, purchase, cash-out, transfer or real monetary value exists. The board and queued physical drops are not persisted; recreated seed coins can be collected again after reload. The computer clock and local storage can be modified.

Other classic themes and language support remain intact. This experiment does not start or finish ranked sessions, including when a profile is stored.

## Verification

```sh
npm run build
node --test --test-reporter=spec tests/*.test.js
NODE_PATH=/home/ubu/.hermes/cache/scratch/keyboardrage-browser-qa/node_modules node scripts/test-pusher-browser.cjs
```

The browser script refuses non-local hosts and instruments only its fetched copy of `game.js`; no global debug hook ships. It tests the original keyboard pipeline, clean/dirty word completion, both bonus triggers, startup stability, real upper-to-lower transfer, controlled real-pressure collection, automatic paid drops, existing settings pause, actual original theme dropdown interaction, mobile sizing, English-only requests, unchanged classic language preference and normal classic scoring after leaving the theme. Rare word placements are controlled fixtures, not a natural probability measurement.

Actual WebGL captures are saved in the scratch directory `keyboardrage-pusher-qa` as `existing-game-desktop.png`, `existing-game-mobile.png`, `gold-cascade-desktop.png` and `clean-plus-one-desktop.png`. Physics tests exercise actual Cannon contacts and later collections, not just a mocked renderer.

cannon-es 0.20.0 is MIT licensed. Only its runtime dist files are exposed by the server's restricted static route. Procedural cabinet/coin assets and local fonts are used; no unlicensed external coin-pusher project was copied. No production push or deployment is required.

## Upper-shelf transport regression

The former zero-friction moving slab was rejected: it emptied the upper stock during startup, used different contact behavior between levels, and exposed unsupported rear space. It is no longer used.

Both shelves are now fixed, continuous supports. Two vertical pushing faces share one kinematic motor; deck, pusher and coin-to-coin contacts all use friction 0.08. Gravity, masses, cylinder hulls and damping are identical for all coins. `PUSHER_LAYOUT` is the single source of truth for visible support dimensions and physical colliders, including the rear support under the upper level. The feeder waits for retraction instead of spawning coins behind an advancing face. Only real body-to-body contact wakes sleeping neighbors; there is no global wake-up, coin teleport, artificial forward impulse or fabricated collection.

The initial 30 upper and 42 lower coins form stable supported piles. The untouched-startup test runs 12 simulated seconds across several complete strokes and requires all 72 coins, zero collections, zero losses, and all upper coins still upstairs. A deterministic loaded scenario then admits 80 new coins through the real gate, checks gradual upper transfer, zero rear spills and subsequent real front collection. A separate controlled lower-row pressure fixture proves that adding one coin, rather than simply starting the motor, can produce collection.

The full browser test also checks untouched startup for 12.5 seconds, real earned silver/gold drops, observed upper transfer, and wallet credit through the original physical callback. The front-pressure fixture is explicitly controlled, not a claim about natural payout frequency. Latest acceptance: 101 tests pass; desktop/portrait browser captures show the fixed decks and match the colliders. Visual/playability acceptance is still a user test, not a claim of perfect real-world physics.

## Browser performance

Coins already use instanced rendering, not one draw call per piece. The main CPU bottleneck was Cannon's convex collision narrowphase: its `uniqueEdges` retains both directions of each edge. Cross products of antiparallel edges describe the same SAT axis. The machine now deduplicates these directions once per cylinder/box hull, without removing vertices or faces, changing friction, reducing the 160-body cap, or slowing simulation time. Cylinder edge directions go from 18 to 9, box directions from 6 to 3. A differential test checks collision/separation and penetration depths against unmodified Cannon hulls over 300 tilted configurations.

The blanket per-step wake-up was removed; actual moving-body contacts wake sleeping coins. The momentum test starts with a sleeping coin. Paused or invalid-time updates preserve the last machine frame instead of re-submitting the full scene; resizing still explicitly redraws.

Reproduce on the running local server:

```sh
NODE_PATH=/home/ubu/.hermes/cache/scratch/keyboardrage-browser-qa/node_modules KR_PERF_BASELINE=1 node scripts/test-pusher-performance.cjs
NODE_PATH=/home/ubu/.hermes/cache/scratch/keyboardrage-browser-qa/node_modules node scripts/test-pusher-performance.cjs
```

The baseline option restores the previous collision/wake/render paths on the CURRENT cabinet geometry in the fetched test copy only. Each run creates a fresh real physics board and resets the drop RNG, performs 360 fixed steps with one drop every six steps, then measures five seconds through the original game's RAF. Two RAFs drain the old timestamp after the synchronous fixture so the measurement does not include that artificial blocking interval. The warmed body count is reported in JSON; the retraction gate can defer attempted drops, so do not assume every attempt creates a body. `KR_PERF_OUTPUT` saves JSON, `KR_PERF_SCREENSHOT` saves the actual game capture. The script refuses remote URLs and ships no debug hook.

Historical measurements on the previous moving-slab geometry, hardware-accelerated Chrome, RTX 3090, 1440×1000, DPR 1 (not a benchmark of the rebuilt fixed decks):

| Metric | Previous paths | Optimized |
| --- | ---: | ---: |
| Isolated physics mean | 12.26 ms | 4.41 ms |
| Isolated physics p95 | 24.5 ms | 6.5 ms |
| Narrowphase mean | 8.45 ms | 2.89 ms |
| Real-game frame mean | 108.5 ms | 16.67 ms |
| Real-game frame p95 | 183.3 ms | 16.8 ms |

The gold-effects stress fixture (`KR_PERF_CELEBRATION=1`) queues 32 physical drops on the warmed board, activates cabinet and word effects, and measures the real game loop; pending drops are reported rather than assumed delivered. On the same local GPU at 1440×1000/DPR 1, it completed 300 frames over five seconds (frame mean 16.67 ms, p95 16.8 ms), with 152 rigid bodies remaining. This is a controlled fixture, not natural bonus-frequency evidence. A later repeat under concurrent system load (load average 11.16, an unrelated Lichii process using about 415% CPU) recorded 64 frames over five seconds, about 12.7 FPS, with mean isolated physics 10.28 ms and 153 bodies. Do not present 60 FPS as a stable guarantee under contention; both raw reports are retained in scratch as `pusher-gold-effects-perf.json` and `pusher-gold-effects-final.json`. No unrelated process was stopped for benchmarking.

These are local controlled measurements, not a mobile-device FPS guarantee. Physical trajectories can diverge through floating-point axis tie-breaking; front-only collection, side losses, deck support, sleeping-body momentum transfer and later new-drop collections remain covered by the real-physics tests. Coin hulls and engraved coin rendering remain intact; the cabinet marquee now intentionally carries the counters and celebrations.

