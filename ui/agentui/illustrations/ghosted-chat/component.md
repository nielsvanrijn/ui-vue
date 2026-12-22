# Ghosted Chat

Three unanswered outgoing messages marked "Read". The last one has a red shine sweeping through its text and a soft coloured glow underneath. The messages arrive one by one when the scene scrolls into view. On hover the status texts fade out, the messages move up and a blue thumbs-down reply pops in. It is laid out on a fixed 360 × 240 artboard, scaled to the container width with a ResizeObserver, so the bubbles never reflow.

- **Props:** `label`.
- **Emits / slots:** none.
- **Accessibility:** one `role="img"`.
- **Motion:** with `prefers-reduced-motion` the arrival and the shine are off and hover changes are instant.

## Check against the original

Ported from the original's MIT source. Compared as a frame sequence against its preview, in dark and light: the arrival, the hover in and out, and the animation timings the browser reports. Bubbles, type, glow, status texts and all timings match. The red shine now starts with the arrival, as in the original, so its sweeps fall at the same moments.

## Differences

The reply is the 👎 emoji, as in the original. Its look depends on the platform's emoji font.
