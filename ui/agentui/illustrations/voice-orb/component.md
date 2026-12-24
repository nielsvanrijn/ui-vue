# Voice Orb

The face of a voice assistant: a sphere of dots on a canvas that turns slowly and breathes (idle), throws patches of dots outwards in the accent colour with the loudness (listening), collapses into a tilted, fast spinning ring with a light running around it (thinking) and ripples with waves from pole to pole (speaking). States blend over about a third of a second, the dots give way to the mouse pointer, and a soft accent glow follows the loudness. A line under the orb names the state. Own build from the original's public docs and its rendered page (tier pro).

## Props

| Name | Type | Default | Notes |
| --- | --- | --- | --- |
| `state` | `'idle' \| 'listening' \| 'thinking' \| 'speaking'` | `'idle'` | |
| `level` | `number` | `undefined` | Loudness 0–1; without it the orb makes up a level. The orb eases towards it |
| `size` | `number` | `220` | Edge length in px; rebuilds the canvas |
| `dots` | `number` | `520` | Rebuilds the canvas |
| `accent` | `string` | `undefined` | Any CSS colour; defaults to `--ui-vo-accent` (#2f6bff, #6f9bff dark) |
| `label` | `boolean \| Partial<Record<state, string>>` | `true` | `false` hides the line, an object replaces texts |
| `interactive` | `boolean` | `true` | Pointer effect (mouse only) |
| `onPress` | `() => void` | `undefined` | Listen with `@press`: the orb becomes a button (Enter/Space) named by its label |

Resting dots use the text colour of the root (`--ui-vo-ink`); set `color` on it to change them. Without `@press` the root is an image named after the state, and idle shows no line ("Tap to speak" only appears when the orb can be tapped; a `label` object can still set one). The label is `aria-live="polite"`. Pauses while off screen or in a background tab. With `prefers-reduced-motion` it draws one still frame per state.

## Checked against the original

Computed styles of the root, label and dots; screenshots of all four states in dark and light at two moments each (2× DPR), also with reduced motion. Size, label, colours, glow and the four shapes match in character.

The demo tours the states like the original's: idle 2 s, listening 3.2 s, thinking 2.6 s, speaking 3.6 s, repeating; clicking the orb steps to the next state and any click ends the tour. Frame sequences of each state and of the idle-to-thinking blend compared in dark and light: dots now collapse straight onto the ring at their own longitude, the ring and its light run clockwise, and listening throws coherent accent patches.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- The motion (dot layout, listening patches, ring rows, wave, light speed) is our own build and not frame-identical (pro).
