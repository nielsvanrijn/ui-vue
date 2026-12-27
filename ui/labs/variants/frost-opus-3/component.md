# Frost · Opus 3: crystals and cold air

Faceted ice crystals in real 3D: crowns of six-sided needles stand up in clusters along the outline, rooted in a crust of rime, with a film of grown-together grains over the element. Cold air pours off it in a small fluid simulation in which the element is solid.

```vue
<FrostOpus3 :trigger-on="frozen" :preset="frozen ? 'freeze' : 'thaw'" target="button">
  <USwitch v-model="frozen" />
</FrostOpus3>
```

## Presets

- `freeze` (default): needles shoot up from the press point outwards while mist forms at the ice and sinks away under the element.
- `shatter`: a flash runs through the crystals and they tremble, then snap: needles and splinters spin away in a cloud of mist and diamond dust. Bare elements freeze over in a snap first.
- `thaw`: the needles shrink and drip from their tips, the film fades and the air turns warm, so the mist rises as steam.

`chill` keeps a light frost on the element while it is on screen; after a freeze the ice retreats to that level, and after a shatter or thaw it grows back.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `'freeze'` | Preset for `triggerOn` and for `trigger()` without one |
| `color` | `#7dd3fc` | Any CSS colour; the deep and light tones are derived from it |
| `intensity` | `1` | Amount of ice, 0–2 |
| `chill` | `0` | A light frost that stays while above 0, up to 1 |
| `spread` | `84` | Room in px around the element for the ice and its pieces |
| `target` | first element | Selector inside the slot whose outline (and border radius) carries the effect |
| `disabled` | `false` | Ignore triggers and the chill |

Events `start` / `end`; exposed `trigger(origin?, { preset, color, intensity, target })`, with `origin` in client coordinates (default: the last press within 800 ms).

## Notes

- The needles are instances of one mesh, lit per facet. The air runs on the CPU on at most 6,400 cells and is the only per-frame work there; it stops when the mist is gone.
- `stage.ts` (canvas, loop, colours, timing of freezing, breaking and melting) is the same file in all three Opus variants, so they can become engines of one component.
- All instances share one WebGL2 context and copy their part onto their own 2D canvas; without WebGL2 only a cold outline is left. Resting ice is drawn at half the frame rate, and an idle canvas is 0×0.
- With `prefers-reduced-motion: reduce` a trigger fades a still frost in and out and the chill is a still picture.
