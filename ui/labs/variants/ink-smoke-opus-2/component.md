# Ink and smoke · Opus 2

Silk smoke. Ink is a sheet, thinner than paper, in a 3D flow. The sheet is a grid of points that the flow stretches, twists and folds; each patch keeps its ink, so it is nearly clear where it is drawn out and dense where it folds or is seen edge-on. That gives the bright creases of incense smoke in a beam of light. No textures, no particles, no WebGL.

```vue
<InkSmokeOpus2 :trigger-on="incognito" preset="swirl" target="button">
  <USwitch v-model="incognito" />
</InkSmokeOpus2>
```

## Presets

- `drop`: a small sphere of ink rides a sinking vortex ring and opens like a jellyfish, then the rim grows fingers.
- `swirl`: three twisted ribbons wind round the outline and lift off.
- `vanish`: two veils exactly the size of the element take its place from the press outwards, part ways and fold up into the air.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes |
| `preset` | `'drop'` | Preset fired by `triggerOn` and by `trigger()` without one |
| `color` | `currentcolor` | Any CSS colour to tint the ink; by default it follows the text colour |
| `intensity` | `1` | Amount of ink, 0–2 |
| `spread` | `88` | Room in px around the element for the ink |
| `drift` | `0` | Slow twisting ribbons, 0–1: two along the sides, two from the top edge. Runs only while the element is on screen |
| `target` | first element | Selector inside the slot whose outline carries the effect |
| `disabled` | `false` | Ignore triggers and stop the drift |

Events: `start` and `end` (nothing left to draw). Exposed: `trigger(origin?, { preset, color, intensity, target })` and `end()`, which brings a vanished element back; any trigger on a vanished element does so too, and `vanish` then does only that.

## Notes

- Density is summed on a canvas of at most 1.5 px per CSS px and a capped size; when sheets cover a lot of it they are sampled a little coarser.
- One drop at a time per wrapper: a second press replaces the first. All sheets share the colour of the latest burst.
- A vanished element keeps its place in the layout but is `visibility: hidden`, through an animation, so its own styles stay untouched.
- With `prefers-reduced-motion: reduce` a soft halo fades in and out, `drift` is a still halo and `vanish` a plain fade.
- `host.ts` (canvas, loop, colours, hiding and returning the element) is the same file in all three variants; only the engine differs.
