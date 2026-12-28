# Koi Rush, local playtest

Open http://127.0.0.1:3000/?pusher=3, or pick **Koi Rush · Coin Pusher** in Themes. The earlier cabinets are still `?pusher=1` and `?pusher=2`. This is an English-interface Precision practice theme with a selectable word language. It never opens a ranked session, submits a score, or uses real money.

## Playing

Type the word next to the arrow, including its final space that shows as a small block. Each correct letter disappears. The following words move together so a short word cannot overtake a long one. Speed adapts to recent clean keystrokes; there is no manual speed control. Teal and gold words get 13% and 25% more crossing time than white words. Tab pauses the words, timers and cabinet. Sound is opt-in and never starts before a browser gesture.

Choose a word language in Settings. Koi Rush uses the `/languages` list and stores its choice in `kr_koi_language`; the classic language in `language` is not overwritten. English is the default. RTL words anchor their remaining suffix to the right. The classic mode, WPM and language are restored when leaving Koi.

A wrong letter costs 3 tokens, breaks the chain and Rush and brings the whole word back in its normal color. Retype it; the retry counts for word score but cannot mint a coin. Missing an active word costs 5. Idling does not repeatedly charge misses. The amber line under the word gauge is the 1.8-second chain fuse.

## The cabinet

The bank starts at 20 session tokens. A clean word spends 2 tokens, capped at the current balance; practice continues at zero. Typing score, pending drops and bank coins are separate. Tokens have no cash value. Reloading resets the board, bank and awards; nothing here persists as an account balance.

Every clean word becomes a real coin at the screen position of the word. Its letters are stamped on the coin for the first instant of its fall. This coin is part of the award, not a decorative copy. A white word mints one brass coin, teal two coins with a jade coin, gold four with a ruby coin. **FEED** counts coins waiting for a free inlet.

The table has 484 separate PhysX rigid bodies at the start: 220 on the bottom, 126 above them and three towers made from 54, 54 and 30 individual coins. Each tower is a ring of coins bridged by staggered courses, not a single mesh. A removable center riser holds the courses until that tower's press fires. When a clean chain earns a tower, the selected press lifts, tips forward and releases the old riser, so the original coins leave as rigid bodies under gravity and contact. It then rebuilds the tower behind the first row in eight staggered rings of five (40 coins), lowering its base over lower stock instead of suspending it. A tower reward reserves its own 40 coins and does not consume a typed word. The ram and loose-coin inlet wait for clearance.

The front lip has one jade center chute spanning 34% of table width. A coin going off the red gutters, off either side or down the open sides goes to the house. The first unsupported edge sets that destination even if the coin tumbles back across a divider later. Settlement is once, below the deck, when the body has fallen out of play. Only that center chute pays the bank: brass 1, jade 3, ruby 5, Koi 25. The chute width is mechanical geometry, not a stated win probability.

Dictionary rank bands 1-200, 201-1000 and 1001 up to the frequency limit have weights 60:28:12. Teal and gold words are the higher bands.

## Chains and side machines

- Every third clean word launches a pinball. Correct keys flip the two bats. Six successful returns build a tower. The center drain gives a spin, each side drain feeds three drops. The exit is whatever the 120 Hz collision model produces.
- Every fifth clean word at 40+ live WPM adds one drop per reached speed tier and starts or refreshes eight active seconds of Rush. Rush doubles the next word's base drops.
- Every tenth clean word spins the **Prize Wheel**. It has eight broad pockets: one Koi, one ball, one tower and five house pockets marked with red double chevrons. There are no tiny numbers. A Koi feeds one Koi coin worth 25 if it reaches the paying chute; the ball launches pinball; the tower queues a 40-coin rebuild; a chevron pays nothing. A curved bowl, eight fixed diamonds, moving brass fret dividers and the free ball decide the pocket. Launch angle and speed are the only random inputs. There is no chosen winning pocket and no payout from stopping the wheel itself.
- Every fifteenth clean word starts a tower press. A blocked mechanism keeps its reward queued.

## Fifteen-second sprints

A clean key starts the clock. Intervals between clean keys, including spaces, set WPM at five keys per word. The first clean key at or after 15 active seconds closes the window. The full average must meet the tier and each roughly 2.5-second split must stay at 85% of it. A burst cannot cover a slow split. Only the best qualifying award is added, alongside chain rewards. At 100+ one of the awarded feed coins is a Koi.

The liquid inlay behind the active word is the timer. It fills over 15 seconds, with five cuts for the splits, and changes from blue at 40 WPM through cyan, jade, amber and coral to violet at 200. At completion it locks full in the tier color and shows a gold check with `15s CLEAR`, the tier, and the four prizes on the cabinet marquee for 5.2 seconds. A clean window below 40 says `15s CLEAN` and asks for 40 WPM. The end also releases the winning feed as a short fan of real airborne coins from the priority slot under the marquee. A typo clears the gauge but cannot erase a printed result or spent prize.

| WPM | Extra drops | Spins | Balls | Towers |
| ---: | ---: | ---: | ---: | ---: |
| 40 | 4 | 1 | 1 | 0 |
| 70 | 8 | 1 | 2 | 0 |
| 100 | 12 | 1 | 3 | 0 |
| 130 | 18 | 2 | 4 | 0 |
| 160 | 26 | 2 | 5 | 1 |
| 200 | 36 | 3 | 6 | 1 |

