# Privacy mode · A

An account card with an eye. Closing it sends the account number and every amount up in smoke and leaves dots; opening it brings them back.

```vue
<PrivateBalanceA v-model:hidden="hidden" title="Everyday account" :balance="12480.55" :transactions="transactions" />
```

## How the smoke is used

- One `InkSmoke` round the card's content. Each value is a `SmokeValueA` that fires `vanish` with itself as `target`, from the side of the eye and later the further away it is, so the smoke travels through the card.
- Showing calls `end(target)` for each value, and one `swirl` curls off the eye.

`SmokeValueA` also works elsewhere, round any inline value inside an `InkSmoke`: `ink` (that `InkSmoke`'s ref), `hidden`, `from`, `intensity`, `dots`, `align`, `hiddenLabel`.

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model:hidden` | `false` | |
| `balance` | required | |
| `title`, `account` | `Account`, – | The account number is hidden too |
| `transactions` | `[]` | `{ name, detail?, icon?, amount }`, negative for money out |
| `currency`, `locale` | `EUR`, `en` | |
| `color` | highlighted text | Any CSS colour for the smoke |
| `intensity` | `1` | Amount of smoke, 0–2 |
| `balanceLabel`, `transactionsLabel`, `hideLabel`, `showLabel` | | Texts |

The number of dots is fixed, so it says nothing about the amount. Hidden values are read out as "Hidden" but stay in the DOM: this guards against someone looking along, not against inspection. With reduced motion everything fades at once.
