# Brush chart

A Vue port of [Arc's brush chart](https://uiarc.dev/components/brush-chart) by Elia Kuratli (MIT). A long time series with an overview strip: drag the window to pan, its handles to resize, or across empty track to draw a new one. Zoomed out, a seven point average with its band replaces the raw line.

## API

| Prop | Default | |
| --- | --- | --- |
| `data` | required | `{ date: Date \| number, value: number }[]`, in ascending order |
| `label` | required | Names the chart |
| `unit` | `''` | After values in the tooltip and table |
| `formatValue`, `formatTick`, `formatDate` | grouped, compact, full date | Values, axis and dates |
| `annotations` | `[]` | `{ date, label, description? }[]`, markers on both charts |
| `v-model:range` | | `[start, end]` in epoch milliseconds; a new value glides the window there |
| `defaultRange` | whole series | First window without `v-model:range` |
| `minSpan` | 7 days | Smallest window in milliseconds |
| `height`, `overviewHeight` | `240`, `52` | In px |
| `emptyLabel` | `'No data yet'` | With fewer than two points |

The figure is exposed as `root`.

## Keyboard

- Plot: Left and Right move the crosshair, Page Up and Page Down by an eighth of the view, Home and End to the edges, Escape puts it away.
- Window: arrows pan by a tenth, with Shift or Page Up and Page Down by half; `+` and `-` zoom.
- Handles: arrows move the edge by a point, with Shift by ten.
- Window and handles: Home and End go to the start and end, Escape and `0` show the whole series. So does a double click.

## Differences from the original

- `range` with `onRangeChange` is `v-model:range`; `className` is Vue's own `class`.
- Surfaces, text and borders follow Nuxt UI's tokens.
- The tooltip keeps its text while it fades out; the original empties first and shrinks.
- A step of a handle past the end of the series stops there; in the original the other edge moves along.
- The hidden table follows the window once it rests, not on every frame.

## Limits

The value axis starts at zero, so it suits counts, not values below zero. Dates are read in UTC.
