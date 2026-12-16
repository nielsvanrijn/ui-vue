# Rewind Branches

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of the original and a 22 s one of ours (one full loop), split into frames at 10 fps and matched; a light-mode screenshot pair in the end state. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Rewind Branches now looks frame-identical to the original in dark mode, and the light-mode static pair matches too. Final average diff over 150 matched frames is **0.79** (max 1.10), down from 1.75. The frames above ~1.0 are rewind sweeps, where the moving playhead sits at a slightly different spot in each recording. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/rewind-branches/`):

- **Playhead:** ours took the colour of the running attempt. The original always uses a fixed blue: line `rgb(79 176 254 / 0.45)`, a "now" chip in `#4fb0fe` on a 14% tint (light: `#0070d6` on `rgb(1 144 254 / 0.1)`). The chip now has 5px side padding.
- **Rewinding:** the warn colour is now `rgb(242 193 78)` with a 14% tint, and the line is at 60% opacity (light: `rgb(194 124 0)` on `rgb(232 176 0 / 0.14)`). The status icon and the playhead chip icon are now the history icon spinning backwards, not a static rotate icon.
- **Status spinner:** now a 9px ring with a 1px border: a blue top segment over a 22% blue track, turning in 0.8s. Before, it was a 10px grey ring with a gap.
- **Icons:** the header history icon is drawn at 13.5px inside its 16px box, so the clock matches the original's smaller one.
- **Time axis:** tick labels are now centred on their grid lines; only 0:00 stays left-aligned.
- **Checkpoint label** ("Migration written", "Backfill added"): 10.5px instead of 11.5px, and 3px higher.
- **Failed result tag:** it now dims as soon as the sweep starts rewinding from it. Before, it dimmed only once the sweep reached the checkpoint. The context bar still drops tokens only when the sweep reaches the checkpoint, as in the original.
- **Context track:** 7% white instead of 8% in dark.
- **Timing:** shorter pause before the sweep (200ms), a slightly longer sweep (1050ms), a shorter rest on the checkpoint (250ms) and a longer fork (600ms), closer to the original's rhythm.

## Open points

- Exact timing still differs a little (sweep easing and hold lengths are estimates from the recording), so rewind frames don't match perfectly.
- The light-mode playhead line and rewind line opacities were not measured. They reuse the dark-mode alphas with the measured light colours.
- The playhead blue is fixed, as in the original. It does not follow a custom `tone` on the branches. A prop for it could be added.
- Only the demo's three-attempt run was compared. Narrow widths (labels hidden under 560px), hover lineage dimming and the paused or reduced-motion end state were not checked against the original.
