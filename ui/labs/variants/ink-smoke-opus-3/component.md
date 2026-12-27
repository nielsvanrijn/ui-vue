# Ink and smoke · Opus 3

Suminagashi, the Japanese art of ink floating on water. Every ring is a set of closed lines moved by an incompressible current, so rings bend, stretch and thread between each other but never cross. Each has a crisp outer edge where the water pushes the ink together, and a soft wash inwards.

```vue
<InkSmokeOpus3 :trigger-on="incognito" preset="swirl" target="button">
  <USwitch v-model="incognito" />
</InkSmokeOpus3>
```

## Presets

- `drop`: ink and clear water well up in turn under the press; the rings spread, then a few whirls comb them into marbling.
- `swirl`: rings leave the outline itself, turn with the current around the element and are drawn out into curls.
- `vanish`: ring by ring the element turns into marbled ink from the press outwards, cut to its outline, and then drifts apart.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes |
| `preset` | `'drop'` | Preset fired by `triggerOn` and by `trigger()` without one |
| `color` | `currentcolor` | Any CSS colour to tint the ink; by default it follows the text colour |
| `intensity` | `1` | Amount of ink, 0–2 |
| `spread` | `88` | Room in px around the element for the ink |
| `drift` | `0` | Rings that leave the outline one by one and fade as they widen, 0–1. Runs only while the element is on screen |
| `target` | first element | Selector inside the slot whose outline carries the effect |
| `disabled` | `false` | Ignore triggers and stop the drift |

Events: `start` and `end` (nothing left to draw). Exposed: `trigger(origin?, { preset, color, intensity, target })` and `end()`, which brings a vanished element back; any trigger on a vanished element does so too, and `vanish` then does only that.

## Notes

- Lines gain points where they stretch, up to a fixed number per line, and are reused.
- Edges are drawn as vectors at full resolution; only the washes go through a small canvas.
- A vanished element keeps its place in the layout but is `visibility: hidden`, through an animation, so its own styles stay untouched.
- With `prefers-reduced-motion: reduce` a soft halo fades in and out, `drift` is a still halo and `vanish` a plain fade.
- `host.ts` (canvas, loop, colours, hiding and returning the element) is the same file in all three variants; only the engine differs.
