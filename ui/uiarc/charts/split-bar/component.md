# Split bar

One 100% bar split into shares, after the [Split bar](https://uiarc.dev/components/split-bar) of Arc: rest on a segment and it widens while the rest gives way, switch segments off in the legend and the others fill the bar. Labels stand inside a segment when they fit and under the bar on a leader line when they do not. Own build from the public page and docs; it contains no Arc Pro source.

```vue
<SplitBar v-model:hidden="hidden" title="Orders by channel" unit="orders" :segments="segments" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `segments` | required | `{ id, label, value, color? }[]` in display order; zero and negative values are left out, stable ids let the bar reflow |
| `title` | | Heading, and the accessible name unless `label` is set |
| `description` | | One line under the title |
| `format` | | `Intl.NumberFormatOptions` of the values, such as a currency |
| `unit` | | Word after the values, such as orders |
| `totalLabel` | `Total` | Readout when nothing is highlighted |
| `v-model:hidden` | | Ids that are switched off |
| `defaultHidden` | `[]` | Ids switched off at the start without `v-model:hidden` |
| `legend` | `true` | Each item toggles its segment and highlights it on hover |
| `locale` | `en-US` | |
| `label` | the title | Accessible name |

Colours: `--arc-accent`, `--arc-series-2` to `--arc-series-4` on any ancestor, then two neutrals for catch-all shares, or `color` per segment.

## Keyboard

On the bar the arrows go round the visible segments and read them out, Home and End go to the first and last, Enter or Space switches the highlighted one off, Escape clears it. Legend items are toggle buttons. The last visible segment stays on: its legend item shakes and the reason is announced.

## Differences from the original

- `hidden` with `onHiddenChange` is `v-model:hidden`; `className` and `style` are Vue's own.
- After a segment is switched off with the keyboard, the arrows go on from its place.
- A highlighted small segment always shows its name; in the original a borderline width can leave only the percentage.
- When even the percentages have no room under the bar, the smallest are left to the legend.
- Greys follow Nuxt UI's tokens, so they are slightly cooler in dark.

## Limits

Made for two to eight shares. A segment that is no longer in the data disappears at once; the others glide. Under a width of 540px the header stacks and the legend has two columns. Not tested on a real phone or in Firefox.
