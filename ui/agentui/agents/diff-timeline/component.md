# Diff Timeline

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched, plus dark and light screenshot pairs of the finished state. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Diff Timeline now looks frame-identical to the original in dark mode. The final average diff over 150 matched frames is **0.33** (max 1.09).

The frames above ~0.6 are the moments a new row or bar piece comes in. At 18× playback, one 100 ms frame covers about 1.8 s of the run, so the two recordings catch these entrances at slightly different points.

The finished state differs by 0.44 on the card in dark mode and 0.44 in light mode. What remains is sub-pixel text antialiasing. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/diff-timeline/`):

- **Card**
  - The corners went from 14px to 10px.
  - The ring is now the original's 0.5px hairline plus a small drop shadow (dark and light values).
  - All text uses tabular figures. This made "· PR #214" 3px wider, as in the original.
- **Colours:** the original uses ink at fixed alphas, not zinc tokens. These are now component-scoped variables built on `--ui-text-highlighted`:
  - text at 90% (88% in light)
  - muted text at 46% / 45%
  - folders and axis labels at 30%
  - grid lines at 14% / 8%
  - the baseline and live cursor at 20% / 13%

  The line, badge, count, bar, file-icon and agent-mark colours now match per mode. Before, the mark used the primary colour, and the bar and badge colours were opaque mixes.
- **Header**
  - The gap is now 10px.
  - The mark sits in a 16×32 slot, so its squares start 2px lower.
  - The status line lost its 1px top margin.
  - The badges are 20px tall, and "across" has a 2px margin.
  - The live status now reads "Editing" in muted text, the folder faint and the file name bright. Before the first edit it says "Waiting for the first edit…".
- **Chart**
  - The plot area is now 40px from the left, 156px tall, and starts 22px under the header.
  - The baseline sits half a pixel inside the plot.
  - The x labels are centred 14px under the baseline.
  - The lines are 1.5px wide.
  - The area gradients fade to 0, starting at 22% (add) and 18% (remove).
  - The cumulative curves are now a polyline sampled every 2px up to the cursor, instead of cubic segments behind a clip path.
  - Each edit eases in over 7.2 s with a smoothstep. This matches the original's path within 0.0 px over the whole run.
  - The head dots are 6px (5px for net) with a 1.5px ring in the card colour.
  - In live mode a 14px glow pulses on the add and remove dots, and the breathing halo is gone.
  - The live cursor is dashed 2 3.
- **Agent mark**
  - It was dimmed to 35% by a class-name clash with the chart's tick circles. I fixed that.
  - The twinkle now goes from 0.2 up to 1.
  - The switch back to the pattern is staggered in the same wave as the twinkle.
- **File list**
  - It starts 2px under the chart.
  - Rows use a 16px / 0.9fr / 1fr / 57.4px grid with an 8px gap.
  - The file icon is redrawn as a 12-unit glyph with a 45% body.
  - The bar is 6px tall and its width is set by the file's share of the largest file.
  - Pieces grow from 0 (flex) and fade in while the bar widens. The bar itself scales in from the left over 700ms.
  - The binary dot is 6px.
  - Zero counts are faint.
  - The highlight on the row being edited is a 4% / 3% ink wash, outside the list. It slides with a 420ms transform and fades in on first show.
  - Rows rise with a 3px blur.
- **Legend:** 6px gaps, 12×2 swatches, and a 1px dashed net key. The net value is bright and medium weight.
- **Demo**
  - It now uses the original's run: the edit times (6 s … 3:32), the line counts and the diff lines.
  - It shows "Waiting" for 0.9 s, jumps to the first edit, plays at 18× and holds "Done" for 4.5 s. Then it loops, without a Replay button.
- **Popover:** it now has the original's 10px radius, dark surface, shadow and scale-in. It shows the running totals ("Added 104 +44") and "Binary file changed" for binary edits.

## Open points

- The hover popover was checked only against the original's text, not frame by frame. Its layout and row spacing are my own.
- The original swaps count digits through a hidden duplicate span, probably a rolling-number effect. I didn't build it: in the recordings, the numbers just change.
- The glow keyframes are a fit from a few samples: scale 0.5→1.3, opacity 0.32→0. The twinkle phase at the start of live mode is a guess.
- In both recordings the screencast stops updating at the end of the run, so the "Done" state was compared with screenshots instead.
- Narrow containers (the `@container` rules for short counts and hidden folders) and the light-mode animation were not compared.
