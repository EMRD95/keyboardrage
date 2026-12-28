# Coin Pusher II, active contract

This supersedes the rejected Overdrive plan. See docs/pusher-reference-behavior.md for observed Unity behavior and limitations, docs/pusher-deluxe-mechanics.md for current physical calibration. Source, WASM and renderer of the first cabinet remain hash-frozen. No commit/push/deployment without approval.

## Integration boundary

Theme coin-pusher-deluxe, label Coin Pusher II, URL ?pusher=2. Original remains ?pusher=1. Reuse existing Game/input/RAF/settings/word sprites/fonts and normal one-point score. Second profile kr_pusher_deluxe_v1 and independent FR/EN language preference, FIFO and earned admissions. Policy common1/silver3/gold3, rarity60/28/12; v1 stays common3,86/12/2,English-only. No ranked start/finish from either experiment. Preserve original-rank word bands and captured clean/NFC Unicode length before telemetry reset.

Game retains paid/claw/spin/manual/word receipts until accepted and isolates them per cabinet. Native word receipts acknowledge stats only: no invented flipper, overdrive, char-meter tower or additional rare-word prize. Control -1 breaks partial clean chain; -2 resets unearned partial state, never earned native queues. At most eight FIFO receipts per active Game frame; stop while paused/hidden/loading. Accepted C work is not re-admitted or persisted across full reload. Native board remains non-durable and wallet local/trusted.

## Physics boundary

All old PhysXPusherWorld imports keep signatures/behavior; v1 WASM still uses its14 original imports. Additive sphere and perforated roulette geometry use the same real SDK/material/CCD/resource ownership. No Unity/decompiled/game assets are used.

    px_sphere(x,y,z,radius,mass) -> actor
    px_roulette(x,y,z,radius,holes,holeRadius,holeOrbit,mass) -> actor
    px_angular_y(actor) -> velocity

Shared roulettePlateGeometry/rouletteRimGeometry export flattened XYZ convex-prism lists, lower vertices followed by corresponding upper vertices. The renderer triangulates these exact vertices, preserving shallow dish and beveled lip, not a flat substitute or hidden floor. Native hole entry determines wheel result. Three gold holes plus R/G/B; no arbitrary angle prize wheel.

The native C owns gravity/contact pegboard progression, highlighted physical BONUS sensors, five preselected motor-driven reels, short right-side claw/fixed-joint transport, payout queues, stock and collections. No ordinary per-token forward impulses, teleports or blanket wakeup. Bomb and deliberate tilt are named forces. Classify side loss before later front drift. 500 tracked items maximum,250 initial with3 real8-high towers; mechanical bodies and temporary roulette sphere separate.

The second cabinet has an actually kinematic upper shelf and one flush front face, travel1.4 rearward/return over4s, positive friction.08, fixed lower floor/backwalls. Rearward pegboard alignment is shared by physics/rendering; five native/rendered drums sit atZ-4.05. Actual SDK experiments prove gradual upper transfer, paid input support and no low rear crossings. Natural idle payouts/side losses are allowed, unlike the frozen first cabinet. Tower feed waits for support. Native cadence120Hz/max12 catchup, with deluxe-only opt-in dynamic speculative CCD, while the default/v1 world retains swept CCD. The rear casing leaves a realY.47..67 slot for the slab, lower seed starts clear of the face, and paid inlets refuse overlapping births without debiting earned Game credit. Contact tests inspect native substeps and rotated geometry, not just rendered sizes or finite poses. No statement of exact Unity cadence/amplitude calibration.

## Snapshot ABI4

C machine_state_size() returns70. TypeScript validates size and version. Float positions0–28 retain the original NativeSnapshot layout. Added positions:

    29 hopperX(last accepted input position),30 combo(stats only),31 capacitor(zero)
    32..34 reelAngleA/B/C,35 reelsQueued,36 reelsActive,37 eventCode
    38 flipperAngle(zero),39 overdriveTime(zero),40 towersBuilt,41 wordCount
    42 pointerAngle(zero),43 hopperTargetX,44 cleanWords,45 reserved
    46 poolCapacity,47 rainPending,48 jackpotMeter(reserved old position)
    49 plinkoMask,50 plinkoLastBin,51 rouletteBallActive
    52..54 rouletteBallX/Y/Z,55 wheelSector,56 plinkoActiveCount
    57 wheelSectors(6),58 plinkoBinCount(5)
    59..60 reelAngleD/E,61..62 slotD/E,63 bonusHighlight
    64..66 readerR/G/B,67 snakeJackpot,68 slotWin
    69 upperShelfZ(actual kinematic upper-floor position)

Token poses remain stride9: id,kind,XYZ,quaternionXYZW. Body kinds0normal,1silver,2gold sphere,3..5RGB,6bomb sphere,7tower,8gate. Dimensions must match actual native geometry. Runtime pose objects are pooled borrowed render-only values consumed synchronously.

## Rendering and validation

Passive PusherMachine exports ready/resize/update/dropCoin/triggerClaw/triggerSpin/triggerTilt/triggerSkillStop/wordEvent/setCounters/feedback/resetEffects/dispose. No independent controller/RAF/timers/random rewards, no iframe, no shipped debug handles. Centre actual sloped pegboard/five reels, left horizontal wheel/sphere, right articulated arm and tray. Compact on-cabinet readouts, original procedural art, local fonts, honest open deck edges. Controls and input words must remain legible desktop/portrait; contrast changes scope only to this cabinet.

Test actual C plus actual installed PhysX, not a stand-in integrator. Raycast visible openings/edges, verify active Native geometry transforms and RGB/prize roles, preserve queues on failure/retry/pause/theme switch. Mark manually placed sensor/capacity fixtures as controlled. Capture actual gameplay images, compare to original reference; passing software tests is not user taste approval or full probability/trajectory parity.
