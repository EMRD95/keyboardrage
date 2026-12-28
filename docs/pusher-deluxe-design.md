# Coin Pusher II, current visual contract

This replaces the early renderer handoff, not the first cabinet. Geometry is independently authored, with the observed Unity arrangement as reference: central sloping pegboard, five drums, left horizontal six-hole wheel, right automatic articulated claw and two-tier coin bed. No extracted game meshes, textures, fonts or code are shipped.

## Physical correspondence

All sizes below are full dimensions, world units.

- Fixed lower deck [5.7,.26,6.51] at[0,-.13,-.105]. Kinematic upper shelf[5.7,.16,4.71] atY.57, Z from upperShelfZ, initially-1.005. A flush front[5.7,.65,.12],Y.325,Z=upperShelfZ+2.295 moves with it. Travel1.4 rearward/return over4s; there is no second detached upper wall. Friction stays positive.08 in actual PhysX.
- Upper sidewalls[.24,1,3.3] at[±2.98,.95,-1.85], rear casing upper[6.1,.68,.24]at[0,1.01,-3.48] and lower[6.1,.52,.24]at[0,.21,-3.48], with a real clearance slotY.47..67. Lower front/side edges remain visibly open. Retractable side gates only show when their real bodies are raised. Decorative base shells terminate below the play surface.
- Pegboard root[0,3.15,-2.50],rotationX.86; physical surface[5.5,.11,3.8],seven staggered9/8 rows, pegs radius.045,length.12,pitch.45/.54,normaloffset.115. Cover normaloffset.23. Both native and rendered field were shifted1.4 rearward to feed the moving shelf. BONUS lamps show acquired bits and the active sweeping lane.
- Five native/rendered drums atX[-1.26,-.63,0,.63,1.26],Y5.05,Z-4.05,radius.24,width.36. R/G/B/7 faces follow all five native angles. Results are preselected then physically motor-stopped; these symbols/payouts remain independent calibration, not certified original fruit tables.
- Left roulette center[-4.2,1.05,.25],radius1.15,six holesradius.24/orbit.73. Renderer and native hulls use the exact shared roulettePlateGeometry/rouletteRimGeometry XYZ prisms, including dish, cap triangulation and bevel. No flat Shape substitute, solid disk or hidden collision floor. Native sphere radius.13, actual snapshot position/visibility. Gold/R/G/B sectors rotate with the physical wheel.
- Right tray floor[2.3,.2,1.7]at[4.2,.95,-.65],four actual walls and nine actual prizes. Claw head follows native XYZ/grip, home[4.2,3.8,-.65]; two-link visual arm with2.9-unit segments follows that head. Base[4.2,2.3,.65],bend direction projected upward, pedestal outside the tray prize path. No overhead gantry or independent crane controller. Tests cover elbow bounds during all nine pickup poses.

## Art and words

Molded ivory/graphite shells, neutral-lit aluminium, closed gold cylinders with original K face stamps, local fonts and restrained KeyboardRage red accents. No factory serial branding, invented milestones, flipper or telemetry footer. Ordinary coin radius.15,height.055; RGB boxes.32×.20×.32; large prizes.36×.26×.36. Gold/bomb are actual spheres, radii.15/.20. Instanced body/detail batches use native IDs and exact XYZ/quaternion, maximum500 tracked poses. Initial towers are native, not static decorative stacks.

Existing word sprites and input stay owned by Game. Only this cabinet adds a dark outline to white Roboto words for the light board; other themes/fonts remain unchanged. No alternate keyboard, controller, split panel or iframe.

## Readouts and lifecycle

Wallet and NORMAL +1/WORD sit on the front lip, GOLD /3 beside the wheel, SILVER /3 on the front of the right pod. The silver readout is ahead of the pedestal, with a raycast test proving it is not obscured. Counter textures are copied/dirty-checked, never redrawn each physics tick. Portrait fits the entire cabinet but its small readouts remain a human-legibility limitation, not an automatically approved design.

Passive ready/resize/update/admission/control/feedback/counter/reset/dispose API is retained. No private RAF/timers, network/RNG, production debug handle or renderer payouts. Reduced motion changes feedback, not physical poses. Failure keeps an explanatory canvas/retry, late runtimes are disposed and resource teardown is exactly-once.

## Evidence and limits

The current snapshot is ABI4,70 floats, including appended upperShelfZ. Tests exercise real C/PhysX flow and Three geometry/raycasts separately. Browser QA exercises actual typing, French accents/English, pause, retry and machine isolation; instrumentation only intercepts test-fetched modules. Current physics proof is shelf-physics-verification.json; reference-verification.json describes the earlier revision and is historical. Captures remain in reference-captures/.

Moving-floor sequence is now physical rather than cosmetic. Original travel/cadence, exact probabilities/payout tables, full safe behavior and user taste approval remain unverified. A local wallet is not secure accounting; physical board and accepted work are not durable across reload. No desktop benchmark guarantees mobile FPS. No commit, push or deployment is authorized by a passing review.
