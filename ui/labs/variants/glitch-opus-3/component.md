# Glitch · Opus 3

A curtain of light stands on the outline, like an aurora. Its columns hang on springs tied to their neighbours, so a press plucks a wave that runs along the edge.

## Presets

- `glitch`: the curtain is plucked at the press and once more on the other side; columns of the live element slide and smear in two colours.
- `boot`: light rains down out of the curtain and the image fills in column by column.
- `crash`: the columns run out at the bottom, then shoot back up past their place and settle.
- `scan`: a gust passes from left to right. The element itself does not move.

```vue
<GlitchOpus3 :trigger-on="on" :preset="on ? 'glitch' : 'boot'" target="button">
  <USwitch v-model="on" label="Overclock" />
</GlitchOpus3>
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
