# Resizable

Comparison with the original, an MIT port of its clean source.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode and a dark-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Resizable now looks frame-identical to the original in dark mode, and the light-mode static pair matches too. Final average diff over 150 matched frames is **0.09** (max 0.09); the static pairs are 0.017 (dark) and 0.005 (light). What is left is the spinner's rotation phase and sub-pixel anti-aliasing. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in the demo; the group, panel and handle already matched):

- **Status markers:** the running spinner was 14px; it is now 10px like the dots, so all markers share one centre. The original has no 14px column around the markers, so the extra wrapper is gone and the titles moved 4px left (and got 4px more width before they truncate).
- **Colours:** in dark mode the spinner is now `rgba(77, 141, 255, 0.9)` on a `0.3` ring (it was a lighter blue), and the failed dot is `#ff6369` instead of the light-mode `#e5484d`.
- **Dots:** drawn with a 1px border instead of an inset shadow, as in the original.
- **Stage:** the demo is now 400px tall with no extra padding, so the card sits at the same place in the stage.

## Open points

- The demo has no motion besides the spinner, so no drag, keyboard or collapse states were compared frame by frame; their CSS (hover line, focus ring, snap transition) is ported 1:1 from the clean source.
- Touch (`pointer: coarse`) and forced-colours styles were not checked visually.
