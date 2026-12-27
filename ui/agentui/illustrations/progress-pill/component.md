# Progress Pill

A picture of an agent building a report: a slim pill with the agent's 3 × 3 pixel mark, the title and percentage, "Analyst · <step>" as the subtitle and a thin bar with a sheen, over a drifting blue/purple/pink glow. It walks through the steps, shows "Report ready" at 100% for a moment and starts over. Decorative: hidden from screen readers, takes no clicks. Own build from the original's public docs and its rendered page (tier pro).

## Props

| Name | Type | Default | Notes |
| --- | --- | --- | --- |
| `title` | `string` | `'Q3 revenue report'` | |
| `name` | `string` | `'Analyst'` | Shown before the step |
| `steps` | `string[]` | Read 24 sources, Pull the numbers, Draft the report | The bar fills one part per step |
| `agent` | `string` | `'analyst'` | Seeds the pixel pattern (`pixelPattern(id)` is exported) |
| `playing` | `boolean` | `true` | `false` holds it on `step` |
| `step` | `number` | `1` | Counted from 0 like the original (1 is "Pull the numbers"); only the still frame, playing always starts on the first step |
| `hold` | `number` | `2600` | ms per step |

Colours are CSS variables on `.ui-ppl` (`--ui-ppl-fill`, `--ui-ppl-blue`, `--ui-ppl-purple`, `--ui-ppl-pink`, …). With `prefers-reduced-motion` it stays on one step without shimmer, sheen, twinkle or drift.

## Checked against the original

Rendered DOM and computed styles of the original preview (pill, tile, mark, text sizes and colours, track, sheens, glow, mask, dark values), screenshots in dark and light at 1400px, and a 13 s timeline of step text, percentage, bar clip and busy state sampled every 300ms on both. Layout, colours and the step/percent rhythm match; the demo uses the same 1.2 zoom and offsets. Motion compared again as a per-frame timeline of step, percentage and bar clip over two loops plus screenshot sequences, dark and light: the progress now ticks every 250ms at the original's per-step pace (6, 13 and 11 ticks), "Report ready" holds for 0.8 × `hold`, the still frame is the original's ("Pull the numbers", 54%), and the server renders the first frame of the loop so nothing jumps on mount.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; up to 860px (the site's tablet edge; the original switches at 760px) the demo zooms to 0.85, close to the original's 0.9 (its glow runs past the preview on a phone there too).

## Open points

- Pacing for other step lists and pixel patterns for other agent ids are our own; only the defaults were measured (pro).
