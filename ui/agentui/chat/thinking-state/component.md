# Thinking State

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames at 10 fps and matched, plus a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale, measured over the component area inside the stage.

## Comparison report

Thinking State now looks frame-identical to the original in dark mode, and the light-mode static pair matches too (mean diff below 0.5). Final average diff over 151 matched frames is **0.30** (max 0.67). The highest frames are all mid-animation ones, such as a chip popping in or the done row blurring in, where the two recordings caught slightly different moments. `pnpm typecheck` passes with 0 errors.

Layout, spacing, type, chips, tooltips and the step sequence already matched. **What differed and what I changed:**

- **Search icon:** ours was a plain globe with a magnifier. It is now an earth with continents, an open outline and a magnifier in the bottom-right gap. The strokes are 1.6 wide in white at 50% (black at 44.7% in light). Overlapping strokes brighten slightly, like the original.
- **Colours:**
  - In dark mode the pixel mark, active node and done circle are now solid `#4fb0fe`. Before, they were a darker, translucent blue.
  - In light mode the done circle now uses the pixel blue at 76.5% instead of solid `#0060e2`.
  - The timer and idle nodes are now 30% white instead of 28%.
  - The chevron is 50% white with a 1.1 stroke and a −4px left margin.
  - The tooltip background is `#232326` in dark.
  - The logo tiles' ring is 14% white in dark.
  - The done tick has a 1.4 stroke.
- **Logos:** a source can now set its logo size (`size`). The demo uses the original's sizes: Slack 9.33px, X 8px, Wikipedia 10.5px.
- **Entrance motion:** new rows and the header label now come in from 6px below with a 3px blur, instead of 4px with no blur.
- **Loop:** the finished state now holds for 4s instead of 3s. The panel then starts on a fresh instance, so the header and first row blur in again as in the original; before, the first row stayed put. The search step's extra pause went from 600 to 350ms, which matches the original's first step of about 1.65s.

## Open points

- The remaining diff comes from mid-animation timing. Every frame that is not changing matches.
- The search icon is drawn by eye from a zoomed screenshot. It is very close, but the continent curves are not guaranteed to be exact.
- Chip and logo hover states and the "+3 more" expansion were checked only through computed styles, not recorded.
- Not compared: collapsing the panel through the header, and the `collapseOnDone` option. The original demo never uses either.
- The docs page background behind the stage is slightly different (`#1d1d1d` vs `#1f1f21`). That is outside this folder.
