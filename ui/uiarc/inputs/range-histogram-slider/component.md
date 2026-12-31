# Range histogram slider

Port of [Range histogram slider](https://uiarc.dev/components/range-histogram-slider) from Arc by Elia Kuratli (MIT, `registry/components/range-histogram-slider/`).

A range with two thumbs over a histogram of the data it filters. The bars and the track light up between the thumbs and are cut at the thumb itself. A press on the chart or the track springs the nearest thumb there; a drag past a limit stretches a few pixels; on release a thumb near a bar edge settles on it.

```vue
<RangeHistogramSlider v-model:value="range" label="Price per seat" :data="prices" :min="10" :max="390" :step="5" :bins="38" :format="v => `$${v}`" @value-commit="search" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `label` | required | Visible label; also names the thumbs |
| `data` | required | The raw values the bars count |
| `v-model:value` | | `[low, high]`, updated on every change |
| `defaultValue` | `[min, max]` | Range at the start without `v-model:value` |
| `min`, `max` | from the data | |
| `step` | `1` | |
| `bins` | `32` | Number of bars; keep it under about 60 |
| `snapToBins` | `true` | Settle on a bar edge within 9px |
| `minStepsBetweenThumbs` | `1` | |
| `format` | grouped number | Readout and spoken values |
| `thumbLabels` | `"<label>, minimum"`, `"<label>, maximum"` | |
| `name` | | Two hidden inputs for a form |
| `disabled` | `false` | |

Emits `valueCommit` with the range once a drag is released or a key changes it. `histogram(data, min, max, bins)` is exported from `histogram.ts`. Sizes: `--histogram-height` (76px), `--histogram-thumb` (22px), `--histogram-track` (4px).

## Keyboard

Arrows move one step, Shift + arrow and Page Up / Page Down go to the next bar edge, Home and End to the limits of that thumb.

## Differences from the original

- `value` with `onValueChange` is `v-model:value`; `onValueCommit` is the emit `valueCommit`; `className` is a plain `class`.
- Motion's springs are `ui/uiarc/spring.ts`, with the same stiffness and damping. The thumb's press scale is a CSS transition on the same curve.
- The root is a `group` named by the label.
- The original's docs say a thumb settles with the release velocity. Its code starts that spring at rest, and so does this one; the velocity only decides where the thumb lands.
