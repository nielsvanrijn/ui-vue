# Apricot Gradient

A warm, glowing backdrop of folded colour drawn live in WebGL, with its own dark-mode colours.

- **Props:** `colors` (`[paper, light, mid, deep, accent]`; paper should match the background), `speed` (20 s per loop, 0 = still frame), `fade` (1: how strongly the colour fades into the paper towards the top), `intensity` (0.75), `seed` (0; picks other fold shapes)
- **Slots:** default, content above the gradient. Give the root a height.
- **Colours:** `--apg-paper`, `--apg-light`, `--apg-mid`, `--apg-deep`, `--apg-accent`, with a dark set under `.dark`
- **Accessibility:** the canvas and the fallback are `aria-hidden`
- **Motion:** noise warped twice into folded bands that turn around a drifting centre. Every movement runs on a closed orbit, so a loop ends where it began. A small regulator reads the frame back now and then and evens out how much colour shows, and its left/right split. Runs only while on screen; reduced motion and `speed: 0` show a still frame. Without WebGL a CSS gradient stays.

## Shared code

Iris Gradient and Lagoon Gradient use the same renderer:

- `folded.ts`: the shader, the renderer and the regulator
- `FoldedGradient.vue`: canvas, fallback, observers and cleanup; the WebGL context is released on unmount

Each variant only adds its colours and a seed for its own shapes.

## Demo settings

Own addition: the demo has a small settings panel (shared with the other gradients, `../_demo/GradientSettings.vue`) to try a colour (presets or a colour picker; one colour becomes a light and a dark palette in the demo), the speed, the intensity and the seed. The component itself only takes the props above.

## Check against the original

Own build from the original's public docs and its rendered page. The colour sets, the 8 % canvas bleed, the blur (1.7 % of the width), the low-resolution buffer and the 0.4 s fade-in over the CSS fallback were measured there. The shader is our own. Compared as clock-driven frame sequences over two full loops, in dark and light: the 20 s loop closes on both, and the scale of the folds, the tonal bands, the pace (frame-to-frame change) and the steady amount of colour now match.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the demo still bleeds to the preview's edges at every width (`stage-bleed`), and a scan found no content running past the preview.

## Open points

- Own shader with a different noise field: fold shapes and the timing and size of the accent pockets differ from the original.
- The regulator needs one loop to settle, so the first loop differs slightly from later ones.
