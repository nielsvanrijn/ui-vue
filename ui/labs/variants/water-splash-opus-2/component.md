# Water splash · Opus 2

Water as liquid light. Every bit of water adds to one brightness field, and a colour ramp turns that field into haze, body and white-hot core. Drops therefore have no shape of their own: they stretch, neck, pinch off and melt together, and leave a fading wake. A design variant of [Water splash](../../effects/water-splash/component.md) with the same API.

```vue
<WaterSplashOpus2 :trigger-on="on" target="button">
  <USwitch v-model="on" />
</WaterSplashOpus2>
```

## Presets

- `splash`: jets that thin into threads and break up into uneven drops, with a late column from the middle; what lands spreads along the bottom edge.
- `drip`: a film wets the outline and drains away while beads run down and draw a thread off the bottom.
- `ripple`: soft swells that thicken and thin as they spread.
- `rain`: drops that splat into a glowing film on the top edge.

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

- The field is computed on the CPU at up to 2 cells per px and at most 170,000 cells, so large elements get a slightly softer picture instead of a slower one. No WebGL.
- The canvas has one colour ramp: a trigger with another `color` also recolours water that is still in flight.
- The canvas is sized to the device pixel ratio only while the effect runs; the animation loop stops when nothing is left and on unmount.
- With `prefers-reduced-motion: reduce` every preset is a brief glow of the outline.
- The canvas extends `spread` px past the wrapper: an ancestor with `overflow: hidden` will clip it.
