# Ink and smoke · Opus 1

Billowing ink. The whole canvas is a small body of water (or air) simulated on the GPU: velocity on a coarse grid, ink on a fine one, carried with a sharp filter so thin filaments survive. The element stands in it as a solid obstacle. The ink is lit as a volume, with light from the top left, bright folds and self-shadow.

```vue
<InkSmokeOpus1 :trigger-on="incognito" preset="swirl" target="button">
  <USwitch v-model="incognito" />
</InkSmokeOpus1>
```

## Presets

- `drop`: ink wells up under the press, clear water follows and opens it into a ring, and jets break that ring into plumes that curl up.
- `swirl`: two trails run round the outline, spiral outwards and rise off in curls.
- `vanish`: holes eat into the element from the press outwards; exactly what the mask takes away turns into smoke on that spot and billows up.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes |
| `preset` | `'drop'` | Preset fired by `triggerOn` and by `trigger()` without one |
| `color` | `currentcolor` | Any CSS colour to tint the ink; by default it follows the text colour |
| `intensity` | `1` | Amount of ink, 0–2 |
| `spread` | `88` | Room in px around the element for the ink |
| `drift` | `0` | Threads of smoke, 0–1: two climb the sides, two leave the top edge. Runs only while the element is on screen |
| `target` | first element | Selector inside the slot whose outline carries the effect |
| `disabled` | `false` | Ignore triggers and stop the drift |

Events: `start` and `end` (nothing left to draw). Exposed: `trigger(origin?, { preset, color, intensity, target })` and `end()`, which brings a vanished element back; any trigger on a vanished element does so too, and `vanish` then does only that.

## Notes

- All instances share one WebGL2 context; without WebGL2 or half-float textures the ink is left out and only `vanish` still dissolves the element.
- The flow has one colour at a time: that of the latest burst.
- A vanished element keeps its place in the layout but is `visibility: hidden`, through an animation, so its own styles stay untouched.
- With `prefers-reduced-motion: reduce` a soft halo fades in and out, `drift` is a still halo and `vanish` a plain fade.
- `host.ts` (canvas, loop, colours, hiding and returning the element) is the same file in all three variants; only the engine differs.
