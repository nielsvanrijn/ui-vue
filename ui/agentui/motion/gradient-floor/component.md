# Gradient Floor

A blurred colour gradient that glows up from the bottom edge, in two layers: a colour layer and a white plus-lighter layer whose peaks and valleys rise and fall against each other while both drift sideways.

- **Props:** `colors` (`[crest, middle, base]`, default `#FF7700`, `#FF0055`, `#0073FF`), `speed` (3 s per loop, 0 = still)
- **Slots:** default, content above the floor
- **Background:** set `--ui-gf-bg` (as in the original) or `--gfl-bg` (default `#fafafa`, dark `#111113`); give the root a height
- **Accessibility:** the layers are `aria-hidden`
- **Motion:** one outline (a raised edge on each side and three flat plateaus) whose heights rise and fall on the `speed` beat, each at its own offset; the light layer is a smaller copy of the same outline. Both layers drift and stretch sideways in a three-step loop of 5/6 of `speed`. The shapes are drawn at a quarter size and scaled up, so the wide blur stays cheap; all sizes follow the container width and the floor is anchored to the bottom edge. Runs only while on screen; reduced motion and `speed: 0` keep the floor still.

## Demo settings

Own addition: the demo has a small settings panel (shared with the other gradients, `../_demo/GradientSettings.vue`) to try a colour (presets or a colour picker; one colour becomes a three-colour gradient on neighbouring hues in the demo) and the speed. The component itself only takes the props above.

## Check against the original

Own build from the original's public docs and its rendered page (layer boxes, the outline's heights and their timing, the drift keyframes, blur and colours were measured there). Compared clock-synced frame sequences over 13 s, in dark and light: the morph (3 s), the drift (2.5 s), the white glow at the base and the position of the floor match frame for frame.

## Open points

- The drift's 5/6 of `speed` is inferred; the original was only seen at its default 3 s.
- The floor is in the server HTML at its first frame; the original renders it only on the client (deliberate, SSR).
