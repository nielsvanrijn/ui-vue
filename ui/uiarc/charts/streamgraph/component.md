# Streamgraph

Layers that flow over time on a wiggling baseline, after the [Streamgraph](https://uiarc.dev/components/streamgraph) of Arc: another range morphs every layer, pointing at a layer isolates it, and the tooltip reads every layer at that point. Port of the MIT source.

## Props

| Prop | Default | |
| --- | --- | --- |
| `data` | required | `{ key, label, axisLabel?, values }[]`, points in time; datasets of any length morph into each other |
| `series` | required | `{ key, label, color? }[]`, layers from the centre out: the first in the middle, the rest alternating above and below it |
| `label` | required | Names the chart for screen readers |
| `unit` | `''` | Unit after each value |
| `height` | `260` | Height of the plot in pixels; the axis adds 26 |
| `offset` | `wiggle` | `wiggle` keeps the slopes small, `silhouette` centres the stack, `zero` stacks from a flat baseline |
| `formatValue` | grouped | `(value, series) => string` for the tooltip and the table |
| `v-model:hiddenSeries` | `[]` | Keys of hidden layers; they thin to nothing and the rest close over them |
| `legend` | `true` | Layer toggles above the plot |
| `directLabels` | `true` | Names each layer at its thickest stretch when the text fits |
| `categoryLabel` | `Date` | First column of the table for screen readers |
| `emptyLabel` | `No data for this range` | Shown without points |

Emits `activeChange(index, seriesKey)` as the reading moves, with nulls when it leaves.

Colours: `--arc-accent`, `--arc-series-2` to `--arc-series-4` on any ancestor, or `color` per layer; from the fifth layer on they are greys.

## Keyboard

Focus reads the latest point. Left and right move through time, up and down move the layer in focus through the stack, Page Up and Page Down jump a sixth of the range, Home and End go to the first and last point, Escape clears.

## Differences from the original

- `hiddenSeries`/`defaultHiddenSeries` is a `v-model`; without a listener the prop is the initial value. `className` is Vue's own `class`.
- A change halfway through a morph keeps the speed of every layer; the original starts again from standstill.
- Up and down follow the order on screen, as the original's docs say; its source follows the order of `series`.
- A layer that joins later grows from nothing, and the stream closes to a hairline when nothing is left to show.
- Where two direct labels would touch, only the thicker layer keeps its name.
- The tooltip keeps its text while it fades out.

## Limits

Keep it to about eight layers. Negative values count as zero. Not tested on a real phone or in Firefox.
