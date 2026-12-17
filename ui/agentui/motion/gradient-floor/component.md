# Gradient Floor

A blurred colour gradient that glows up from the bottom edge, in two layers: a colour layer and a white plus-lighter layer whose peaks and valleys rise and fall against each other while both drift sideways.

- **Props:** `colors` (`[crest, middle, base]`, default `#FF7700`, `#FF0055`, `#0073FF`), `speed` (3 s per loop, 0 = still)
- **Slots:** default, content above the floor
- **Background:** set `--gfl-bg` (default `#fafafa`, dark `#111113`); give the root a height
- **Accessibility:** the layers are `aria-hidden`
- **Motion:** the shapes are drawn at a quarter size and scaled up, so the wide blur stays cheap; the blur scales with the container width. Runs only while on screen; reduced motion keeps the floor still.

## Check against the original

Own build from the original's public docs and its rendered page (layer positions, blur and colours were measured there). Compared dark and light frames at 1, 2 and 3 s: colours, blur, the white glow at the base and the position of the floor match.

## Open points

- The morph is our own: the peaks move on their own phases, so single frames differ from the original's.
