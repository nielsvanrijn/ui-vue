# Tilt Card

A card that tilts in 3D towards the pointer, with a soft glare that follows it, and springs back with a soft overshoot when the pointer leaves.

- **Props:** `maxTilt` (10°), `glare` (true), `scale` (1.02), `perspective` (900px), `gyro` (false; own addition)
- **Slots:** default, the card content. Set `--tc-radius` on the component to match your card's corners (20px by default).
- **Accessibility:** purely visual: no roles or tab stops, and the glare is `aria-hidden`. Keyboard focus inside the card lifts it slightly.
- **Motion:** pointer moves are batched with `requestAnimationFrame` into CSS variables; only transform and opacity animate. Touch pointers don't tilt; with `gyro` a touch device tilts the card with its motion sensor instead (iOS asks permission on the first tap), measured from a resting angle that drifts along slowly. The demo turns `gyro` on. Reduced motion: no tilt or glare, only the shadow changes.

## Check against the original

Own build from the original's public docs and its rendered page. Compared the computed transform, shadow and glare every ~40 ms while the pointer enters, holds and leaves, in dark and light and with reduced motion: they match the original's, including the 0.7 s spring back with its small overshoot. The demo card uses a neutral brand name.

## Open points

None.
