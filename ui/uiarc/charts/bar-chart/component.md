# Bar chart

One measure across days with its average, after the [Bar chart](https://uiarc.dev/components/bar-chart) of Arc: the headline shows the average, or the bar under the pointer, and another range morphs the bars, the scale and the average line. Port of the MIT source.

```vue
<BarChart :data="days" label="Pages read" period="Nov 23–29, 2026" unit="pages" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `data` | required | `{ key, label, axisLabel?, value }[]`, the latest last; a key that stays keeps its bar, so use ISO dates or the like |
| `label` | required | What is measured; names the chart |
| `period` | required | The range on show, under the headline |
| `unit` | `''` | After each value |
| `averageLabel` | `Daily average` | Headline label at rest |
| `valueLabel` | `Total` | Headline label while a bar is scrubbed |
| `categoryLabel` | `Day` | First column of the table for screen readers |
| `showAverage` | `true` | The average as a dashed line |
| `height` | `176` | Height of the plot in pixels; the axis adds 26 |
| `formatValue` | grouped, whole | `(value) => string`, for values and ticks |

Colour: `--arc-accent` on any ancestor.

## Keyboard

Focus reads the latest bar. Left and down go to the previous bar, right and up to the next, Page Up and Page Down by seven, Home and End to the first and last, Escape returns to the average. By touch, drag sideways; vertical swipes scroll the page.

## Differences from the original

- **Font:** the headline is Geist on Arc's site; ours is the app's font, so it is a little wider.
- **Colours:** surfaces, text and borders follow Nuxt UI's tokens. In dark the average line, the baseline and the cursor are a little lighter.
- **Springs:** the collection's shared springs run slightly ahead of Motion's in the first 100 ms.
- An axis label slides along with its bar when that bar moves to another place.
- Without data, or with only zeros, the axis shows just the zero line; the original draws rows of rounded fractions.

## Limits

One series, from zero: values below zero draw no bar. The value axis is 52 pixels wide, so give large values a compact `formatValue`. Peaks under 4 get fractional ticks, which the default format rounds; pass a `formatValue` with decimals there. Every value is also in the hidden table, so very long ranges double the DOM. Not tested on a real phone or in Firefox.
