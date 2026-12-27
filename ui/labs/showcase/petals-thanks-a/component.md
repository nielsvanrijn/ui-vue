# Thank you · A

A tip for a creator. The send button flowers while the tip is on its way, a gust takes the petals, and they come to rest on the creator's card just as the tip is counted.

```vue
<PetalsTipA v-model="amount" title="Leave a tip" :creator="{ name: 'Mila Jansen' }" :supporters="1284" :send="pay" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model` | second amount | The chosen amount |
| `creator` | required | `{ name, tagline?, avatar? }` |
| `amounts` | `[3, 5, 10, 25]` | |
| `currency`, `locale` | `EUR`, `en` | |
| `title`, `description`, `label`, `sentLabel`, `errorText` | | Texts |
| `supporters` | – | Counts up when the petals land |
| `send` | – | `(amount) => Promise`; rejecting closes the flowers again and shows the error |
| `engine` | `random` | `blossom`, `rose`, or the other one with every tip |
| `color` | per engine | Any CSS colour for the flowers |
| `disabled` | `false` | |

Events: `sent(amount)`, `received(amount)` when the petals lie down, `error(reason)`.

## The effect

Two `Petals`, on the button and on the creator's card, that share one flower. `bloom` with `hold` on the press, fuller for a larger amount; `scatter` once the tip went through and the flowers are open; `settle` on the card. The confirmation doesn't wait for the flowers.

The amounts are radio buttons, and the received tip is announced. With reduced motion the flowers fade in and out.
