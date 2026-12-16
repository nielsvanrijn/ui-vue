# Parallel Attempts

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames at 10 fps and matched; a light-mode screenshot pair of the settled state. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Parallel Attempts now looks frame-identical to the original in dark mode, and the two loops run almost in step: each of their frames matches our frame with the same number, give or take one. The final average diff over 150 matched frames is **0.60** (max 0.93). Most of that comes from the docs-page background, which shows through the 50 % faded rows and the stage edge. The light-mode static pair is at **0.06**. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/parallel-attempts/`):

- **Demo frame:** the demo drew its own full-bleed stage with its own background. It now renders only the component at 720 px wide, on the docs stage, like the original.
- **Dark colours:** the row and the logo tile had their dark fills the wrong way round. Rows are now `#1c1c1f` and tiles `#232326`. The logo tile uses the strongest text colour, so the OpenAI mark is pure white in dark mode and black in light mode.
- **Header mark:** the three bars are now 2.4 px thick with rounded ends and start at x 1.5, matching the original's spacing.
- **Name and approach:** the approach now gives way first (flex-shrink 100). The model name only shrinks by a fraction of a pixel, so "Gemini 3.8 P…" truncates the same way as in the original.
- **Picked row:** the ring is now added on top of the normal row shadow, using the done-green edge colour, instead of replacing the shadow.
- **Score:** the gap between the Best badge and the score went from 8 to 6 px.
- **Running bar:**
  - The fill has no minimum width any more.
  - Its width now eases over 600 ms, where it used to move linearly over 320 ms.
  - The shine is a 60 px band that sweeps across all bars in sync every 1.5 s. It used to be a background-position shine with a different phase per row.
  - The edge glow is 24 px wide and pulses between 45 % and 100 % opacity every 1.1 s (alternating).
- **Motion:**
  - The result line and the score fade in over 320 ms whenever an attempt finishes or fails. Before, only the line moved, with a slide.
  - The Best badge pops: it scales from 0.8 to 1.06 and back to 1.
  - Rows rise 4 px, staggered 70 ms apart.
  - Row opacity, background and shadow transitions use the original's durations. The cost and "Use this one" cross-fade takes 160 ms.
- **Demo sequence:**
  - The progress rates now follow the original: Opus finishes after about 9.1 s, GPT after about 7.3 s, and Gemini fails at 62 % after about 6 s.
  - Bars start at a 3 % sliver while the cost counts up from $0.
  - The step labels switch at the original's thresholds, and the test counter climbs the same way.
  - The loop is 14.9 s. Each loop remounts the component, so the rows rise in again instead of their bars shrinking back.
- **Gemini logo:** it is now the Gemini mark with the original's blue-to-purple gradient, set through the icon slot in the demo.
- **Cost format:** amounts that round to a whole cent show 2 decimals, so $0.0099 reads "$0.01" and no longer "$0.010".

## Open points

- The frames that still differ most are the loop restart and the moment the race settles. The rows rise or fade at a slightly different moment there, about 0.1 s apart. Our cost also starts counting a little later in the rise-in than theirs.
- The docs-page background behind the stage differs slightly from the original. It shows through the half-transparent rows, adding about 1 grey level there. That background is outside this folder.
- The Claude logo comes from `i-logos-claude-icon`, which is a different drawing of the same mark than the original's. At 14 px they look the same.
- Hover and keyboard states ("Use this one" on a back row, focus ring) were not compared frame by frame. Only their transition timings were measured.
- The narrow layout (container under 560 px) was not compared.
