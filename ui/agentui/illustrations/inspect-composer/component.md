# Inspect Composer

A chat composer seen like a selection in a design tool: tilted back in 3D (towards the left by default), a faded composer above it, and a selection walking through the message, the toolbar and the footer of the composer above. On each row the cursor, blue frame with hatched padding, handles, tag, blue "10" numbers, red guide with its "0" and a "W Fill" size label come in one after another, stay for `hold` and leave together. Decorative: hidden from screen readers, takes no clicks. Own build from the original's public docs and its rendered page (tier pro).

## Props

| Name | Type | Default | Notes |
| --- | --- | --- | --- |
| `message` | `string` | `'Ask the agents to ship the new pricing page'` | |
| `above` | `string \| null` | `'Summarize the pricing research for the team'` | The faded composer above; `null` leaves it (and the Footer step) out |
| `mode` | `string` | `'Auto'` | On the approval button |
| `playing` | `boolean` | `true` | `false` holds the selection on the message |
| `hold` | `number` | `1600` | ms on each row |
| `delay` | `number` | `600` | ms before the first selection |
| `mirror` | `boolean` | `true` | Tilted left, fading to the left, edge marks on the right; `false` turns it the other way |
| `flat` | `boolean` | `false` | No tilt |

Frames are measured on the real rows: the frame spans the card that holds the row, and the guide marks the row's content edge. The last row has no red "0", as nothing sits below it. Pair it with Inspect Agent Card on the other side and a `delay` about 1250ms apart so they take turns. With `prefers-reduced-motion` the selection stands still on the message.

## Checked against the original

Rendered DOM and computed styles in light and dark (composer body and write area, sizes, colours, mirrored tilt matrix and its right-top origin, mask, mark positions for the mirrored layout), plus a frame sequence of the selection on every row, coming in and leaving, in dark and light. The cycle, entrance delays, hidden state, the frame, guide, size label and cursor on each row match the original's.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; up to 860px (the site's tablet edge; the original switches at 760px) the demo zooms to 0.8, like the original.

## Open points

- Icons and the cursor are Iconify / our own drawing; the original's approval and folder marks and its hand differ (own glyphs).
- `mirror: false` (guide and cursor on the left edge) was not compared against the original.
