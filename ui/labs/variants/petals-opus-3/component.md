# Bloom and petals · Opus 3: climbing rose

A rose climbs round the element: its stems wind round the edge like round a rail, in front of it, over it and back behind, and carry leaves of three, tendrils, buds and full roses. Every petal and leaf is a curved surface lit from the front and by a low sun behind it. Loose petals are thin plates that glide, flutter and tumble in air that streams round the element.

```vue
<PetalsOpus3 :trigger-on="subscribed" :preset="subscribed ? 'bloom' : 'scatter'" hold target="button">
  <USwitch v-model="subscribed" />
</PetalsOpus3>
```

## Presets

- `bloom` (default): the stems grow both ways from the press point, leaves unfold behind their tips and roses open petal by petal. The vine withdraws after about five seconds, or stays with `hold`.
- `scatter`: a gust takes the roses apart from the outside in, along with a few leaves, and the stems withdraw. A bare element flowers in a hurry first.
- `settle`: a few petals, now and then a leaf, come down, rest on the top edge and are lifted off again after a while.

`breeze` lets a loose petal drift past now and then while the element is on screen; nothing runs in between.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `'bloom'` | Preset for `triggerOn` and for `trigger()` without one |
| `color` | warm rose | Any CSS colour; the pale and deep tones are derived from it |
| `intensity` | `1` | Amount of flowers, 0–2 |
| `breeze` | `0` | How often a loose petal drifts past, 0–1 |
| `hold` | `false` | A bloom stays open until it is scattered or released; turning it off releases too |
| `spread` | `130` | Room in px around the element for what drifts away |
| `target` | first element | Selector inside the slot whose outline carries the effect |
| `disabled` | `false` | Ignore triggers and the breeze |

Events `start` / `end` (not for the breeze); exposed `trigger(origin?, { preset, color, intensity, target, hold })`, with `origin` in client coordinates (default: the last press within 800 ms), and `release()`.

## Notes

- `stage.ts` holds the canvas, loop and waiting; `render.ts` the WebGL2 shaders; `air.ts` the wind and the flight; `usePetalsOpus3.ts` the vine and what grows on it.
- All instances share one WebGL2 context and copy their part onto their own 2D canvas; without WebGL2 only a soft halo is left. A held bloom that stands still needs no loop; an idle canvas is 0×0.
- Petals well in front of or behind the focus are drawn small and spread through a round lens blur.
- With `prefers-reduced-motion: reduce` a still bloom, or petals already lying down, fades in and out, and the breeze is off.
