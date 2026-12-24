# Glow Keyboard

A hero scene: an AI chat input with a warm gradient glow above a glass keyboard (German Mac layout) on a drifting, blurred colour floor. The demo types its prompts one after another with an uneven rhythm, holds Shift for capitals, corrects one typo and sends each prompt with Enter. Every key press sinks the key, sends a wave up out of the floor below it and flashes the input glow at the matching spot. Own build from the original's public docs and its rendered page (tier pro).

## Props

| Name | Type | Default | Notes |
| --- | --- | --- | --- |
| `prompts` | `string[]` | three hiking prompts | Typed in turn, in a loop |
| `placeholder` | `string` | `'Ask AI anything...'` | Also the input's accessible name |
| `label` | `string` | `'AI chat input above a glass keyboard…'` | Accessible name of the scene |

Emits `submit(text)` when a prompt is sent with Enter, by the demo or the viewer. No slots. Background via `--ui-gk-bg` (#fafafa, #111113 dark).

Clicking anywhere focuses the real input, stops the demo and clears its text; typing then lights the matching key on the board (by character, with Shift for shifted characters) and Enter sends and clears. The board and floor are hidden from screen readers. Keeps an 11 : 6 frame and sizes everything in container units. Runs only while on screen; with `prefers-reduced-motion` the scene stays still and the demo does not type.

## Checked against the original

Rendered DOM and computed styles (frame, floor boxes and blur, composer layers, key grid, colours light/dark), and a frame sequence in dark and light against the original's preview. The typing log (key down and up, text changes), the floor outline over time, the waves and the flashes were sampled per frame. Layout, keys, input, glow, entrance, floor, waves, flashes and typing rhythm match; the demo is cover-fitted to the stage like the original's preview.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the demo still bleeds to the preview's edges at every width (`stage-bleed`), and a scan found no content running past the preview.

## Open points

- The flash colour per key (orange to pink across the board) is approximated (pro: the original's values can't be read).
- The demo's prompts follow their own seeded rhythm, so single keystrokes land at other moments than in the original.
