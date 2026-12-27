# Glitch · Opus 1

The control is the picture on a cathode-ray tube, drawn by a beam that can lose its hold.

## Presets

- `glitch`: the horizontal hold slips twice; rows of the live element bend in a smooth curve and the colour guns drift apart while the beam keeps running.
- `boot`: the tube warms up: a dot stretches into a line, the line opens into the picture.
- `crash`: the picture folds into one bright line, shrinks to a dot, goes dark for a moment and opens again.
- `scan`: the beam walks down once, with the phosphor behind it still fading. The element itself does not move.

```vue
<GlitchOpus1 :trigger-on="on" :preset="on ? 'glitch' : 'boot'" target="button">
  <USwitch v-model="on" label="Overclock" />
</GlitchOpus1>
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Plays `preset` whenever this value changes |
| `preset` | `'glitch'` | `'glitch'`, `'boot'`, `'crash'` or `'scan'` |
| `color` | `#22d3ee` | Any CSS colour for the main light; the second one stays magenta |
| `intensity` | `1` | Strength of the light and the distortion, 0–2 |
| `spread` | `40` | Room in px around the element for the canvas |
| `target` | first element | Selector inside the slot for the element that carries the effect |
| `disabled` | `false` | Stop and ignore triggers |

Events: `start` and `end`. Exposed: `trigger(origin?, { preset, color, intensity, target })`, with `origin` in client coordinates; without it the last press within 800 ms counts.

## Notes

- The live element is distorted by a temporary SVG filter and a paused animation; both are removed at the end, so nothing stays on it.
- The light comes from one fragment shader. All instances share a single WebGL context and copy it to their own canvas, which is 0×0 while idle.
- With reduced motion, or without WebGL, it is one soft fade of the outline.
