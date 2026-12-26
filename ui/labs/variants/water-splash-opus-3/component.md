# Water splash · Opus 3

The outline is the water surface. It is simulated as a taut closed string: a press heaves it up, the waves run round the element, cross and come back, and drops that fall on it set it moving again. The line is brightest where it moves most, and glowing drops tear off its crests. A design variant of [Water splash](../../effects/water-splash/component.md) with the same API.

```vue
<WaterSplashOpus3 :trigger-on="on" target="button">
  <USwitch v-model="on" />
</WaterSplashOpus3>
```

## Presets

- `splash`: the top edge heaves up under the press and throws off drops, some still tied to it by a thread. The waves meet on the far side and may shed another drop there.
- `drip`: swells run down the sides, gather underneath, pinch off a drop and let the surface snap back.
- `ripple`: rings that rock the outline as they pass through it.
- `rain`: drops that dent the top edge and set the whole outline rippling.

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

- A splash always starts from the top edge above the press, so the text inside stays readable.
- Triggering again adds to the waves that are still running. Drops are capped at 160.
- The canvas is sized to the device pixel ratio only while the effect runs; the animation loop stops when nothing is left and on unmount.
- With `prefers-reduced-motion: reduce` every preset is a brief glow of the outline.
- The canvas extends `spread` px past the wrapper: an ancestor with `overflow: hidden` will clip it.
