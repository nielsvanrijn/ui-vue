# Fan-out Grid

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Fan-out Grid now looks frame-identical to the original in dark mode, and the light-mode pair matches too.

- **Average diff on the docs page as it is:** **0.65** over 150 matched frames (max 0.82).
- **What causes most of that:** the docs stage blurs the cells by a fraction of a pixel (see Open points).
- **With that blur removed in the recorder:** average **0.25** (max 0.46). A still of the finished state drops from 0.94 to 0.06.
- **What's left:** frames caught a tick apart, such as one more cell done or the shine at a slightly different spot.
- **Light mode:** 0.20 on the finished state.
- `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/fan-out-grid/`):

- **Demo run:** the original plays the same scripted run every loop, in 100 ms ticks.
  - **Sequence:** 16 workers, retries that stay "retrying" until they finish, and three failures at about 6.5 s, 14 s and 19.5 s. It ends with "Finished in 22s". About 1.8 s later Retry runs the three failed tasks, giving "Finished in 26s". The loop restarts at 30.3 s.
  - **Before:** ours ran its own random plan, which went running → retrying → running and took about 32 s per loop.
  - **Now:** the demo replays the timings measured on the live page tick for tick, plus the total spend per tick, so header numbers, legend counts and cell states match.
  - **Fresh grid on each loop:** the grid is remounted with a new key every loop, so the cells animate in again, like the original.
- **"Time left":** the estimate is now (queued + active) × average task time ÷ workers. That matches the original's text on all but two of 220 sampled ticks. The old formula was off by 1–2 s most of the time.
- **Cell motion:**
  - **Entrance:** each cell scales in from 0.6 with opacity 0, over 420 ms with a 2 ms stagger per cell. This now applies to every cell, not only on first mount.
  - **Pop on done/failed:** 0.7 → 1.18 → 1, with the original's easing.
  - **Retrying breathe:** opacity 0.55 ↔ 1, alternating, 1.1 s.
  - **Transitions:** background 360 ms, shadow 200 ms, opacity 220 ms, transform 160 ms.
- **Running shine:**
  - **Before:** a translated stripe at 100°.
  - **Now:** a 110° gradient at 300% size that slides from 100% to -50% over 1.3 s, linear, at 75% opacity.
  - **Phase:** offset per cell by 97 ms × index.
  - **Strength:** white at 0.3 in dark, 0.85 in light.
- **Header mark:** now drawn in full `#4fb0fe` instead of 85%, with the original's geometry: 3.6px squares at y 1.6 / 6.2 / 10.8, and a straight stem with rounded branches.
- **Header:** "Finished in …" turns green, using the done colour.
- **Footer:**
  - **"Retry failed":** fades and rises 2px in over 260 ms when it appears, and has a 160 ms background transition.
  - **Legend keys:** transition background, colour and opacity.
  - **Retry icon:** now `i-lucide-rotate-cw`.
- **Light colours:** queued cells are at 0.035, and the failed text is at 0.855 alpha.

Layout, sizes, fonts and the dark-mode colours were already identical: every measured box and computed colour matches.

## Open points

- **Docs stage blur:** the stage snaps the demo with `translate: -0.1875px`. Chrome pixel-snaps the cells first and then shifts them, so every cell edge, the panel edge and the text render a fraction of a pixel soft. That is about two thirds of the remaining diff. The fix is a layout-based snap, such as a negative margin, instead of `translate`, in the docs page (`app/`), which is outside this folder. With it, still frames are near pixel-identical.
- **Retry icon:** the original's icon is its own glyph: a 10-unit circle with only a short vertical tick as the arrow. `i-lucide-rotate-cw` has a fuller arrowhead, so a few pixels differ at 13px.
- **Spend per task:** the original's cost per task isn't observable on the page. Only the total is. The demo shares the measured total over tasks by work done, so tooltip costs per task are plausible but not the original's.
- **Not checked:**
  - tooltip (hover and keyboard)
  - legend filter states
  - the compact layout under 520px

  The original's demo doesn't show any of them by itself.
