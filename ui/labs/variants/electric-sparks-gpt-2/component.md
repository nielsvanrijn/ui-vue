# Plasma loops

Pairs of luminous filaments rise from the rim, twist around one another and snap back into showers of sparks.

Wrap a control in `ElectricSparksGpt2`. Change `triggerOn` or call `trigger(origin?, { preset?, color?, intensity?, target? })`. The origin uses client coordinates `{ x, y }` and defaults to the last press within 800 ms. The method accepts an element as its target. The `start` and `end` events cover the whole sequence, including overlapping bursts.

- `burst` plays the full effect, `trace` lights the perimeter and `zap` sparks briefly at one spot.
- `tick` throws sparks from the exact origin, `jolt` shakes the target and `fizzle` drains the remaining glow.

Props include `target` (slot selector, first element by default), `color` (any CSS colour, default `var(--ui-primary)`), `intensity` (0–2, default 1), `spread` (canvas margin in pixels, default 56) and `disabled` (default false).

The wrapper and `useElectricSparksGpt2(canvas, target, options)` expose `setCharge(level, opts)` for a held charge and `setProgress(level, opts)` for an outline that closes at the bottom. Both take levels from 0 (off) to 1 and optional `{ color, target }` overrides. Reduced motion keeps a quiet glow.
