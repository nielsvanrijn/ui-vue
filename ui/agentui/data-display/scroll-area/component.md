# Scroll Area

Comparison with the original, an MIT port of the clean style.
Method: the original's demo is static, so a 15 s dark-mode screenshot loop of both cards plus a set of interaction states (hover, scrolled list, thumb hover, list end, chips scrolled and at the end, pointer out) in dark and light. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Scroll Area is near-identical to the original. The final average diff over the 15 s dark recording is **0.13**, the same for all 151 frames. The eight interaction states stay between 0.13 and 0.20 in dark and 0.14 and 0.19 in light. `pnpm typecheck` passes with 0 errors.

The component (`ScrollArea.vue`) already matched the original's layout and behaviour: bar sizes, thumb length and position, the fades and the show/hide timing. All changes are in the demo:

- **Icons:** the original draws Hugeicons. The rows use `i-hugeicons-globe-02`, the chips `csv-01`, `pdf-01`, `txt-01`, `image-01` and `code`, the same glyphs at the same 1.5 stroke.
- **Numbers:** "12 read" and the read times use tabular figures, like the original.
- **Muted colour:** muted text in dark mode went from 45% to 46% white.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- Not compared frame by frame: thumb dragging, paging on the track, and the hover fade-in (headless hover didn't show the bar on either side). The logic is the MIT source ported 1:1.
