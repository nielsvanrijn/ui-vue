# Water splash · Opus 1

Water as long-exposure light. Every drop is a small comet that draws its own arc: a tapered ribbon over its last stretch of flight, with a near-white core that cools to the colour, a soft halo and no outline or highlight. A design variant of [Water splash](../../effects/water-splash/component.md) with the same API.

```vue
<WaterSplashOpus1 :trigger-on="on" target="button">
  <USwitch v-model="on" />
</WaterSplashOpus1>
```

## Presets

- `splash`: a crown seen from slightly above. Neighbouring drops start tied together by a strand of light that thins and snaps, a jet rebounds from the middle, mist hangs in the air, and landing drops send a glint along the bottom edge.
- `drip`: glowing beads run down the outline with a dimming trail, swell underneath and fall as streaks.
- `ripple`: wavering rings whose light runs round them, with a little mist.
- `rain`: light streaks that burst into small comets on the top edge.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires the effect whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `splash` | Preset for `triggerOn` and for `trigger()` without one |
| `color` | `var(--ui-info)` | Any CSS colour. Near-white cores on dark backgrounds, solid deeper colour on light ones |
| `intensity` | `1` | Amount of water, 0–2 |
| `spread` | `64` | Room in px around the element for the canvas |
| `target` | first element | Selector inside the slot whose outline (and border radius) carries the effect |
| `disabled` | `false` | Ignore triggers |

Events `start` and `end`; exposed `trigger(origin?, { preset, color, intensity, target })`, with `origin` in client coordinates.

## Notes

- The simulation runs in fixed steps, so trails look the same at any frame rate. Drops are capped at 220 and mist at 90.
- The canvas is sized to the device pixel ratio only while the effect runs; the animation loop stops when nothing is left and on unmount.
- With `prefers-reduced-motion: reduce` every preset is a brief glow of the outline.
- The canvas extends `spread` px past the wrapper: an ancestor with `overflow: hidden` will clip it.
