# Frost · Opus 1: window frost

Frost ferns as they grow on a window. All tips advance together over a grid in which each branch claims its place, so feathers curl, branch and stop where they meet. Every barb is a small blade with a ridge and two facets that a slowly circling light catches one by one, over a grainy film of mist and a fringe of hoar outside the outline.

```vue
<FrostOpus1 :trigger-on="frozen" :preset="frozen ? 'freeze' : 'thaw'" target="button">
  <USwitch v-model="frozen" />
</FrostOpus1>
```

## Presets

- `freeze` (default): feathers grow in from the outline and corners, from the press point outwards, hold and retreat.
- `shatter`: cracks run out from the press, then the sheet breaks into panes that tumble in 3D with their own piece of the ferns, amid glittering dust. Bare elements freeze over in a snap first.
- `thaw`: the blades swell and melt; beads gather, and drops run down in fits and starts, wipe the frost off their path and fall from the lower edge.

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

- The whole pattern is grown once per freeze (up to about 14,000 blades) and uploaded; growing, melting and flying apart happen in the vertex shader, so a frame costs next to nothing on the CPU.
- `stage.ts` (canvas, loop, colours, timing of freezing, breaking and melting) is the same file in all three Opus variants, so they can become engines of one component.
- All instances share one WebGL2 context and copy their part onto their own 2D canvas; without WebGL2 only a cold outline is left. Resting ice is drawn at half the frame rate, and an idle canvas is 0×0.
- With `prefers-reduced-motion: reduce` a trigger fades a still frost in and out and the chill is a still picture.
