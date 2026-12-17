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

The frame and labels are measured on the real rows, so other texts stay in line. With `prefers-reduced-motion` the selection stands still on the header.

## Checked against the original

Rendered DOM and computed styles in light and dark (card, rows, status pills, tool tiles, the 3D transform matrix and its origin, masks, frame, hatch, dashed inner box, handles, tag, badges, guide, size label and their entrance delays), plus screenshots at three moments in both themes. Tilt, card, selection pieces and colours match.

## Open points

- The cursor is the Lucide pointer with a white outline, not the original's drawn hand.
- Tool and avatar marks are Iconify icons (the Stripe mark differs from the original's tile).
- The hidden state of the selection pieces (fade plus a slight scale) is our own; the original's exact exit transform was not measured.
- `mirror` flips the measured matrix; it was not compared against the original.
