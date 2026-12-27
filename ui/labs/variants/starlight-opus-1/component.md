# Starlight · Opus 1

An original effect: starlight as a telescope sees it. Points of light have a core, a halo and thin diffraction spikes that all lean the same way, because they belong to the lens. Dust is tumbling flakes that flash only when they face the light, some of them out of focus as pale discs.

```vue
<StarlightOpus1 :trigger-on="favourite" preset="twinkle">
  <UButton label="Favourite" @click="favourite = !favourite" />
</StarlightOpus1>
```

## Presets

- `wish`: a meteor leaves the press, swings up over the element and flares before it goes out. It lights the edge and the flakes it passes, and leaves a faint train that drifts out of shape. Flakes sink slowly and some come to rest on the top edge.
- `twinkle`: one glint at the press, a few smaller ones around it and a pinch of flakes.
- `constellation`: stars bloom in the sky behind the element, lines draw between them, and the figure falls apart into flakes.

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

- Flakes are capped at 340; everything is prerendered sprites on a 2D canvas.
- `starlight.ts` holds the API types and the canvas plumbing and is identical in every Starlight variant.
- The canvas is sized to the device pixel ratio only while the effect runs and released afterwards; the animation loop stops when nothing is left and on unmount.
- Paths, stars and dust keep to the part of the canvas that no ancestor clips. An ancestor with `overflow: hidden` close to the element leaves them less room.
- With `prefers-reduced-motion: reduce` a `twinkle` is a soft glow at the press and the other presets a glow of the outline; nothing moves.
