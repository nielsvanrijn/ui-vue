# Profile Menu

Comparison with the original, an MIT port of its clean source.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; static screenshot pairs in dark and light mode and with hover on a row and on the "Next" button; the progress-bar fill sampled over time. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Profile Menu is pixel-identical to the original. The 15 s dark recording averages **0.03** over 150 matched frames (max 0.04, which is video compression noise). Static screenshots come out at 0.004 in dark, 0.007 in light, and 0.004–0.005 with hover. Layout, sizes and computed colours matched the original from the start, and so did the hover and focus states. The progress-bar fill follows the same curve: the bar width matches within 2px at every sample. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Icons:** the Settings centre circle and the three Apps squares were drawn as paths, so they rasterised slightly differently from the original's native `<circle>` and `<rect>` elements. The built-in hairline icons can now hold circle and rect shapes, and these icons use them.
- **Text shaping:** the original renders "3/5" as three text nodes and the "Next:" label as a separate space plus the step text. Chrome shapes each text node on its own, so our single text node gave slightly different glyph positions in "3/5" and in "Add a profile photo". Both texts now render as the same separate nodes.

## Open points

- Pressed (`:active`) and keyboard focus-ring states were compared through computed styles only, not with screenshots.
- The touch-screen row heights (`hover: none`) and `prefers-reduced-motion` were not checked.
- The custom avatar image and the fallback for an image that fails to load were not compared; the demo uses the default avatar, like the original.
