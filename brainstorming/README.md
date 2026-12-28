# KeyboardRage brand/assets brainstorm

Created as a non-production exploration. Nothing in the app was changed and nothing was pushed.

## Quick critique of the current branding

- `logo.png` has a nice dark keyboard-key atmosphere, and the red cursor/underscore is worth keeping.
- The current serif title feels more like a poster than an arcade typing game: traditional, but too quiet and not very competitive.
- The red `arcade_typing_game_` line gives personality, but the raw typewriter treatment feels detached from the Three.js / galaxy / modern UI direction.
- The in-game upper-left `KR` square currently uses a bright theme gradient. On rainbow/kaleidoscopic themes it becomes candy-like and fights the game; it does not carry a brand identity.

## Proposed direction: Neo-scriptorium arcade

A mix of modernity and tradition without going medieval cosplay:

- Traditional: serif display shapes, keycap relief, crest/seal geometry, manuscript-red accent, ivory-on-ink contrast.
- Modern: hard-edged monogram, restrained glow, high-contrast black surfaces, one or two accent colors only, clean Inter-compatible UI snippets.
- Retain: the red typing cursor/underscore and dark falling-key atmosphere.
- Drop: rainbow gradients for brand marks. Let themes be colorful; the brand should be stable.

## Files

- `01-keycap-crest-og-card.svg` — social/hero card direction, modern keycap + traditional crest composition.
- `02-kr-monogram-brandmark.svg` — compact replacement idea for the ugly rainbowish upper-left `KR` mark.
- `03-wordmark-modern-tradition.svg` — horizontal wordmark / header lockup.
- `04-favicon-mask.svg` — simple one-color mask/favicon candidate.
- `05-score-seal-badge.svg` — achievement/score badge direction: wax seal + key switch + falling word.
- `brand-asset-board.html` — open this for a side-by-side contact sheet.
- `site-header-brandmark-mockup.html` — mockup focused on replacing `.brand-mark` in the current topbar.
- `brand-tokens.css` — palette and CSS variables only; not wired into production.
- `brandmark-dropin-snippet.css` — possible CSS drop-in approach if you later choose concept 02.

## My strongest recommendation

Use concept 02 for the upper-left mark and concept 03 for the larger wordmark/social header. Concept 01 is useful for Open Graph/Twitter cards or a landing/README image. Concept 05 could become a score/achievement badge style later.

## Production notes if one direction is selected

- Convert text to paths for final SVG/PNG exports so the wordmark is stable across OS/browser font differences.
- Export at minimum: favicon SVG, 512x512 app icon, 1200x630 OG image, dark/light transparent wordmark.
- Keep the app header mark non-rainbow even when the game theme is rainbow. Use theme colors for glow only, not for the core logo fill.
