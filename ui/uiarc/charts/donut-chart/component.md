# Donut chart

A Vue port of [Arc's donut chart](https://uiarc.dev/components/donut-chart) by Elia Kuratli (MIT). Arcs morph between datasets on springs, small parts join "Other", and the legend shows and hides segments.

## API

| Prop | Default | |
| --- | --- | --- |
| `data` | required | `{ key, label, value, color? }[]`; keep keys stable between datasets |
| `label` | required | Names the chart |
| `unit` | `''` | After values, and under the total |
| `formatValue` | grouped number | Centre, legend and table |
| `totalLabel`, `otherLabel`, `emptyLabel` | `'Total'`, `'Other'`, `'No data yet'` | |
| `size`, `thickness` | `208`, `24` | In px; the ring scales down to fit |
| `groupBelow` | `0.04` | Parts below this share join "Other", when at least two would |
| `maxSegments` | `6` | Counting "Other" |
| `v-model:active-key`, `defaultActiveKey` | `null` | Selected segment; hover and focus only preview |
| `v-model:hidden-keys`, `defaultHiddenKeys` | `[]` | Hidden segments |
| `legendAction` | `'toggle'` | `'select'` pins a segment instead of hiding it |
| `legend` | `true` | Without it the ring itself takes focus |

The figure is exposed as `root`. A click on the ring pins or unpins a segment.

## Keyboard

- Legend: arrows walk the rows and loop, Home and End jump, Enter and Space show or hide (or pin), Escape unpins.
- Ring without a legend: arrows walk the segments and announce them, Enter and Space pin, Escape clears.

## Differences from the original

- `activeKey` and `hiddenKeys` with their callbacks are `v-model:active-key` and `v-model:hidden-keys`; `className` is Vue's own `class`.
- Surfaces, text, borders and the neutral segments follow Nuxt UI's tokens; the centre is in the app's font instead of Geist.
- Legend rows open and close with a CSS transition on the original's spring curve.

## Limits

Meant for two to six parts. The last visible segment cannot be hidden.
