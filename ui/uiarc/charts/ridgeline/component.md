# Ridgeline

Overlapping distributions, one ridge per group, after the [Ridgeline](https://uiarc.dev/components/ridgeline) of Arc: pointing at a ridge lifts it above its neighbours and reads its quartiles, and another dataset morphs every curve. Port of the MIT source.

## Props

| Prop | Default | |
| --- | --- | --- |
| `series` | required | `{ id, label, values }[]`, one ridge each from top to bottom; `values` are raw observations |
| `label` | required | Names the chart for screen readers |
| `unit` | `''` | Unit after each value, such as `°` or ` ms` |
| `formatValue` | grouped | `(value) => string`, overrides `unit` |
| `domain` | from the data | `[number, number]`; fix it to keep the axis still across datasets |
| `overlap` | `2.4` | How far the tallest ridge rises into the rows above, in row heights |
| `rowHeight` | `30` | Height of a row in pixels |
| `bandwidth` | Silverman's rule | Smoothing in value units |
| `tint` | `true` | Shades each ridge by its median, with the scale under the axis |
| `v-model:active` | `null` | Id of the lifted ridge |
| `emptyLabel` | `No data yet` | Shown without values |

Colour: `--arc-accent` on any ancestor.

## Keyboard

Up and down lift the previous or next ridge, left and right move the reading along the axis by one step, Home and End lift the first and last ridge, Escape clears.

## Differences from the original

- `active`/`defaultActive`/`onActiveChange` is a `v-model`; without a listener the prop is the initial value. `className` is Vue's own `class`.
- A change halfway through a morph keeps the speed of every curve; the original starts again from standstill.
- After a tap the ridge stays lifted until the next tap elsewhere on the page.

## Limits

Each ridge is drawn with 96 points. Pass at least 20 observations per series; up to a few thousand is fine, as is up to about 20 rows. Not tested on a real phone or in Firefox.
