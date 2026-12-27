# Psychic force

An original effect. The force itself is never drawn; you see what it does to what's around the element. Two engines draw it, each on its own canvas stacked in the same box, and by default every preset goes to the engine made for it:

- `dust` (for `pulse`, `lift` and the aura): up to about 5,000 grains hang on springs in ordered shells round the element, in three dimensions and invisible until a force lights them up.
- `lens` (for `focus`): one fragment shader works out how a point of gravity bends the light round the element's outline; it bends its own light, so the outline's glow and the rays warp as the force passes.

An idle canvas is 0×0, so only the engine that fired holds pixels.

```vue
<PsychicForce :trigger-on="on" :preset="on ? 'lift' : 'pulse'" target="button">
  <USwitch v-model="on" />
</PsychicForce>
```

## Presets

- `pulse` (default): a front runs out from the press and throws every grain it crosses outwards, glowing; they swing back into their shells.
- `lift`: the shells tip over into a disc with ringlets that spins round the floating element, its far half hidden behind it.
- `focus`: streaks of light spiral into the press, close to an Einstein ring that warps the outline, tighten, and burst out in rays and a shockwave.

`aura` draws the shells in close and keeps a slow wave running through them; it crowds the grains into its crests, which makes the bright lines.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `'pulse'` | Preset for `triggerOn` and for `trigger()` without one |
| `color` | `#8b5cf6` | Any CSS colour; the shadow side, warm side and core are derived from it |
| `intensity` | `1` | Strength of the force and amount of light, 0–2 |
| `aura` | `0` | A living aura while above 0, up to 1; it only runs while the element is on screen |
| `engine` | `'auto'` | `'auto'` sends `focus` to `lens` and everything else, the aura included, to `dust`; `'lens'` or `'dust'` draws every preset and the aura in that engine |
| `spread` | `84` | Room in px around the element for the canvases |
| `target` | first element | Selector inside the slot whose outline (and border radius) carries the effect |
| `disabled` | `false` | Ignore triggers and the aura |

## Events and methods

- `start` / `end`: drawing began / finished.
- `trigger(origin?, burst?)` (exposed): `origin` is `{ x, y }` in client coordinates; without it the force acts from the last press if there was one in the past 800 ms, otherwise from the element's centre. `burst` is `{ preset?, color?, target?, intensity?, hold? }`; its preset also picks the engine.
- `release()` (exposed): lands a lift that was fired with `hold: true`. Without `hold` a lift lands by itself after about 2.5 seconds.

```ts
force.value?.trigger(undefined, { preset: 'lift', hold: true })
// … once it may come down
force.value?.release()
```

## Notes

- `useDustPsychicForce(canvas, target, options)` and `useLensPsychicForce(canvas, target, options)` are the engines, for drawing on a canvas of your own. Each returns `trigger`, `release`, `setAura(level, { color?, target? })` (0 lets the aura die away), `stop` and `active`.
- `field.ts` holds everything that isn't drawing (canvas, loop, colours, the springs on the element), shared by both engines.
- The dust is drawn in nine classes of light, one path each, so the number of strokes stays the same however many grains there are.
- Every lens shares one WebGL context and copies its part onto its own 2D canvas, so many on a page never run into the browser's limit. Without WebGL only a glow of the outline is left.
- The push, float and tremble are one additive animation on the target, so its own styles stay as they are; it is cancelled as soon as the element is at rest.
- A canvas is sized to the device pixel ratio only while something is drawn and released afterwards; the loop stops when nothing is alive and on unmount. A theme switch recolours a running aura.
- With `prefers-reduced-motion: reduce` a trigger is a brief glow of the outline, a held lift and the aura a still one, without movement of the element.
- The canvases extend `spread` px past the wrapper: an ancestor with `overflow: hidden` will clip them. What it draws fades out just before that edge.
