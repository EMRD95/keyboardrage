# Lantern Festival

Open `/?pusher=4`. This is a local, unranked KeyboardRage variant. `/?pusher=3` keeps the standard Koi rules. Both use the same free PhysX discs, contact model, blade, exit sensors and typed-word projection.

## Play

Type the highlighted word, then space. Open Settings for the album. Pick a seal to spend your wish on the next gift coin, or select it again to cancel before minting. A wish changes the stamp, never where the coin lands. Complete a Voyage to recharge it; wishes do not stack.

A clean word adds 1, 2 or 3 charge according to tier. At 4 the actual word coin carries a seal. Excess charge carries over. Twelve opening medals also have seals. Center landings award the face value plus the gift. Sides and gutters lose both. Duplicates pay an extra 2. A new family adds 25; completing the album adds 100, a tower and three spins. The 12-bit album persists on this browser origin (`kr_lantern_album_v1`), along with reel settings, volumes, dark mode, high-score initials, the local top five and the keycard bitmask. The bank and pending rewards do not persist. No money or ranked score is involved.

## Lucky 7s

Toggle Auto spin and Turbo reels in Settings. Manual mode banks credits until the left cabinet is tapped. Only the center line pays. The three strips have twelve equiprobable stops each. A pair anywhere on that line gives 3 bank. Three matching symbols award one prize: 7 (50 and a tower), Clover (Koi), Cherry (six drops), BAR (tower), Bell (two balls), Diamond (20). A spin is consumed once on launch; the final stop resolves the event. Speed does not change the stops. Standard Koi still uses its own wheel.

## Controls and settings

The playfield shows only digits and simple icons: no labels or prose over the cabinet. Settings holds the original-style options: Auto spin, Turbo reels, dark mode, an SFX volume slider (0-100, stored locally), three-character high-score initials with a local submit button, and the gift album. Volume uses the existing coin-audio context for short sound effects only; there is no background music loop.

Three round icon buttons flank the cabinet. Hold freezes the common pusher blade while pressed. Tilt applies one small physical impulse to every live disc, with a 2.4 s cooldown; it never schedules a payout. Claw costs 10 bank and randomly pays common (4 drops), rare (10 drops, a Koi and a ball) or a keycard for one missing colour. Collecting red, green and blue keycards opens the vault for 100 bank, a tower and three spins. Keycards are persisted. On narrow screens the three buttons stack at the upper left.

## Voyage

| Condition in order | Reward |
| --- | --- |
| 6 clean words, not necessarily consecutive | 10 drops |
| 8 center landings in 18 seconds | 2 balls |
| 2 pinball exits in 20 seconds | 1 spin |
| All three drums stop in 24 seconds, including a miss | Family finale, wish recharge and Tide |

Finales rotate: Wind gives one tower and a Koi, Sea gives three Koi, Garden pays 30 and a Koi, Sky gives a Koi and extends Tide to 18 seconds. A stage timeout resets only the Voyage. Tide adds 1 per center landing for 12 seconds of active play. A new Voyage can start during Tide. Settings shows the latest six event receipts in its journal. A single physical settlement cannot count twice.

## Implementation and checks

`public/lantern.ts` owns collection, settings and event state. Seals share one canvas texture and the existing medal draw batch. In Festival, the rear loader checks clearance for a full tower before placing all eight courses in the same physics tick. No joints or launch velocity are applied. If the lane is occupied the credit waits. Two extra stack slots (80 instances) are reserved beyond the ordinary pool for towers and typed medals, never loose feed. Side-game clocks speed up under queue pressure without changing the table timestep.

Run `npm run build`, then `node --experimental-vm-modules --test tests/*.test.js`. For the load test use `KR_FESTIVAL=1 node --experimental-vm-modules scripts/test-koi-pressure.cjs`. For Chrome, point `KR_TEST_URL` to a loopback server and `PLAYWRIGHT_MODULE` to Playwright, then run `KR_FESTIVAL=1 node scripts/test-koi-rush.cjs`, `node scripts/test-koi-options.cjs` and `KR_FESTIVAL=1 node scripts/test-koi-performance.cjs`. Use a separate `KR_OUTPUT` directory for each screenshot run. The performance fixture is a short 80 WPM workload, not the sustained 160 WPM stress test.
