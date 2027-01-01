# Sunburst

A hierarchy in rings, after the [Sunburst](https://uiarc.dev/components/sunburst) of Arc: click a segment and every arc swings around it as the new centre, with a breadcrumb back and a total that rolls. Own build from the public page and docs; it contains no Arc Pro source.

## Props

| Prop | Default | |
| --- | --- | --- |
| `data` | required | The root: `{ id, label, value?, children? }`; a branch is worth the sum of its children |
| `label` | required | Names the chart for screen readers |
| `formatValue` | `toLocaleString` | Values in the centre, legend, tooltip and table |
| `depth` | `3` | Rings around the centre at once; fewer levels fill the whole radius |
| `size` | `340` | Largest diameter in pixels; it shrinks with its container |
| `v-model:focus` | – | Id of the node in the centre |
| `defaultFocus` | the root | Id of the node in the centre at first, without the `v-model` |
| `legend` | `true` | The parts of the centre with their value and share |
| `emptyLabel` | `No data yet` | In the centre when the total is zero |

Ids must be unique in the whole tree: they let an arc morph between datasets.

The first four top level branches get a colour and their children step lighter; further branches are grey. Colours: `--arc-accent` and `--arc-series-2` to `--arc-series-4` on any ancestor.

## Keyboard

| Keys | |
| --- | --- |
| Tab | Highlights the first segment |
| Left, right | Previous or next segment with the same parent, round and round |
| Down, up | First child, or back to the parent |
| Enter, Space | Zooms into the segment |
| Escape, Backspace | Zooms out one level |

Breadcrumb and legend rows are buttons. When one of them leaves with the zoom, the keyboard focus goes to the chart.

## Differences from the original

- `onFocusChange` is the `update:focus` event, and `className` is Vue's own `class`.
- The tooltip and the breadcrumb move with CSS transitions.
- On touch, a tap on a segment without children shows its tooltip; a second tap hides it.
- Greys follow Nuxt UI's tokens, so they are slightly cooler in dark.

## Limits

- Parts without a positive value are left out.
- Parts that are gone in new data disappear at once; the rest morphs.
- Names only show where the arc can hold them; the legend, tooltip and table have them all.
- Comfortable up to about 150 segments in the outer ring. Not tested on a real phone or in Firefox.
