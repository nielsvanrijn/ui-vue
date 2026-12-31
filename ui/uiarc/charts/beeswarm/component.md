# Beeswarm

Every item as a dot, after the [Beeswarm](https://uiarc.dev/components/beeswarm) of Arc: dots are packed along one axis without overlap, flow to their new place on springs when the metric or the rows change, and a drag selects a range. Own build from the public page and docs; it contains no Arc Pro source.

## Props

| Prop | Default | |
| --- | --- | --- |
| `data` | required | `{ id, label, category, values, groups? }[]`, one per dot; stable ids let dots flow |
| `metrics` | required | `{ key, label, scale?, format?, formatTick? }[]`; `scale` is `'linear'` or `'log'` |
| `metric` | required | Key of the metric on the x axis |
| `categories` | required | `{ key, label, color? }[]`, the legend and the dot colours |
| `label` | required | Names the chart for screen readers |
| `groupBy` | `null` | Attribute in `groups` that splits the swarm into rows |
| `groupOrder` | – | Row order per attribute; other values follow in order of appearance |
| `v-model:brush` | `null` | `[from, to]` in metric units; a new metric clears it |
| `v-model:hiddenCategories` | `[]` | Keys of hidden categories |
| `summarize` | count | `(items, brushed) => string`, the live line above the plot |
| `height` | `340` | Height of the plot in pixels, shared by the rows; the axis adds 28 |
| `emptyLabel` | `Nothing to show` | Shown when every category is hidden |

Emits `brushChange(range, selected)` while brushing, and with `null` and an empty list when cleared.

Colours: `--arc-accent`, `--arc-series-2` to `--arc-series-4` on any ancestor, or `color` per category.

## Keyboard

Left and right step through the dots in value order, up and down go to the nearest dot in the row above or below, Shift with left or right selects a range, Home and End go to the lowest and highest value, Escape clears the dot and the range.

## Differences from the original

- `brush`/`defaultBrush` and `hiddenCategories`/`defaultHiddenCategories` are `v-model`s. Without a listener the prop is the initial value.
- `className` is Vue's own `class`.
- The tooltip keeps its text while it fades out, and glides with a CSS transition instead of a spring.
- Greys follow Nuxt UI's tokens, so they are slightly cooler in dark.

## Limits

Made for up to about 1,000 dots; each packing runs in script on the main thread. On a log axis zero and negative values lie on the left edge. Not tested on a real phone or in Firefox.
