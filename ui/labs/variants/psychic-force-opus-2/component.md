# Psychic force as silk

An original effect. The force is a fabric. Sheets of 5–17 fine threads follow a centre line on a flow field; each thread sits on a curved cross-section that turns along the sheet, so threads crowd together where the sheet folds and the folds light up by themselves.

```vue
<PsychicForceOpus2 :trigger-on="on" :preset="on ? 'lift' : 'pulse'" target="button">
  <USwitch v-model="on" />
</PsychicForceOpus2>
```

## Presets

- `pulse` (default): the silk round the element is blown open: two closed rings leave the press, take the shape of the outline and billow outwards.
- `lift`: two belts of silk circle the floating element, their far side passing behind it, with scarves above and a twisted stem of threads below.
- `focus`: fifteen sheets spiral into the press and wind into a spinning knot, which tightens and whips loose in all directions.

`aura` holds scarves that circle the element close to its outline, their tails lifting off, with motes sliding along the threads.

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

- `usePsychicForceOpus2(canvas, target, options)` is the composable behind it. It returns `trigger`, `setAura(level, { color?, target? })` (0 lets the aura die away), `stop` and `active`.
- Each sheet is one path with one gradient stroke, so the threads have no joints.
- The push, float and tremble are one additive animation on the target, so its own styles stay as they are; it is cancelled as soon as the element is at rest.
- The canvas is sized to the device pixel ratio only while something is drawn and released afterwards; the loop stops when nothing is alive and on unmount. A theme switch recolours a running aura.
- With `prefers-reduced-motion: reduce` a trigger is a brief glow of the outline and the aura a still one, without movement of the element.
- The canvas extends `spread` px past the wrapper: an ancestor with `overflow: hidden` will clip it.
- `field.ts` holds everything that isn't drawing (canvas, loop, colours, the springs on the element) and is the same file in all three Opus variants.
