# Glitch · Opus 2

The control is a laser hologram. Its light is a wave: out of focus it shows diffraction fringes, out of phase it falls apart into speckle.

## Presets

- `glitch`: the reference beam is knocked; fringes breathe around the outline and close in on it, zone rings spread from the press and the two wavelengths separate.
- `boot`: the image comes out of the speckle while the fringes tighten onto the outline.
- `crash`: coherence is lost and the image dissolves into drifting grain, then finds its phase and locks with a glint.
- `scan`: foil light slides over a fine grating, each colour at its own angle. The element itself does not move.

```vue
<GlitchOpus2 :trigger-on="on" :preset="on ? 'glitch' : 'boot'" target="button">
  <USwitch v-model="on" label="Overclock" />
</GlitchOpus2>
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
