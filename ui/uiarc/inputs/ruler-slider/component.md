# Ruler slider

Port of [Ruler slider](https://uiarc.dev/components/ruler-slider) from Arc by Elia Kuratli (MIT, `registry/components/ruler-slider/`, with the digit wheel of `animated-counter`).

A value picker shaped like a tape measure: the ruler slides under a fixed needle. Drag it, flick it to let it coast onto a tick, tap a spot to bring it to the needle, or scroll sideways on a trackpad. Each digit of the readout rolls on its own column.

```vue
<RulerSlider v-model:value="weight" label="Weight" unit="kg" :min="40" :max="140" @value-commit="save" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `label` | required | Visible label; also names the control |
| `v-model:value` | | Changes with every tick that passes the needle, also while coasting |
| `defaultValue` | `min` | Value at the start without `v-model:value` |
| `min`, `max` | `0`, `100` | |
| `step` | `1` | Value of one small tick; the tape always rests on one |
| `largeStep` | `step * majorEvery` | Distance of Page Up, Page Down and Shift + arrow |
| `majorEvery` | `10` | Small ticks between labelled ticks |
| `spacing` | `10` | Pixels between small ticks |
| `format` | grouped number | Readout, tick labels and spoken value |
| `unit` | | After the readout, also spoken |
| `name` | | Hidden input for a form |
| `disabled` | `false` | |

Emits `valueCommit`: after a drag or flick once the tape rests, after a tap, scroll or key as soon as the goal is known. Height: `--ruler-height` (4.5rem).

## Keyboard

Arrows move one tick, Shift + arrow and Page Up / Page Down one labelled tick, Home and End go to the ends.

## Differences from the original

- `value` with `onValueChange` is `v-model:value`; `onValueCommit` is the emit `valueCommit`; `className` is a plain `class`.
- Motion's springs are `ui/uiarc/spring.ts` with the same stiffness and damping; the throw uses the same formula, power and time constant.
- A tape that is caught while coasting lands on a tick when the page takes over the touch to scroll. In the original it stays between two ticks.
- A tape that coasts out of view arrives at once, so the value is not left waiting.
- A digit wheel has two faces instead of ten.

## Limits

Only labelled ticks are elements; keep them to a few hundred. Not tested on a real phone.
