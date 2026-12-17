# Tilt Card

A card that tilts in 3D towards the pointer, with a soft glare that follows it, and springs back with a soft overshoot when the pointer leaves.

- **Props:** `maxTilt` (10°), `glare` (true), `scale` (1.02), `perspective` (900px)
- **Slots:** default, the card content. Set `--tc-radius` on the component to match your card's corners (20px by default).
- **Accessibility:** purely visual: no roles or tab stops, and the glare is `aria-hidden`. Keyboard focus inside the card lifts it slightly.
- **Motion:** pointer moves are batched with `requestAnimationFrame` into CSS variables; only transform and opacity animate. Touch pointers don't tilt. Reduced motion: no tilt or glare, only the shadow changes.

## Check against the original

Own build from the original's public docs and its rendered page. Compared screenshots at rest in dark and light, and the computed transform with the pointer near a corner: it matches the original's (`rotateX`/`rotateY` up to `maxTilt`, lifted 2px, scaled 1.02). The spring back takes about 0.7 s with a small overshoot, as on the original. The demo card uses a neutral brand name.

## Open points

- The light-mode hover shadow was matched by eye.
