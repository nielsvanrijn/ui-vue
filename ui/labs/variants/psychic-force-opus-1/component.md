# Psychic force as a lens

An original effect. Space itself bends. One fragment shader works out how a pressure wave, a point of gravity and a drifting aura bend the light round the element's outline. It cannot refract the page behind it, so it bends its own light: the aura, the outline's glow and the afterimages all warp as a wave passes.

```vue
<PsychicForceOpus1 :trigger-on="on" :preset="on ? 'lift' : 'pulse'" target="button">
  <USwitch v-model="on" />
</PsychicForceOpus1>
```

## Presets

- `pulse` (default): a ring leaves the press and grows round the whole element. Its brightness is a real caustic (the inverse of how far the wave spreads the rays), with a slight split of the colours, and it drags three faint afterimages of the outline along.
- `lift`: the element floats in a tall aura above a soft pool of light, with motes on tilted orbits that pass behind it.
- `focus`: streaks of light spiral into the press, close to an Einstein ring that warps the outline, tighten, and burst out in rays and a shockwave.

`aura` holds domain-warped noise that streams upwards off the outline: thin bright wisps in a violet haze, taller and brighter with the level.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `'pulse'` | Preset for `triggerOn` and for `trigger()` without one |
| `color` | `#8b5cf6` | Any CSS colour; the shadow side, warm side and core are derived from it |
| `intensity` | `1` | Strength of the force and amount of light, 0–2 |
| `aura` | `0` | A living aura while above 0, up to 1; it only runs while the element is on screen |
| `spread` | `84` | Room in px around the element for the canvas |
| `target` | first element | Selector inside the slot whose outline (and border radius) carries the effect |
| `disabled` | `false` | Ignore triggers and the aura |

## Events and methods

- `start` / `end`: drawing began / finished.
- `trigger(origin?, burst?)` (exposed): `origin` is `{ x, y }` in client coordinates; without it the force acts from the last press if there was one in the past 800 ms, otherwise from the element's centre. `burst` is `{ preset?, color?, target?, intensity? }`.

## Notes

- `usePsychicForceOpus1(canvas, target, options)` is the composable behind it. It returns `trigger`, `setAura(level, { color?, target? })` (0 lets the aura die away), `stop` and `active`.
- Every instance shares one WebGL context and copies its part onto its own 2D canvas, so many on a page never run into the browser's limit. Without WebGL only a glow of the outline is left.
- The push, float and tremble are one additive animation on the target, so its own styles stay as they are; it is cancelled as soon as the element is at rest.
- The canvas is sized to the device pixel ratio only while something is drawn and released afterwards; the loop stops when nothing is alive and on unmount. A theme switch recolours a running aura.
- With `prefers-reduced-motion: reduce` a trigger is a brief glow of the outline and the aura a still one, without movement of the element.
- The canvas extends `spread` px past the wrapper: an ancestor with `overflow: hidden` will clip it.
- `field.ts` holds everything that isn't drawing (canvas, loop, colours, the springs on the element) and is the same file in all three Opus variants.
