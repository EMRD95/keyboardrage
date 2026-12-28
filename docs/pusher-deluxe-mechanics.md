# Coin Pusher II, active native mechanics

The former Overdrive mechanisms were rejected. Current guide: `coin-pusher-overdrive.md`. Reference observations and their limits: `pusher-reference-behavior.md`. The implementation is independent C/TypeScript/procedural artwork using licensed PhysX, not copied Unity/game code or extracted assets.

## Flow

Paid normal drop -> sloping physical peg field -> timed BONUS lane -> upper stock -> lower stock -> first unsupported-edge classification -> true front collection. Word receipts never themselves mint bonus towers, run a flipper or change motor speed. Game owns explicit one-common/three-silver/three-gold admissions; C owns accepted mechanical work. Full-cap or occupied-inlet spawn failure retains pending credit. Paid births check current native body positions; no coin is inserted into an existing coin and expelled by solver correction.

Main lower deck half[2.85,.13,3.255]at[0,-.13,-.105]; upper deck half[2.85,.08,2.355]at[0,.57,-1.005]. The upper floor itself is kinematic, moving1.4 units rearward and back in4 seconds at constantY.57, with unchanged positive .08 friction. Its flush front face spansY0..65 and travels with it; the lower floor is fixed. Snapshot upperShelfZ drives both rendered pieces. This replaces the v1-derived fixed-floor/two-detached-face approximation, without claiming the original amplitude/cadence or trajectories are calibrated exactly.

Peg field root[0,3.15,-2.50], rotationX.86, half[2.75,.055,1.90]. Cover offset.23 along the same normal. Seven staggered9/8 peg rows, radius.045,length.12, rowpitch.45,columnpitch.54. Paid coins start at localZ-1.72,normaloffset.10,randomX±2.2,zero initial horizontal velocity. The entire field was moved1.4 rearward so its outlet overlaps the moving shelf rather than bypassing it. Gravity/contact produces transfer; no scripted per-token forward impulses. One BONUS sensor event is recorded belowY1.65.

BONUS sweeps0/1/2/3/4/3/2/1 at.4 active seconds per position. Only the currently highlighted physical lane acquires its letter. Five bits queue the fruit machine on the next tick and reset. Neither generic front-collection counts nor word milestones start reels.

Five actual X-axis drums, radius.24,width.36, centersx[-1.26,-.63,0,.63,1.26],y5.05,z-4.05. TranslationXYZ/angularYZ locked. Results are chosen before motion; independent angular-motor schedules settle on the selected quarters, with no pose writes after mounting. Adaptation symbolsR/G/B/7 and calibrated wins9/15/30 for3/4/5 matching symbols. Original fruit symbol/payout probabilities remain unverified. Wins enter as physical tokens.

## Contact integration

Only this cabinet uses120Hz native controller/PhysX steps, maximum12 catch-up steps per .1s input. Its runtime explicitly creates a world with dynamicCCD=speculative; the default shared-world profile remains swept CCD for cabinet1. Kinematics remain speculative and the custom roulette actor retains swept CCD. Raising solver iterations or using240Hz alone did not fix the multi-seed defect; hybrid CCD was tested and rejected here. Friction stays.08, rest offsets0, no extra transport impulses or corrective teleports.

The rear casing has upper[6.1,.68,.24]at[0,1.01,-3.48] and lower[6.1,.52,.24]at[0,.21,-3.48], leavingY.47..67 clearance for the slabY.49..65. Lower seed startsZ1.52 with staggered rowpitch.29, clear of the initial front face.

Contact regression uses SDK poses and exact rotated20-gon prism SAT, not AABB overlap alone. Four seeds exercise7200 native steps each over60s with paid input; every native step is checked for penetration greater than.015 world units. This is bounded evidence, not zero-overlap or global-physics certification. See shelf-physics-verification.json; prior reference-verification.json is historical.

## Ball wheel and claw

Left wheel[-4.2,1.05,.25], radius1.15,six holesradius.24,orbit.73,mass1.2,freeY rotation mask47. The same prism vertices feed native collision cooking and rendering: a real annular dish .20*abs(radialDistance-.73),thickness.10,beveled retaining lipheight.40. Sphere radius.13,mass.04 starts atY2. An actual hole is measured in wheel-local coordinates atY1.05, the wheel stops, and result resolves after the sphere continues belowY.70. No forced fall, post-release pose writes, hidden floor or late-angle prize selection. A60-second no-payout timeout cleans up failed captures; valid captures may take much longer than five seconds. Even sectors are gold, odd onesR/G/B. Gold queues50 tower coins and adds50 to snake jackpot; color queues10+5*readerProgress.

Right tray floor[4.2,.95,-.65],half[1.15,.1,.85], wallsx3.05/5.35,z-1.50/.20,y1.30,halfheight.25. Nine real prizes stay supported until a real fixed joint carries one. Home[4.2,3.8,-.65], lowerheadY1.48, gripabout.67s, releaseabout1.25s, cycleabout2s. The independent version picks an existing prize; original Unity creates selected cargo during its arm animation. A two-link rendered arm follows the actual native head rather than an overhead scaffold.

## Stock and other prizes

Maximum500 tracked tokens/prizes, excluding mechanical parts and temporary roulette sphere. Initial250=136 upper+105 lower+9 bay, including three eight-high independent coin towers. Small deterministic position variation and physical yaw vary the stock. No first-frame dump; natural idle transfer and front/side exits are allowed in this reference-style variant. Tower payouts wait until the shelf supports their feed point.

Normal/silver radius.15,height.055,mass.012. Main-bed gold sphere radius.15,mass.04; bomb sphere radius.20,mass.04. RGB half-box[.16,.10,.16],mass.05; tower/shield half-box[.18,.13,.18],mass.07. No ordinary forward impulses or blanket wakeups. Named bomb and manual tilt remain actual impulses.

First side exit never later becomes a front win. True front exit requiresz>3.15,xwithin±2.85,theny<-.32. Receipts drain once into the local Game wallet. Collected gold balls queue free spins. Seven silver pay the snake jackpot, reset to12; wheel gold adds50. RGB readers and safe mask advance on key collection; completing the simple mask queues36 coins. Tower/shield prizes retain the fifteen-coin/twelve-second side-gate calibration. These safe/gate settings are not an exhaustive replication of Unity's multi-column safe/barrier sequence.

## ABI and tests

ABI4,70floats, `machine_state_size()` must match the TypeScript reader length. First49positions remain compatible, removedflipper/overdrive slots stayzero.49–58:plinkoMask,lastLane,sphereActive/XYZ,wheelSector,activePlinkoCount,wheelSectorCount,binCount.59–68:reelAngleD/E,slotD/E,bonusHighlight,readerR/G/B,snakeJackpot,slotWin.69:upperShelfZ. Poses use stride9:id,kind,XYZ,quaternionXYZW.

Actual C/PhysX regressions: `pusher-reference-behavior.test.js`, `pusher-deluxe-native-integration.test.js`. SDK roulette tests cover48 seeded moving-wheel ball captures and failure-injected ownership. Three/Raycaster checks reject closed visual holes and false blocking rails. Controlled sensor/collector/capacity fixtures do not establish natural gain rates, and passing tests do not establish user design approval.
