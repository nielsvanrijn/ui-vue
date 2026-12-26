# Inspect Agent Card

An agent card seen like a selection in a design tool: tilted back in 3D, a faded card above it, and a selection walking through its rows (Header, Task, Meta). On each row the cursor, blue frame with hatched padding, handles, tag, blue "10" padding numbers, the red guide with its "0" and a "W Fill 236px" size label come in one after another, stay for `hold` and leave together. Decorative: hidden from screen readers, takes no clicks. Own build from the original's public docs and its rendered page (tier pro).

## Props

| Name | Type | Default | Notes |
| --- | --- | --- | --- |
| `agent` | `InspectAgent` | Coder · GPT-6 Sol, running | `{ name, model, avatar, avatarClass?, tools: { icon, class? }[], task, status: 'running' \| 'done', cost, time }`; icons are Iconify names |
| `above` | `InspectAgent \| null` | Researcher · Sonnet 5.5, done | The faded card above; `null` leaves it out |
| `playing` | `boolean` | `true` | `false` holds the selection on the header |
| `hold` | `number` | `1600` | ms on each row |
| `delay` | `number` | `600` | ms before the first selection |
| `mirror` | `boolean` | `false` | Tilted the other way, fading to the left |
| `flat` | `boolean` | `false` | No tilt |

The frame and labels are measured on the real rows, so other texts stay in line. The last row has no red "0", as nothing sits below it. With `prefers-reduced-motion` the selection stands still on the header.

## Checked against the original

Rendered DOM and computed styles in light and dark (card, rows, status pills, tool tiles, the 3D transform matrix and its origin, masks, frame, hatch, dashed inner box, handles, tag, badges, guide, size label), plus a frame sequence of the selection coming in and leaving, in dark and light. The cycle, the entrance delays, the hidden state and the exit match the original's.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; up to 860px (the site's tablet edge; the original switches at 760px) the demo zooms to 0.8, like the original (a handle runs past the preview on a phone there too).

## Open points

- The cursor (white hand from the Lucide pointer) and the tool and avatar marks (Iconify; the Stripe tile differs) are our own glyphs.
- `mirror` was not compared against the original.
