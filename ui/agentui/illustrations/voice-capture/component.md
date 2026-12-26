# Voice Capture

A picture of a dictation panel while someone speaks: thin bars in a quiet well rising and falling with the loudness (pauses stay dots), a breathing red dot with the time counting up, "Done ⌥ Space" and "Cancel Esc", over a drifting blue/purple/pink glow. Decorative: hidden from screen readers, takes no clicks. Own build from the original's public docs and its rendered page (tier pro).

## Props

| Name | Type | Default | Notes |
| --- | --- | --- | --- |
| `playing` | `boolean` | `true` | `false` holds a still frame |
| `start` | `number` | `7` | Start time in seconds |

`VOICE` (exported) holds the bar peaks; 0 is a pause. The voice is drawn on a canvas snapped to whole device pixels (CSS zoom included), so every bar is equally thick. Colours are CSS variables on `.ui-vcp` (`--ui-vcp-bar`, `--ui-vcp-rec`, `--ui-vcp-blue` / `-purple` / `-pink`). With `prefers-reduced-motion` nothing moves.

## Checked against the original

Rendered DOM and computed styles (panel, well, foot, kbd, glow, mask, dark values), screenshots in dark and light at 1400px, and the original canvas read back 16 times over 3 s: bar pitch (5px), width, start offset, pause positions and the min/max height of every bar. Our 68 bars use the same positions and peak heights; the loudness motion is our own sine mix within the same 30–100% range.

Frame sequence over 4 s compared in dark and light: glow drift (9 s alternate), dot blink (1.6 s) and the clock ticking each second from 0:07 match.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; up to 860px (the site's tablet edge; the original switches at 760px) the demo zooms to 0.8 without its offset, like the original.

## Open points

- The bars' rise-and-fall rhythm is our own sine mix (pro: the original's can't be read).
