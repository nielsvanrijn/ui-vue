# Bloom and petals · Opus 1: cherry blossom

Clusters of cherry blossom open round the outline. Every petal is a curved surface with its own cup, curl, notch and veins, lit from the front and by a low sun behind it, so light shines through. Loose petals are thin plates in air that streams round the element: drag across the face and along it differ, which makes them glide, flutter and tumble by themselves.

```vue
<PetalsOpus1 :trigger-on="subscribed" :preset="subscribed ? 'bloom' : 'scatter'" hold target="button">
  <USwitch v-model="subscribed" />
</PetalsOpus1>
```

## Presets

- `bloom` (default): buds swell and open in clusters, starting at the press point. They close after about five seconds, or stay open with `hold`.
- `scatter`: a gust from the left bends the blossoms and takes them apart petal by petal. A bare element flowers in a hurry first.
- `settle`: a few petals come down, rest on the top edge and are lifted off again after a while.

`breeze` lets a loose petal drift past now and then while the element is on screen; nothing runs in between.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `'bloom'` | Preset for `triggerOn` and for `trigger()` without one |
| `color` | soft pink | Any CSS colour; the pale and deep tones are derived from it |
| `intensity` | `1` | Amount of flowers, 0–2 |
| `breeze` | `0` | How often a loose petal drifts past, 0–1 |
| `hold` | `false` | A bloom stays open until it is scattered or released; turning it off releases too |
| `spread` | `130` | Room in px around the element for what drifts away |
| `target` | first element | Selector inside the slot whose outline carries the effect |
| `disabled` | `false` | Ignore triggers and the breeze |

Events `start` / `end` (not for the breeze); exposed `trigger(origin?, { preset, color, intensity, target, hold })`, with `origin` in client coordinates (default: the last press within 800 ms), and `release()`.

## Notes

- `stage.ts` holds the canvas, loop and waiting; `render.ts` the WebGL2 shaders; `air.ts` the wind and the flight; `usePetalsOpus1.ts` the flowers.
- All instances share one WebGL2 context and copy their part onto their own 2D canvas; without WebGL2 only a soft halo is left. A held bloom that stands still needs no loop; an idle canvas is 0×0.
- Petals well in front of or behind the focus are drawn small and spread through a round lens blur.
- With `prefers-reduced-motion: reduce` a still bloom, or petals already lying down, fades in and out, and the breeze is off.
