# Apricot Gradient

A warm, glowing backdrop of folded colour drawn live in WebGL, with its own dark-mode colours.

- **Props:** `colors` (`[paper, light, mid, deep, accent]`; paper should match the background), `speed` (20 s per loop, 0 = still frame), `fade` (1: how strongly the colour fades into the paper towards the top), `intensity` (0.75)
- **Slots:** default, content above the gradient. Give the root a height.
- **Colours:** `--apg-paper`, `--apg-light`, `--apg-mid`, `--apg-deep`, `--apg-accent`, with a dark set under `.dark`
- **Accessibility:** the canvas and the fallback are `aria-hidden`
- **Motion:** noise warped twice into folded bands that turn around a drifting centre. Every movement runs on a closed orbit, so a loop ends where it began. A small regulator reads the frame back now and then and evens out how much colour shows, and its left/right split. Runs only while on screen; reduced motion and `speed: 0` show a still frame. Without WebGL a CSS gradient stays.

## Shared code

Iris Gradient and Lagoon Gradient use the same renderer:

- `folded.ts`: the shader, the renderer and the regulator
- `FoldedGradient.vue`: canvas, fallback, observers and cleanup; the WebGL context is released on unmount

Each variant only adds its colours and a seed for its own shapes.

## Check against the original

Own build from the original's public docs and its rendered page. The colour sets, the 8 % canvas bleed, the blur (1.7 % of the width), the low-resolution buffer and the 0.4 s fade-in over the CSS fallback were measured there. The shader is our own. Compared as clock-driven frame sequences over two full loops, in dark and light: the 20 s loop closes on both, and the scale of the folds, the tonal bands, the pace (frame-to-frame change) and the steady amount of colour now match.

## Open points

- The fold shapes differ from the original's: it is a different noise field, so no frame matches one to one.
- The accent pockets come and go at other moments than in the original, and on some stretches of the loop they grow larger.
- The regulator needs one loop to settle, so the very first loop differs slightly from the ones after it.
