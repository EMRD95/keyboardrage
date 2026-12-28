# Arcade, local test mode

## Try it

Open http://localhost:3000/?arcade=1 and hard-refresh with Ctrl+Shift+R.

Alternatively select Settings → Mode → Arcade · Test. The URL opt-in does not overwrite the saved classic mode. Themes, fonts, word lists and normal input handling are preserved.

Nothing is pushed or deployed by this experiment. Arcade points are local only: no ranked session, no score publication, no classic game-over redirect. Personal bests are stored separately per language, WPM, frequency, grammar, numbers, diacritics and semantic-mode setting.

## Rules

- Finish words normally. Base reward is 10 points.
- Clean-word combo: x2 from five clean words, x3 from ten. A typo breaks the combo and removes 15 heat, never previously earned points.
- Each clean word adds 10 heat. Golden rare words occur with 15% probability, award 50 additional points when completed cleanly, and add 20 additional heat.
- At 100 heat, Fever lasts eight seconds of active gameplay and adds an x3 multiplier, up to x9 with the highest combo multiplier. It cannot retrigger or extend itself while active.
- Every clean word contributes its actual symbol to three small slots. Bolt, star and gem each have equal probability. A triple awards 100 bonus points and 25 heat, a pair 20 points and 10 heat, a mixed row 5 points. No fake spins or near-miss manipulation.
- Pausing freezes Fever. Hiding the page pauses Arcade automatically; resume with Tab.
- Optional synthesized audio is off by default. No downloaded audio, new fonts or artwork are required.
- At game over, an in-place summary offers replay or return to classic play. The local best is for the current settings, not a public leaderboard.

## Implementation boundaries

`public/arcade-engine.ts` owns scoring and active-time state without DOM or wall-clock timers.

`public/arcade-ui.ts` and `public/arcade.css` own the compact HUD, real symbol row, bounded reward popups, optional audio, rules and local summary.

`public/game.ts` opts into the engine only for Arcade. Classic scoring remains one point per validated word. Arcade exits before classic score persistence or `/game/finish` publication. Late classic session responses are ignored after a mode change/restart.

## Verification commands

    npm run build
    node --test tests/*.test.js

Optional local-only browser integration test, with Playwright installed separately:

    NODE_PATH=/path/to/playwright/node_modules node scripts/test-arcade-browser.cjs

The browser test instruments only its fetched copy of the game module, never ships a debug API, and refuses production URLs. It uses controlled word-symbol fixtures to exercise matching, rarity, combos, Fever, pause, typo, sound, summary, replay, mobile layout and classic-score isolation. Fixture-created rewards are test inputs, not evidence of naturally occurring random odds; distribution rules are covered separately in engine unit tests.
