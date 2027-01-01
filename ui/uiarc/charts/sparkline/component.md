# Sparkline

A compact trend beside a value, after the [Sparkline](https://uiarc.dev/components/sparkline) of Arc: scrub it and the cursor rides the line while the figures roll. Port of the MIT source.

## Props

| Prop | Default | |
| --- | --- | --- |
| `data` | required | Numbers in order, oldest first |
| `label` | required | What is measured; names the chart |
| `value` | – | Headline at rest; while scrubbing it shows the point under the cursor |
| `change` | – | Aside at rest, such as `+4.1%` |
| `tone` | `accent` | Colour of the change: `accent`, `success`, `warning` or `danger` |
| `width`, `height` | `160`, `52` | Proportions of the drawing; it fills its container |
| `labels` | – | One label per point, such as a date, shown while scrubbing |
| `formatValue` | grouped | `(value, index) => string` for a scrubbed point |
| `area` | `true` | Quiet fill under the line |
| `interactive` | `true` | Scrubbing; turn it off in dense tables to avoid many tab stops |

Colours: `--arc-accent` for the line, `--arc-success`, `--arc-warning` and `--arc-danger` for the change, on any ancestor.

## Keyboard

The plot is a slider. Left and right (or down and up) move one point, Page Up and Page Down about a sixth, Home and End go to the first and last point, Escape returns to the latest value.

## Differences from the original

- A change halfway through a morph keeps the speed of the line; the original starts again from standstill.

As on Arc's site, `tone` colours only the change and the line keeps the accent, although Arc's docs say both.

## Limits

Each chart has its own observers, so use it by the dozen rather than by the hundred. Not tested on a real phone or in Firefox.
