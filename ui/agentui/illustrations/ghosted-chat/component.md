# Ghosted Chat

Three unanswered outgoing messages marked "Read". The last one has a red shine sweeping through its text and a soft coloured glow underneath. The messages arrive one by one when the scene scrolls into view. On hover the status texts fade out, the messages move up and a blue thumbs-down reply pops in. It is laid out on a fixed 360 × 240 artboard, scaled to the container width with a ResizeObserver, so the bubbles never reflow.

- **Props:** `label`.
- **Emits / slots:** none.
- **Accessibility:** one `role="img"`.
- **Motion:** with `prefers-reduced-motion` the arrival and the shine are off and hover changes are instant.

## Check against the original

Ported from the original's MIT source. Compared with dark and light screenshots of its preview, taken 4.5 s in, after the arrival. Bubbles, type, glow and status texts match.

## Differences

The reply is the 👎 emoji, as in the original. Its look depends on the platform's emoji font.
