# Quote · A

An exchange price that holds for a moment, on a plate of liquid metal. When it runs out the metal breaks into beads and closes again under the new price; once you take it, the mercury turns to gold and the price stays.

```vue
<MercuryQuoteA v-model="amount" title="Euros to dollars" from="EUR" to="USD" :quote="fetchRate" :accept="exchange" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `1000` | Amount to exchange, in `from` |
| `quote` | required | `() => Promise<{ rate, id? }>`; rejecting shows that there is no price, with a way to try again |
| `accept` | – | `({ rate, id, amount, receives }) => Promise`; rejecting shows `errorText` and fetches a new price |
| `from`, `to` | `EUR`, `USD` | Currency codes |
| `hold` | `30` | Seconds a price holds |
| `renewals` | `5` | Times the price renews itself while nobody touches the component; then it waits for a press |
| `balance` | – | More than this can't be exchanged |
| `locale` | `en` | |
| `title`, `label`, `note`, `settledText`, `errorText` | | Texts |
| `liquid`, `settledLiquid` | `mercury`, `gold` | The metal while the price can change, and once it is settled |

Events: `quoted(quote)`, `expired(quote)`, `settled(deal)`, `error(reason)`. Exposed: `renew()`.

## The effect

One `MercuryBeads` round the price, with `press` off: only a new price breaks it. It breaks the moment the old price runs out, so the answer usually comes in while the metal is still away. A price that no longer holds is dull metal that stands still (`disabled`). The amount can be edited without a break, as the rate stays the same.

A press in the first half second of a new price is ignored, since it was meant for the one before. While the page is hidden nothing renews.

## Accessibility

New prices, the exchange and failures are announced; the seconds are not. The button keeps the focus through every state. With reduced motion the metal lights up instead of breaking.
