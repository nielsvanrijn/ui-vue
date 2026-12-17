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
| `step` | `number` | `1` | Counted from 1; the still frame and the starting point |
| `hold` | `number` | `2600` | ms per step |

Colours are CSS variables on `.ui-ppl` (`--ui-ppl-fill`, `--ui-ppl-blue`, `--ui-ppl-purple`, `--ui-ppl-pink`, …). With `prefers-reduced-motion` it stays on one step without shimmer, sheen, twinkle or drift.

## Checked against the original

Rendered DOM and computed styles of the original preview (pill, tile, mark, text sizes and colours, track, sheens, glow, mask, dark values), screenshots in dark and light at 1400px, and a 13 s timeline of step text, percentage, bar clip and busy state sampled every 300ms on both. Layout, colours and the step/percent rhythm match; the demo uses the same 1.2 zoom and offsets.

## Open points

- After a restart the original's first step fills to 33% faster than the later steps; ours fills every step evenly over `hold`.
- The pixel pattern for other agent ids is our own hash; only the default `analyst` pattern was matched.
