# Sankey flow

Flows between stages as ribbons, after the [Sankey flow](https://uiarc.dev/components/sankey-flow) of Arc: particles drift along each ribbon, and hovering a node or ribbon pours its share through the whole journey, back to the sources and on to the last stage. Own build from the public page and docs; it contains no Arc Pro source.

## Props

| Prop | Default | |
| --- | --- | --- |
| `nodes` | required | `{ id, label, column? }[]`, in the order they stack; `column` defaults to the distance from a source |
| `links` | required | `{ source, target, value }[]`; a node's value is the larger of what flows in and out |
| `label` | required | Names the chart for screen readers |
| `columns` | `[]` | Stage names above the columns; hidden when one does not fit, and upright |
| `unit` | `''` | After values in the tooltip and the table |
| `totalLabel` | `the total` | What the first stage adds up to, as in "21% of entries" |
| `formatValue` | `toLocaleString` | Values on nodes, in the tooltip and the table |
| `height` | `340` | Height of the plot; upright at least 480 |
| `v-model:particles` | – | Particles along the ribbons |
| `defaultParticles` | `true` | Particles at first, without the `v-model` |
| `particleToggle` | `true` | The Flow button under the plot |
| `emptyLabel` | `No flows yet` | Shown when there are no positive links |

The first four sources get a colour, and a trace that starts at one of them takes it over; all other traces use the accent.

Colours: `--arc-accent` and `--arc-series-2` to `--arc-series-4` on any ancestor.

## Keyboard

Tab highlights the first node, up and down move within a stage, left and right go to the nearest node in the stage before or after, Home and End go to the first and last stage, Escape clears. Below 420 px wide the diagram is upright and the arrows turn with it.

## Differences from the original

- `onParticlesChange` is the `update:particles` event, and `className` is Vue's own `class`.
- Upright, labels make room for each other by their measured width, so that a short last node does not cut its name off.
- Nodes can be hit 3 px outside their edge.
- The tooltip glides with a CSS transition, and lists at most five flows.
- Greys follow Nuxt UI's tokens, so they are slightly cooler in dark.

## Limits

- A trace assumes that each node mixes what reaches it. That suits totals, not the exact path of one person.
- Links that run back to an earlier stage are left out.
- Nodes and links that are gone in new data disappear at once; the rest morphs.
- Comfortable up to about 12 nodes per stage. Not tested on a real phone or in Firefox.
