# Fire & embers · GPT 3

Molten seams race around the edge and throw a shower of gold sparks that curl and cool into copper trails. Small pools of light sweep along the outline. Fast sparks stretch into fine arcs, then slow, turn in the updraft and settle into pinpoints.

```vue
<FireEmbersGpt3 :trigger-on="on" :preset="on ? 'ignite' : 'douse'" target="button">
  <USwitch v-model="on" />
</FireEmbersGpt3>
```

Changing `triggerOn` plays `preset`. The default `blaze` spreads across the top from the press. `ignite` sends two fuses around the outline, `flare` concentrates the burst above the press and `douse` leaves smoke and cooling embers.

- `color` accepts a CSS tint. Leave it unset for the fire palette.
- `intensity` scales the effect from 0 to 2 (default 1). `smoulder` keeps a fire going from 0 (off) to 1 while visible.
- `target` selects a child inside the slot, defaulting to its first element. `spread` adds 48px of canvas by default, with 1.75 times that above. Clipping ancestors can hide the glow.
- `disabled` ignores triggers and turns off the smoulder.

The wrapper emits `start` when drawing begins and `end` when it returns to idle. Call `trigger(origin?, { preset?, color?, intensity?, target? })` to override a single burst. Pass client coordinates `{ x, y }` and an optional target element. Without an origin the last press counts for 800ms, then the top centre is used.

Reduced motion keeps a steady outline for the smoulder and a fading glow for bursts.
