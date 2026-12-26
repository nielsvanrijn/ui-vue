# Fire & embers · Opus 2: silk flames

A fragment shader draws two translucent sheets of flame with bright filaments running through them, at full resolution. They burn gas-blue where they leave the edge, then gold, orange and red. The outline's fuel is a small ring texture that the shader reads twice, now and a moment ago: the tips follow late, so new flames climb and dying ones lift off the edge.

```vue
<FireEmbersOpus2 :trigger-on="on" :preset="on ? 'ignite' : 'douse'" target="button">
  <USwitch v-model="on" />
</FireEmbersOpus2>
```

## Presets

- `blaze`: a curtain along the top edge, spreading from the press.
- `ignite`: a burner lighting both ways round the whole outline, with short flames on the sides and below.
- `flare`: one tall burner flame from the press point.
- `douse`: the flames go out under a bank of steam while the outline cools in patches.

## Props

The same as Fire and embers, so the variants are swappable.

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes |
| `preset` | `'blaze'` | Preset fired by `triggerOn` and by `trigger()` without one |
| `smoulder` | `0` | A continuous fire on the outline while above 0, up to 1; runs only while on screen |
| `color` | fire palette | Any CSS colour to tint the fire with |
| `intensity` | `1` | Strength of the fire, 0–2 |
| `spread` | `48` | Room in px around the element for the canvas; the top gets twice as much |
| `target` | first element | Selector inside the slot whose outline carries the effect |
| `disabled` | `false` | Ignore triggers and put out the smoulder |

Events `start` and `end`; exposed `trigger(origin?, { preset?, color?, intensity?, target? })`.

## Notes

- With a `color`, the root takes a shifted hue of the tint instead of blue.
- All instances share one WebGL context (browsers allow only a few) and copy their picture to their own 2D canvas. The context is released when the last instance unmounts. Without WebGL the glowing outline and the embers remain.
- The number of shaded pixels per frame is capped, so large elements render at a lower resolution.
- With `prefers-reduced-motion: reduce` only the outline glows and fades.
