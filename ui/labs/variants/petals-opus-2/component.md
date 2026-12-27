# Bloom and petals · Opus 2: dandelion clocks

Dandelion clocks grow out of the outline like a small meadow. Every seed is drawn hair by hair, with its stalk and fruit, and lit by a low sun behind it. Loose seeds hang under their parasols and swing like pendulums, while the air streams round the element.

```vue
<PetalsOpus2 :trigger-on="subscribed" :preset="subscribed ? 'bloom' : 'scatter'" hold target="button">
  <USwitch v-model="subscribed" />
</PetalsOpus2>
```

## Presets

- `bloom` (default): stems shoot up from the press point on, and each closed tuft unfolds into a full globe. They fold up after about five seconds, or stay open with `hold`.
- `scatter`: a breath of wind from the left strips the globes seed by seed; the bare stems withdraw. A bare element grows its clocks in a hurry first.
- `settle`: a few seeds float down, stand on the top edge on their fruit and are lifted off again after a while.

`breeze` lets a loose seed drift past now and then while the element is on screen; nothing runs in between.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `'bloom'` | Preset for `triggerOn` and for `trigger()` without one |
| `color` | pale rose | Any CSS colour; the pale and deep tones are derived from it |
| `intensity` | `1` | Amount of flowers, 0–2 |
| `breeze` | `0` | How often a loose seed drifts past, 0–1 |
| `hold` | `false` | A bloom stays open until it is scattered or released; turning it off releases too |
| `spread` | `130` | Room in px around the element for what drifts away |
| `target` | first element | Selector inside the slot whose outline carries the effect |
| `disabled` | `false` | Ignore triggers and the breeze |

Events `start` / `end` (not for the breeze); exposed `trigger(origin?, { preset, color, intensity, target, hold })`, with `origin` in client coordinates (default: the last press within 800 ms), and `release()`.

## Notes

- `stage.ts` holds the canvas, loop and waiting; `render.ts` the WebGL2 shaders; `air.ts` the wind; `usePetalsOpus2.ts` the heads and the flight of the seeds.
- All instances share one WebGL2 context and copy their part onto their own 2D canvas; without WebGL2 only a soft halo is left. A held bloom that stands still needs no loop; an idle canvas is 0×0.
- Seeds well in front of or behind the focus are drawn small and spread through a round lens blur.
- With `prefers-reduced-motion: reduce` a still bloom, or seeds already standing on the edge, fades in and out, and the breeze is off.
