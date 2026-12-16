# Progress Tracker

Comparison with the original, an MIT port of the clean variant.
Method: a 15 s dark-mode recording of both versions, split into frames and matched, plus settled screenshot pairs in light and dark mode. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Progress Tracker looks frame-identical to the original in dark mode. The final average diff over 150 matched frames is **0.02** (max 0.09). Settled screenshot pairs at the same state (2/5) come out at 0.0004 in both light and dark mode. `pnpm typecheck` passes with 0 errors.

The port was already right on layout, sizes, fonts, colours, the demo steps and the auto-play loop. The first recording averaged 0.11. Element geometry, computed colours and the font matched the original to the sub-pixel.

**What differed and what I changed** (in `ProgressTracker.vue`):

- **Half-pixel row offset:** in our docs page, the rows sat 0.5px to the left of the original until each one was toggled.
  - **Cause:** the entrance animations used `both` fill. That keeps a composited layer, with `filter: blur(0)` and an identity transform, after the animation ends. The layer was rasterised before the docs stage snapped itself onto a whole pixel, so it kept the old offset.
  - **Fix:** the card and row entrance animations now use `backwards` fill. The layer is dropped once the animation ends, so the rows render at their real position. The look before and during the animation is unchanged, because both keyframes only define a `from` state.

## Open points

- The worst remaining frames (about 0.09) fall mid-transition. They come from timing differences: the progress-bar fill, the shine sweep, and ticks being undrawn on reset.
- The original's demo starts its loop at a different moment after load. This only shifts the phase and doesn't change any frame.
- I didn't check hover, focus-visible, touch-sized rows (`pointer: coarse`), the narrow container layout, or rows with an icon. The original's demo doesn't show any of these.
