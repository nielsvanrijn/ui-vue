# Slope chart

Before and after for several items on two axes, after the [Slope chart](https://uiarc.dev/components/slope-chart) of Arc: lines draw in, labels of close values move apart with a hairline back to their point, and another dataset slides every line to its new slope. Port of the MIT source.

## Props

| Prop | Default | |
| --- | --- | --- |
| `data` | required | `{ key, label, start, end }[]`; stable keys let lines slide |
| `label` | required | Names the chart, the summary and the table |
| `startLabel`, `endLabel` | required | Headings of the two columns |
| `formatValue` | grouped | `(value) => string` |
| `formatChange` | the difference | `(change, item) => string`, for the tooltip |
| `height` | 44 per item | Height of the plot in pixels, at least 200 by default; the headings add 28 |
| `highlightKey` | `null` | The item the story is about, drawn in the accent |
| `v-model:activeKey` | `null` | The item in focus; the others fade |
| `ranks` | `true` | Rank movement beside each end value |
| `emptyLabel` | `No data` | Shown without items |

Colour: `--arc-link` on any ancestor.

## Keyboard

Focus reads the top item of the second column. Down and right go to the next item in that order, up and left to the previous one, Home and End to the first and last, Escape clears.

## Differences from the original

- `activeKey`/`onActiveChange` is a `v-model`. `className` is Vue's own `class`.
- A change halfway through a slide keeps the speed of every line; the original starts again from standstill.
- A new width places the lines at once; the original lets the hairlines glide there.
- The chart reserves its height before it is measured, so the page does not shift.

## Limits

Two moments and three to ten items. Labels need 20 pixels each: with a smaller `height` than that they run past the bottom. Long names are cut off; the tooltip and the table show them in full. Not tested on a real phone or in Firefox.
