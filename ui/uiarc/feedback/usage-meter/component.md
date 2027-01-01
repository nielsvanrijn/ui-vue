# Usage meter

Port of [Usage meter](https://uiarc.dev/components/usage-meter) from Arc by Elia Kuratli (MIT, `registry/components/usage-meter/`, and the rolling digit of `animated-counter/`).

A bar with what fills a fixed allowance, such as storage or seats. The legend shows the share of each category, the mark at the top how much is left. Past the limit the bar spans everything used, a marker stands at the limit and the overage is hatched.

```vue
<UsageMeter
  label="Team drive"
  unit="GB"
  :limit="15"
  :segments="[{ id: 'videos', label: 'Videos', value: 4.4 }, { id: 'designs', label: 'Designs', value: 5.2 }]"
/>
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `label` | required | What is measured |
| `segments` | required | `{ id, label, value }[]` in display order, up to four. Keep the ids stable, so segments move instead of being replaced |
| `limit` | required | In the same unit as the segments |
| `unit` | `''` | Shown after numbers |
| `decimals` | `1` | |
| `freeLabel` | `'Free'` | Legend label of what is left |
| `overLabel` | `'Over limit'` | Legend label of the overage |
| `warnAt` | `0.9` | Share of the limit from which it says "Almost full" |

Colours: `--arc-accent`, `--arc-warning` and `--arc-danger` on any ancestor.

## Keyboard

The legend is one tab stop. Arrows move between the items, Home and End go to the first and last, Enter and Space pin or unpin a category, Escape clears the pin. Pointing at the bar or the legend shows a category; on touch a tap on the bar pins it.

## Accessibility

The bar is an `img` with the whole state as text. Rolling numbers are hidden from screen readers, with plain text beside them. A new status and a growing overage are announced.

## Differences from the original

- **Motion** runs on `ui/uiarc/spring.ts` and CSS transitions with the same springs. A width that changes again halfway starts from rest, where the original keeps its speed.
- **Digits:** a wheel holds the two digits in view instead of all ten.
- **Segments** that were removed and come back grow from zero.
- **Font:** the large number is Geist on Arc's site; ours is the app's font, so it is a little wider.

## Limits

- The id `free` is taken by the last legend item.
- More than four segments have no colour of their own.
- Texts such as "used" and "Almost full" are fixed and in English, as in the original.
- Not tested in Firefox or on a real phone.
