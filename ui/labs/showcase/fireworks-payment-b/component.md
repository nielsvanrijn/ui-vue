# Order receipt · B

An order confirmation that prints out of a slot, a few lines at a time. When the paper is out, a stamp comes down on the total.

```vue
<OrderReceiptB :items="items" :details="[{ label: 'Order', value: 'NL-20418' }]" description="We're packing it now." />
```

## How the effect is used

The stamp's impact sets it off: a `pop` round the stamp, then a `celebrate` launched from the printer slot into the room above the receipt. The stamp is a button, so pressing it celebrates again.

## Props

| Prop | Default | |
| --- | --- | --- |
| `items` | – | `{ name, detail?, price }[]` |
| `total` | sum of the items | |
| `currency`, `locale` | `EUR`, `en` | For `Intl.NumberFormat` |
| `title`, `description` | `Order confirmed`, – | |
| `details` | `[]` | `{ label, value }[]` under the total |
| `totalLabel`, `stamp` | `Total`, `Paid` | |
| `autoplay` | `true` | Print on mount; otherwise call `print()` |
| `palette` | success, warning, rose, info | Shells |
| `engine`, `spread` | `random`, `190` | Passed to `Fireworks` |

## Events, slots and methods

- `printed`: the paper is out and stamped.
- Default slot: extra content at the bottom of the paper.
- `print()` prints from the start, `celebrate()` fires only the fireworks.

## Notes

- The receipt's height is reserved while it prints, so the page doesn't move. Leave about 180 px above it for the shells.
- The confirmation is announced once the stamp is down.
- With reduced motion the stamped receipt is there at once, with the effect's soft glows.
