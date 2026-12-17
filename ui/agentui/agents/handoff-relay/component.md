# Handoff Relay

Comparison with the original, built from the public docs and the live demo.
Method: I recorded both versions for 15 s in dark mode, split the recordings into frames and matched each original frame to its closest frame of ours. I also took light-mode screenshot pairs. Diffs are the mean grey difference on a 0–255 scale.

## Comparison report

Handoff Relay now matches the original frame for frame in dark mode, and the light-mode pairs (mid-run and finished) match too. The final average diff over 150 matched frames is **0.34**: median 0.13, max 1.86. Still frames are at 0.1–0.2. Every frame above about 0.6 falls on the ~200 ms after a log step, while the log glides to the new row. There, the two 10 fps recordings caught the glide at different moments. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/handoff-relay/`):

- **Agent marks:**
  - The original gives each demo agent a fixed 3×3 pattern. Agents now take an optional `mark` (nine 0/1 digits), and the demo passes the original's four patterns.
  - The squares were 4 px with 2 px gaps. They are now 3 px with 1.5 px gaps at 16 px, and 2.5 px with 1 px gaps at 12 px. They sit centred in their box with 0.75 px corners.
- **Dark colours:**
  - Card `#1c1c1f`. Tiles and log logo tiles now use the card colour instead of lighter greys.
  - Ring `rgb(255 255 255 / .1)`; dimmed text `.45`; arrows, dots and idle marks `.28`.
  - Agent colours: blue `rgb(77 141 255 / .85)`, purple `#b77cf5`, orange `#f28a2e`, green `#5fc88a` (green is the same in light).
- **Lane:**
  - The track is 1.5 px tall at 18.25 px, in `.16` white in dark.
  - The fill grows with `scaleX` over 700 ms instead of animating its width. In dark it is `rgb(1 144 254 / .7)`.
  - On a handoff a spark bursts across in 700 ms. After that, each filled line loops a spark every 3.4 s, with start delays of 0.9 s, 2.2 s and 3.5 s. It keeps going after the run ends, as in the original.
- **Motion:**
  - The tile that takes the baton now pops (scale 1.12 over 520 ms) instead of bouncing.
  - The name shimmer runs at 1.1 s over a 250 % gradient.
  - Log rows and the footer text rise 4 px over 220 ms. The footer re-rises on every handoff and at the end.
  - Status badges pop in from 0.8.
  - The log glides to the newest row in 200 ms. It now scrolls to a target computed from the row count: a row still rising made `scrollHeight` 4 px too tall and left the log over-scrolled.
- **Log rows:**
  - Quiet steps use the faint grey instead of the agent colour at 45 %.
  - The time column is 34 px wide and right-aligned.
  - The arrow has 5 px margins. Notes follow after a plain space.
- **Status badge:** 11/18 px, weight 500, 5 px corners and 6 px padding. Its colours are `#5fc88a` on `rgb(125 207 159 / .22)` in dark, and `rgb(0 125 46 / .88)` on `rgb(95 200 138 / .2)` in light.
- **Footer:**
  - While running, it shows the mark, then "Name · doing" as one inline run. The dot has 0.28 em padding.
  - When finished, it shows the badge, then "in 10.5s · 3 handoffs" with tabular figures.
  - The separate restart button is hidden once the run is finished, so only Replay shows.
  - Pause is drawn as two solid bars: the original fills the Hugeicons pause glyph, and the Iconify version is an outline.
- **Logos:**
  - Intercom is a blue tile with a white glyph. The event can now set `logoBg` (a CSS background for the tile) and `logoSize`. The demo uses `i-simple-icons-intercom` at 13.1 px over a 10.4 px white square.
  - Drive is `i-simple-icons-googledrive` in `#1fa463`.
- **Demo costs:** the per-step costs now follow the original's running total ($0.05, $0.09, $0.13 … $0.37).

## Open points

- The restart and Replay icons are lucide's `rotate-ccw`. The original's arrow is a small tick at the top left with a slightly thinner (1.8) stroke.
- The pause bars are drawn in CSS, not with an Iconify icon.
- Resume now uses the original's `i-hugeicons-play` (checked by pausing the original).
- The log glide is an ease-out over 200 ms. The original's glide overshoots by about 1 px before it settles. I didn't copy that.
- I didn't compare hover and focus states, the agent popover card, the paused state or the failed state. The original's demo never shows them.
- `logoBg` and `logoSize` exist mainly for the Intercom tile. A `logo` slot might be the cleaner place for such cases.
