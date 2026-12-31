# Chord diagram

Flows between groups as ribbons around a ring, after the [Chord diagram](https://uiarc.dev/components/chord-diagram) of Arc: hover a group to isolate its ribbons, read both directions of a ribbon, and switch datasets to morph every arc. Own build from the public page and docs; it contains no Arc Pro source.

## Props

| Prop | Default | |
| --- | --- | --- |
| `groups` | required | `{ id, label, category? }[]`, in order around the ring |
| `matrix` | required | `matrix[i][j]` flows from `groups[i]` to `groups[j]`; the diagonal is ignored |
| `label` | required | What flows, for screen readers |
| `categories` | – | `{ id, label }[]`; the first four get a colour, and a legend names them |
| `formatValue` | `toLocaleString` | Flows and totals |
| `size` | `380` | Largest diameter in pixels |
| `v-model:active` | `null` | Id of the group that stays isolated |
| `legend` | `true` | Groups with what each sends |
| `emptyLabel` | `No flows yet` | Shown when every flow is zero |

An arc is as long as what its group sends. A ribbon takes the colour of the side that sends the most. Without `categories` everything has the first colour.

Colours: `--arc-series-1` to `--arc-series-4` on any ancestor.

## Keyboard

Left and right move between the groups, down and up walk the ribbons of a group with the largest first, Enter or Space keeps a group isolated or releases it, Escape steps back from a ribbon to its group and then clears.

## Differences from the original

- `active`/`defaultActive`/`onActiveChange` are `v-model:active`. It holds the group that is kept with a click or Enter; hover and focus isolate without changing it.
- `className` is Vue's own `class`.
- On touch a second tap on an arc closes it, and so does a tap beside the drawing.
- The tooltip glides with a CSS transition instead of a spring.
- Greys follow Nuxt UI's tokens, so they are slightly cooler in dark.

## Limits

Comfortable up to about 12 groups. Not tested on a real phone or in Firefox.
