# Starlight · Opus 2

An original effect: starlight as a nebula. Thousands of grains ride a swirling flow that has to go round the element. They add up in a floating-point buffer, once as fine points and once as a wide haze, so dense dust glows white-gold and thin dust cools to lilac and blue. The edge of the element picks up the light of the haze behind it.

```vue
<StarlightOpus2 :trigger-on="favourite" preset="twinkle">
  <UButton label="Favourite" @click="favourite = !favourite" />
</StarlightOpus2>
```

## Presets

- `wish`: a star circles the element. Whirls in its wake curl the trail up, and it comes apart in a soft burst.
- `twinkle`: a tiny spiral galaxy opens at the press, winds up its arms and disperses.
- `constellation`: a cloud around the element contracts into stars with streams of dust between them, then lets go.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `wish` | Preset for `triggerOn` and for `trigger()` without one |
| `color` | gold | Any CSS colour. Without it: starlight gold `#fcd34d` with pale blue and lilac; with it the accents are its paler neighbours. Colours are deepened on light backgrounds |
| `intensity` | `1` | Amount and brightness of the dust, 0–2 |
| `spread` | `96` | Room in px around the element for the canvas |
| `target` | first element | Selector inside the slot whose outline (and border radius) carries the effect |
| `disabled` | `false` | Ignore triggers |

## Events and methods

- `start` / `end`: the effect began / finished drawing.
- `trigger(origin?, burst?)` (exposed): `origin` is `{ x, y }` in client coordinates; without it the effect starts under the last press if there was one in the past 800 ms, otherwise at the centre. `burst` is `{ preset?, color?, intensity?, target? }`, for that burst only.

## Notes

- `nebula.ts` is the renderer: one WebGL 2 canvas shared by all instances on the page. Without WebGL 2 or float buffers only the grains are drawn, on the 2D canvas.
- Grains are capped at 4600.
- `starlight.ts` holds the API types and the canvas plumbing and is identical in every Starlight variant.
- The canvas is sized to the device pixel ratio only while the effect runs and released afterwards; the animation loop stops when nothing is left and on unmount.
- Paths, stars and dust keep to the part of the canvas that no ancestor clips. An ancestor with `overflow: hidden` close to the element leaves them less room.
- With `prefers-reduced-motion: reduce` a `twinkle` is a soft glow at the press and the other presets a glow of the outline; nothing moves.