## Implementation

The existing `Game` owns camera, frame loop, sprites, input, pause and menus. The theme lazy-loads original cabinet artwork and a `PhysXPusherWorld` using the pinned PhysX WebIDL WASM. The table runs at 120 Hz with a kinematic ram, convex 20-sided coins, gravity, friction, speculative CCD and optional fixed couplings only while a tower is held by its riser. The board admits at most 720 medals. The GPU draws one instanced cylinder batch, depth-sorted with contact shadows and the deck from the actual body pose. A new coin gets a short appearance scale but no invented flight path. Reduced motion turns that scale off.

The pinball solver is separate. The wheel is a 1D polar model at 240 Hz, with ball-track gravity, drag, fixed diamond deflections and radial brass frets. Pockets and the rendered rotor use the same `POCKETS` array. A result is shown for 0.94 s per spin, shortened to 0.56 s when many spins are queued. The 3D wheel is lathed geometry and a 1024 px enamel texture; icons are drawn from the same vector code as the receipt. One GPU mesh each for bowl, rotor and ivory ball.

The cabinet remains local practice. It is not a certified gambling model, a persistence ledger or a mobile performance guarantee.

## Reproducing the checks

Use `npm run build`, then `node --test --test-reporter=spec tests/*.test.js`. The native suite can also run with `node --experimental-vm-modules --test tests/koi*.test.js`. It loads the installed PhysX WASM, runs collisions, checks the opening layout for overlap, checks tower integrity for 12 sim-seconds under feed load, presses a tower, and checks that a coin leaving a house edge cannot pay later at the center. The wheel test launches 512 seeded spins and compares the settled relative angle with the claimed pocket.

Browser checks use a local server on port 3000 and a Playwright module from `PLAYWRIGHT_MODULE` or the normal Node lookup. They use headless `/usr/bin/google-chrome` on loopback and only instrument the fetched JS for that page. `KR_OUTPUT` selects the screenshot directory.

- `node scripts/test-koi-rush.cjs`: real keys, sprite-to-coin projection, render transforms, receipt text and icons, viewport layouts, pause, sound, language, classic round trip and no ranked request.
- `KR_SPRINT_WPM=40|70|100|130|160|200 node scripts/test-koi-rush.cjs`: one fresh process per target. The automated inputs aim 2 WPM above the tier to absorb scheduling jitter; exact threshold behavior is checked separately with deterministic intervals in the engine tests.
- `node --experimental-vm-modules scripts/test-koi-pressure.cjs`: simulated 160 WPM play for 180 s then 65 s of cooldown. This is a fixed workload, not a human study or a return-rate forecast.
- `KR_REPORT=docs/koi-performance.json node scripts/test-koi-performance.cjs`: run alone. Each fresh cabinet gets the same 12 four-letter words and spaces over nine seconds, one key every 150 ms. Times cover the game callback including render submission, not GPU completion or keyboard handling.

## Measured here

- Full Node suite: 186 passed, including native subprocess checks. Focused Koi run: 30 passed. No skips.
- Opening pool: 484 live bodies with no horizontal overlap. After 12 seconds of loaded strokes all three original towers still stood. A lone tower reward fitted without needing a second paid word.
- 160 WPM stress: 480 words, peak 535 live medals and 46 pending drops; all pending queues and tower construction returned to zero. 230 pinballs launched, 141 wheel spins resolved and 93 towers built. Of 6,582 settlements, 1,803 went to the bank chute and 4,779 to the house. These are counts for that workload, not a probability claim.
- `KR_SPRINT` runs: 40, 70, 100, 130, 160 and 200 all earned their exact table award with no typos. 200 WPM showed the full receipt and check mark 140 ms after the winning key, with three of its 36 feed coins already airborne and 33 still queued.
- Headless Chrome 155, RTX 3090, 1440x900, DPR 1, 80 WPM. Frame loop ran at 60.0 fps on average for all three. Simulation includes native CPU readback; game is the frame callback including render submission.

| Cabinet | Simulation mean / p95 (ms) | Game callback mean / p95 (ms) |
| --- | ---: | ---: |
| V1 | 0.41 / 0.80 | 1.55 / 2.20 |
| Deluxe | 2.57 / 3.70 | 3.73 / 5.20 |
| Koi Rush | 4.37 / 10.10 | 4.76 / 10.50 |

- `docs/koi-captures/gameplay.mp4` is a 17-second, 510-frame capture of an actual clean 197 WPM run reaching the 100 WPM tier. The 390x844 portrait capture shows the full receipt and wheel with no horizontal overflow; these are viewport simulations, not phone measurements.

## Evidence

- [Opening](koi-captures/opening.webp), [rules](koi-captures/rules.webp), [typo and retry](koi-captures/retry.webp)
- [Rush and cabinet](koi-captures/rush.webp), [paced play](koi-captures/paced.webp), [sprint 200 receipt](koi-captures/sprint-200.webp), [portrait after clear](koi-captures/prize-portrait.webp)
- [Gameplay clip](koi-captures/gameplay.mp4), [portrait](koi-captures/portrait.webp), [short viewport](koi-captures/short.webp), [tablet](koi-captures/tablet.webp).
- [Raw performance measurements](koi-performance.json).

The browser captures are headless viewport checks, not physical-phone or human playtests. No real-money or external server was involved.

