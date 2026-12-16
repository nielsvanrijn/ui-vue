# Scroll Area

Comparison with the original, an MIT port of the clean style.
Method: the original's demo is static, so a 15 s dark-mode screenshot loop of both cards plus a set of interaction states (hover, scrolled list, thumb hover, list end, chips scrolled and at the end, pointer out) in dark and light. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Scroll Area is near-identical to the original. The final average diff over the 15 s dark recording is **0.13**, the same for all 151 frames. The eight interaction states stay between 0.13 and 0.20 in dark and 0.14 and 0.19 in light. `pnpm typecheck` passes with 0 errors.

The component (`ScrollArea.vue`) already matched the original's layout and behaviour: bar sizes, thumb length and position, the fades and the show/hide timing. All changes are in the demo:

- **File chips:** the original shows a file icon with a small type label (CSV, PDF, TXT) for the first three chips, an image icon for the .png and a `<>` code icon for the .py. Ours used spreadsheet, text and code-file icons. The first three now show the top of `i-lucide-file`, clipped, with a 5px bold label under it. The .py chip now uses `i-lucide-code`.
- **Icon stroke:** the original draws its icons at stroke width 1.5. The demo's icons now render as inline SVG with a 1.5 stroke.
- **Numbers:** "12 read" and the read times use tabular figures, like the original.
- **Muted colour:** muted text in dark mode went from 45% to 46% white.

## Open points

- The original's globe has two latitude lines. Lucide's `globe` has one line through the middle, so the row icons still differ slightly. No installed icon set has the two-line version.
- The file icon's folded corner is rounder in the original than in `i-lucide-file`. The type label is HTML text, while the original draws it as a stroked shape, so the letters differ at sub-pixel level.
- Thumb dragging and paging by pressing the track were not compared frame by frame. Their code is the MIT logic ported one-to-one.
- Hover in the headless browser did not bring up the bar on either side. The hover fade-in was only checked through the scroll-triggered states.
