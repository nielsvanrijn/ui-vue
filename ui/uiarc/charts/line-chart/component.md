# Line chart

One or more measures over time, after the [Line chart](https://uiarc.dev/components/line-chart) of Arc by Elia Kuratli: a gliding crosshair with a tooltip, series you can switch off, and lines that morph when the range changes. Port of the MIT source.

## Props

| Prop | Default | |
| --- | --- | --- |
| `data` | required | `{ key, label, axisLabel?, values }[]`; `values` maps series keys to numbers, a missing one counts as zero |
| `series` | required | `{ key, label, color?, dashed?, area? }[]`; stable keys let lines morph, `area` is on for the first |
| `label` | required | Names the chart, the summary and the table |
| `unit` | `''` | After values in the tooltip and table |
| `height` | `220` | Height of the plot in px; the width follows the container |
| `formatValue` | grouped | `(value, series) => string`, for the tooltip and table |
| `formatTick` | compact | `(value) => string`, for the axis |
| `v-model:hiddenSeries` | | Keys of hidden series |
| `defaultHiddenSeries` | `[]` | Hidden at first, without `v-model:hiddenSeries` |
| `loading` | `false` | Dims the lines while the next range loads; a skeleton without data |
| `emptyLabel` | `No data for this range` | Shown without points |
| `legend` | with more than one series | Series toggles above the plot |
| `categoryLabel` | `Date` | Heading of the first column in the hidden table, and part of the plot's name |
| `curve` | `smooth` | `smooth` never swings past the data; `linear` is straight |

`@active-change` gives `(index, datum)` as the crosshair moves and `(null, null)` when it leaves, for a headline as in the demo. The figure is exposed as `root`.

Colour: `--arc-accent` on any ancestor, or `color` per series.

## Keyboard

Focus and the first arrow key read the latest point. Left and down go back, right and up go forward, Page Up and Page Down by a sixth of the range, Home and End to the first and last, Escape lets go.

## Differences from the original

- `hiddenSeries` with `onHiddenSeriesChange` is `v-model:hiddenSeries`, `onActiveChange` is an event, `ref` is the exposed `root` and `className` is Vue's own `class`.
- Surfaces, text and borders follow Nuxt UI's tokens, so greys differ a little.
- Another range halfway through a morph keeps the speed of every point; the original starts again from standstill.
- The tooltip keeps its text while it fades out; the original jumps to the latest point first.

## Limits

Keep it to a few hundred points per series. Points are spaced evenly, whatever their dates. The area fills down to the bottom of the plot, also with values below zero. Not tested on a real phone, in Safari or in Firefox.
