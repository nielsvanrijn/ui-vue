# Frost Cloud

A frosted white cloud with eyes cut out of it, on a coloured sky. The sky shines through softly towards the bottom. The cloud:

- floats and breathes, while its shadow shrinks and fades as it rises
- glances around: the body tilts, the eyes move further and the shine slides the other way
- blinks at random, sometimes twice
- follows the pointer with its eyes
- gives a squishy bounce and a wink on click

`cloud.ts` holds the shape and the motion (`useCloudMotion`). Glow Cloud imports both from here.

- **Props:**
  - `background` (default true: the sky fills the box)
  - `color` (`'blue' | 'orange'`, default blue)
  - `followPointer` (default true)
  - `label`
- **Emits / slots:** none. The click only plays an animation.
- **Accessibility:** one `role="img"`.
- **Motion:** runs only while on screen (IntersectionObserver), started in `onMounted` and stopped on unmount. With `prefers-reduced-motion` it keeps still and only a click runs the bounce briefly. The original's source never starts that loop; we follow its docs.

## Check against the original

Ported from the original's MIT source. Compared with dark and light screenshots of its preview. The demo fills the stage with the sky and the cloud is at most 380 px or 78% wide, as on the original's page. Cloud, eyes, shine, halo and sky match. The float and breathing were sampled over time against the original (same curve and period); glances and blinks are random on both sides.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the demo still bleeds to the preview's edges at every width (`stage-bleed`), and a scan found no content running past the preview.

## Open points

None.
