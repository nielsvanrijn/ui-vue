# Treemap

Parts of a whole as tiles, a port of the [Treemap](https://uiarc.dev/components/treemap) of Arc (MIT): the tiles squarify to the width, a click lets a branch grow to fill the view while its children open inside, the breadcrumb zooms back out, and another size or shading morphs every tile.

## Props

| Prop | Default | |
| --- | --- | --- |
| `data` | required | The root: `{ id, label, value?, color?, children? }`. A branch is the sum of its children; stable ids let tiles morph |
| `label` | required | What the whole is, for screen readers |
| `formatValue` | one decimal | Sizes on the tiles, in the total, the tooltip and the table |
| `colorLabel` | – | Names the shading measure, such as Growth. Leave it out for one depth |
| `formatColor` | one decimal | The shading measure |
| `colorDomain` | range of the leaves | `[lowest, highest]` of the shading measure |
| `v-model:focus` | – | Id of the node that fills the view |
| `defaultFocus` | the root | Where it starts without `focus` |
| `height` | `420` | Height of the tiles in pixels |
| `emptyLabel` | `No data yet` | Shown when every value is zero |

Colours: the first four branches take `--arc-accent` and `--arc-series-2` to `--arc-series-4`, set on any ancestor. A fifth and beyond stay neutral.

## Keyboard

The arrows go to the nearest tile on the top level in that direction, Home and End to the first and last, Enter or Space zooms into a branch, Escape or Backspace zooms out a level. Deeper tiles are reached by zooming in.

## Differences from the original

- `focus` and `onFocusChange` are `v-model:focus`; `className` is Vue's own `class`.
- A total that does not fit beside a branch's name goes away, where the original cuts the name down to a letter.
- After a breadcrumb is used, focus moves to the tiles instead of getting lost with the button.
- The tooltip keeps its text while it fades out. On touch, a tap outside closes it.
- On narrow screens the legend shrinks instead of wrapping.
- Greys follow Nuxt UI's tokens, so they are slightly cooler in dark.

## Limits

Comfortable up to a few hundred nodes: each frame of a zoom sizes the visible tiles. Not tested on a real phone or in Firefox.
