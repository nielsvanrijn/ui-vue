# Race bar chart

A ranking over time, after the [Race bar chart](https://uiarc.dev/components/race-bar-chart) of Arc: bars overtake each other on springs, values count up, and a timeline plays, pauses and scrubs through the periods. Own build from the public page and docs; it contains no Arc Pro source.

## Props

| Prop | Default | |
| --- | --- | --- |
| `items` | required | `{ id, label, group? }[]` |
| `frames` | required | `{ period, values }[]`, one per period in order; a missing id counts as zero |
| `label` | required | What is ranked, for screen readers |
| `groups` | – | `{ id, label }[]`; the first four get a colour and a legend appears |
| `formatValue`, `formatTick` | compact number | Values on the bars, in the tooltip and the table; values on the axis |
| `bars` | `8` | Bars shown at once |
| `v-model:frame` | `0` | Index of the period; a new value glides the race there |
| `v-model:playing` | `false` | |
| `autoPlay` | `true` | Starts the first time it comes into view; not with reduced motion |
| `frameDuration` | `1400` | Milliseconds per period |
| `loop` | `false` | |
| `highlight` | – | Id of an item whose name and value stand out |

Colours: `--arc-series-1` to `--arc-series-4` and `--arc-accent` on any ancestor.

## Keyboard

Space or Enter plays and pauses (at the end: starts again), left and right step through the periods, up and down through the bars, Home and End go to the first and last period, Escape clears the reading.

## Differences from the original

- `frame`/`defaultFrame` and `playing`/`defaultPlaying` are `v-model:frame` and `v-model:playing`.
- On the timeline itself up and down step through the periods, as on any slider.
- A bar on its way up lies on top of the one it passes.

## Limits

Not tested on a real phone or in Firefox.
