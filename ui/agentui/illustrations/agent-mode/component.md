# Agent Mode

A close crop of a chat composer on a soft drifting gradient. On hover a cursor glides from below right onto the Agent pill, presses it, the pill dips and turns blue, the agent's pixel mark twinkles and "Ask anything" swaps for "Give the agent a task" with a soft blur. When the pointer leaves it all goes back. Decorative: hidden from screen readers, nothing focusable. Own build from the original's public docs and its rendered page (tier pro).

## Props

| Name | Type | Default | Notes |
| --- | --- | --- | --- |
| `placeholder` | `string` | `'Ask anything'` | |
| `agentPlaceholder` | `string` | `'Give the agent a task'` | |
| `label` | `string` | `'Agent'` | The pill's label |
| `agent` | `string` | `'agent'` | Seeds the 3 × 3 pixel pattern |
| `active` | `boolean` | `undefined` | `true`/`false` hold it on/off; left out it follows the pointer |

Fills its box (at least 320 × 400). The composer is always wider than the box and cut at the right edge; its text is centred in the box. Set `--ui-agmd-content` (default 304px) for much longer placeholders. Colours: `--ui-agmd-on`, `--ui-agmd-on-bg`, `--ui-agmd-composer` on `.ui-agmd`. With `prefers-reduced-motion` nothing glides or drifts.

## Checked against the original

Rendered DOM and computed styles idle and hovered, in light and dark (composer geometry, padding, radius, shadows, placeholder sizes, pill states, pixel colours, cursor rest offset and press timing, gradient layers and their drift keyframes), and screenshots of idle and on states in both themes. The hover and leave timeline was compared frame by frame in dark and light (all animations and transitions paused at the same times), which set the placeholder and pill delays to the original's 720 / 760 / 700ms.

## Open points

- The original's middle background layer is a blurred bitmap; ours is drawn with gradients, so the bottom blobs differ somewhat.
- The cursor is our own rounded arrow, close to but not the same shape as the original's.
