# Thank you · B

A thank-you card from a colleague. The cover swings open from the press, a rose climbs round the note and stays; "Send some back" lets a gust take its petals along.

```vue
<PetalsThankCardB from="Jonas Meijer" role="Platform team" to="Mila" message="…" @reply="thankBack" />
```

| Prop | Default | |
| --- | --- | --- |
| `from` | required | |
| `role`, `avatar`, `to`, `message` | – | |
| `title` | `Thank you` | Printed on the cover |
| `openLabel`, `replyLabel`, `repliedLabel` | | Texts |
| `v-model:open`, `defaultOpen` | `false` | |
| `v-model:replied` | `false` | Petals were sent back |
| `engine` | `rose` | `blossom`, `rose` or `random` |
| `color` | per engine | Any CSS colour for the flowers |
| `cover` | `#23463a` | Any CSS colour for the cover; its text is white |

Event: `reply`. Slots: default (the message), `cover`.

## The effect

Two `Petals` round the note: `bloom` with `hold` from the press once the cover is out of the way, `release()` when the card closes, and `scatter` on a reply; the last petals `settle` through the other one, whose air is still. A card that was answered opens without flowers. Keep about 30 px free around the card.

The cover is one button; focus moves to the note and back. With reduced motion the cover fades.
