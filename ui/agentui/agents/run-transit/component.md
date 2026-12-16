# Run Transit

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of the original and a 20 s recording of ours, split into frames at 10 fps and matched, plus a light-mode screenshot pair in the done state. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Run Transit now looks frame-identical to the original in dark mode. Final average diff over 150 matched frames is **0.14–0.19**, depending on the run (max 0.47–0.69). It started at 0.73. Still frames in the done state score 0.04. The light-mode done pair scores **0.04**. `pnpm typecheck` passes with 0 errors.

The highest frames are mid-run ones. There the bar width and the sweep's position never line up exactly between two recordings, so the nearest frame of ours is a step ahead or behind. The layout in those frames matches.

**What differed and what I changed** (all in `ui/agentui/agents/run-transit/`):

- **Header:** the padding changed from 10/8px to 12/10px. The route icon is redrawn to the original's geometry: circles at 3.5/12.5 and a path that starts and ends next to them. The Open button now has 10px start padding. Its arrow is a 24-unit arrow (line from 4 to 20, a 5-unit head) that slides 2px on hover. The button's light hover is `#f5f5f5`.
- **Route row:**
  - **Spacing:** names and route now have a 14px gap between them, as well as the route's own 14px padding. The connector line had been 25px too long on each side.
  - **Names:** they get −0.2px letter spacing.
  - **Pill text:** it is 88% black in light mode and 90% white in dark. It used to be 88% for both.
- **Bar fill:**
  - **Gradient:** it now sits on the fill itself, with `background-size` set to 100 / progress % (at least 5%). Ours used a full-track-wide gradient inside the fill. Now, while the width glides to a new value, the gradient stretches with it the way the original's does.
  - **Sweep:** it is a 220%-wide background on the fill's `::before`, moving from 120% to −120% in 2.2s, linear. It used to be a translated half-width element.
- **Head glow:** it now pulses between opacity 0.4 / scale 0.85 and 1 / 1.1 over 1.6s. It used to dip to 0.35 / 0.8.
- **Pixel mark:**
  - **Squares and gap:** squares are 2.5px with a 1px gap, centred in a 12px box. They used to be 3px squares with a 1.5px gap.
  - **Twinkle:** the diagonal twinkle steps by 120ms, not 140ms. The pattern for `migrator` already matched.
- **Demo:**
  - **Updates:** progress now ticks every 200ms along a slightly accelerating curve, measured from the original, so 1% → 100% takes about 13.6s.
  - **Hold:** it holds "Done · 14m 06s" for 3.6s, then restarts at 1%.
  - **Before:** it used to be linear, ticking every 300ms over 14s, with a 3.3s hold.

## Open points

- The focus ring uses `--ui-primary`, which follows the theme. The original uses its own blue: `rgba(77,141,255,.8)` in dark mode and `rgba(0,96,226,.7)` in light mode. The ring isn't in the demo frames.
- The paused and failed states aren't in the original's demo, so they weren't compared:
  - paused desaturates the fill
  - failed uses a pink gradient
- The demo's curve is a fit to sampled values (0.01 + 0.0585·t + 0.00103·t²), not the original's exact formula.
- The narrow layout (container under 360px) wasn't checked against the original.
