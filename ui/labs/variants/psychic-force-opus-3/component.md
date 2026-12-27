# Psychic force in dust

An original effect. The force is never drawn; you only see what it does to dust. Up to about 5,000 grains hang on springs in ordered shells round the element, in three dimensions and invisible until a force lights them up.

```vue
<PsychicForceOpus3 :trigger-on="on" :preset="on ? 'lift' : 'pulse'" target="button">
  <USwitch v-model="on" />
</PsychicForceOpus3>
```

## Presets

- `pulse` (default): a front runs out from the press and throws every grain it crosses outwards, glowing; they swing back into their shells.
- `lift`: the shells tip over into a disc with ringlets that spins round the floating element, its far half hidden behind it.
- `focus`: all the dust swirls into the press, packs into one bright point, and is shot back out to where it belongs.

`aura` holds the shells draw in close and a slow wave keeps running through them; it crowds the grains into its crests, which makes the bright lines.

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

- `usePsychicForceOpus3(canvas, target, options)` is the composable behind it. It returns `trigger`, `setAura(level, { color?, target? })` (0 lets the aura die away), `stop` and `active`.
- Grains are drawn in nine classes of light, one path each, so the number of strokes stays the same however many there are.
- The push, float and tremble are one additive animation on the target, so its own styles stay as they are; it is cancelled as soon as the element is at rest.
- The canvas is sized to the device pixel ratio only while something is drawn and released afterwards; the loop stops when nothing is alive and on unmount. A theme switch recolours a running aura.
- With `prefers-reduced-motion: reduce` a trigger is a brief glow of the outline and the aura a still one, without movement of the element.
- The canvas extends `spread` px past the wrapper: an ancestor with `overflow: hidden` will clip it.
- `field.ts` holds everything that isn't drawing (canvas, loop, colours, the springs on the element) and is the same file in all three Opus variants.
