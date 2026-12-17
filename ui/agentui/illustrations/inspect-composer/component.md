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

Frames are measured on the real rows. Pair it with Inspect Agent Card on the other side and a `delay` about 1250ms apart so they take turns. With `prefers-reduced-motion` the selection stands still on the message.

## Checked against the original

Rendered DOM and computed styles in light and dark (composer body and write area, sizes, colours, mirrored tilt matrix and its right-top origin, mask, mark positions for the mirrored layout), plus screenshots at three moments in both themes. Tilt, scale, composers and the selection pieces line up.

## Open points

- Icons are Iconify (Hugeicons plus sign, pointing hand, mic, arrow, folder; logos for Gmail, Slack, ClickUp); the original's approval and folder marks are drawn differently.
- The cursor is the Lucide pointer with a white outline.
- The hidden state of the selection pieces (fade plus slight scale) is our own.
