# Model Fit

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both cards, split into frames at 10 fps and matched frame by frame, plus static screenshot pairs in dark and light mode. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Model Fit now looks frame-identical to the original in dark mode. The final average diff over 150 matched frames is **0.27** (max 1.21). Every frame above about 0.7 is a mid-transition frame where the two recordings caught different moments of the 0.56 s bar and number tween. Settled static pairs come out at **0.06** in dark and **0.07** in light. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/data-display/model-fit/`):

- **Card:** the corners went from 18px to 14px. The `ring` border is replaced with the original's hairline shadow (0.5px plus a soft drop). In dark mode the background is `#1c1c1e`.
- **Colours:** the original uses white/black at fixed alphas, not our zinc tokens. I added component-scoped CSS variables with light and dark values for:
  - title and numbers: `#fff`
  - body text: 90% white
  - muted text: 46% white
  - fills: 6%
  - the track: 5%
  - unlit signal bars: 14%
  - the marker: 38%
  - the level colours, e.g. `#7dcf9f`, `#0190fe`, `#e6c24d` and `#ff6b5f` in dark
- **Type:** Inter with tabular numbers throughout. The numbers are weight 500, followed by a muted, weight-400 " / 28 GB".
- **Header:**
  - The gap is 10px, and the tile is 30px with 8px corners and a 16px logo at 90% white.
  - The segmented control has 2px padding, 2px gaps, 8px outer and 6px button corners, and buttons 24px tall with a 34px minimum width and 7px side padding.
  - Ours used `flex-1`, which made every option wider and pushed the control 14px left.
  - The selected option uses the card fill plus the hairline shadow.
- **Rows:** the grid starts 28px below the header, with 28px column and 18px row gaps. Each row is 22px tall, and the bar sits 8px below it.
  - The signal bars are 2.5px wide with 1.5px gaps, 3.6 to 9px tall, 0.75px radius and 1px padding.
- **Bars:** the track is now 6px high with 3px corners. The two stacked spans (solid plus a pale "over" span) became one bar:
  - A model that fits has a solid `background-color`, which cross-fades over 0.3s when its level changes.
  - A model that doesn't fit gets a gradient instead: solid up to the free memory, then the same colour at 40%. Its fill colour fades out underneath, so a bar that comes back to fitting briefly shows faint, like in the original.
  - Bars past the scale lose their right-hand corners and fade out over the last 24px.
  - The free-memory marker is a 1px dashed line at 62%, reaching 3px above and below the track.
- **Footer:** 28px below the grid, 38px tall, 8px corners, 12px side padding. The icons are 15px and muted, with 8px and 6px gaps to their text. The count is 90% white and "28 GB free" is muted.
- **Motion:**
  - The entrance is now 0.48s `cubic-bezier(0.32, 0.72, 0.24, 1)` and rises 4px. The header comes first, the rows follow 60ms apart, and the footer comes last.
  - The bars grow in with a 0.9s clip-path reveal, staggered from 120ms.
  - Width changes run 0.56s on the same curve. The numbers tween with the same bezier and duration, so they land together with the bars.
- **Logos and demo:**
  - Mistral now uses `i-selfhst-mistral-ai`.
  - Gemma, Meta, Qwen and DeepSeek have the original's colours.
  - The footer uses `i-lucide-layers` and `i-lucide-memory-stick`.
  - The demo now changes quantization every 2.6s in the original's order: Q4 → Q8 → F16 → Q8.

## Open points

- The two footer icons in the original are custom 16px glyphs. The Lucide icons have the same stroke weight but slightly different shapes, and they are the largest remaining static difference.
- The original's Gemini star has a slight purple-to-blue gradient. Ours is a single blue (`#1c6aff`).
- The Q5 sizes (5.7 bits per weight) are a guess, because the original's demo never selects Q5.
- The mount animation (bars growing in, numbers counting up) was checked through computed keyframes and timings only. The recordings start after load, so it wasn't compared frame by frame.
- The narrow-container layouts (one column under 420px, wrapped header under 340px) are ours. They were not compared, since the original preview only shows the wide layout.
