# Bloom and petals

Flowers open round the outline of any element, stay a while and drop their petals on a gust. Every petal and leaf is a curved surface with its own cup, curl and veins, lit from the front and by a low sun behind it, so light shines through. Loose petals are thin plates in air that streams round the element: drag across the face and along it differ, which makes them glide, flutter and tumble by themselves. Two engines grow it, and with `random` every bloom picks the other one.

## Engines

- `blossom`: clusters of cherry blossom with five thin, cupped, notched petals, stamens and a soft pink.
- `rose`: a rose climbs round the element: its stems wind round the edge like round a rail, in front of it, over it and back behind, and carry leaves of three, tendrils, buds and full roses in a warm rose.

Each engine draws on its own canvas, stacked in the same box; an idle canvas is 0×0. A held bloom, and a scatter of what is still open, stay with the engine that bloomed.

```vue
<Petals :trigger-on="subscribed" :preset="subscribed ? 'bloom' : 'scatter'" hold target="button">
  <USwitch v-model="subscribed" />
</Petals>
```

## Presets

- `bloom` (default): flowers open from the press point; blossom buds swell and open in clusters, rose stems grow both ways, unfold leaves behind their tips and open roses petal by petal. They go after about five seconds, or stay with `hold`.
- `scatter`: a gust takes the flowers apart petal by petal (roses from the outside in, along with a few leaves) and carries them off. A bare element flowers in a hurry first.
- `settle`: a few petals come down, rest on the top edge and are lifted off again after a while.

`breeze` lets a loose petal drift past now and then while the element is on screen; nothing runs in between. With `random` it follows the last pick.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `'bloom'` | Preset for `triggerOn` and for `trigger()` without one |
| `engine` | `'random'` | `'blossom'`, `'rose'`, or `'random'`, which never repeats the previous pick |
| `color` | per engine | Any CSS colour; the pale and deep tones are derived from it. Soft pink for `blossom`, warm rose for `rose` |
| `intensity` | `1` | Amount of flowers, 0–2 |
| `breeze` | `0` | How often a loose petal drifts past, 0–1 |
| `hold` | `false` | A bloom stays open until it is scattered or released; turning it off releases too |
| `spread` | `130` | Room in px around the element for what drifts away |
| `target` | first element | Selector inside the slot whose outline carries the effect |
| `disabled` | `false` | Ignore triggers and the breeze |

Events `start` / `end` (not for the breeze); exposed `trigger(origin?, { preset, color, intensity, target, hold })`, with `origin` in client coordinates (default: the last press within 800 ms), and `release()`.

## Lighter version

On a slow device (`ui/device.ts`, `?speed=low` on the site) the same flowers are drawn with less, chosen while nothing grows, so a bloom never changes on the way:

- a canvas density of at most 1.5 instead of 2, and at most 60 pictures a second;
- everything in focus: no blurred layers for petals far away or close by, and no glow on dark;
- roses of 12 petals, a little wider, with fewer leaves and longer stem pieces; blossom clusters stand further apart and have five stamens a flower;
- no petals on the finest grid.

Without WebGL 2 only a soft halo round the element is left, for a bloom and a scatter; `settle` and the breeze then show nothing. The element itself always works.

## Notes

- `stage.ts` holds the canvas, loop and waiting; `render.ts` the shared WebGL2 painter and shaders; `air.ts` the wind and the flight; `engine-blossom.ts` and `engine-rose.ts` what grows, with the petal shader of each.
- All instances share one WebGL2 context and copy their part onto their own 2D canvas; without WebGL2 only a soft halo is left. A held bloom that stands still needs no loop; it is drawn once more when the page comes back into view, as a phone may have dropped the picture.
- Petals well in front of or behind the focus are drawn small and spread through a round lens blur (`../lens.ts`, shared with confetti), only where one touches the layer. Small petals take a coarser grid.
- With `prefers-reduced-motion: reduce` a still bloom, or petals already lying down, fades in and out, and the breeze is off.
