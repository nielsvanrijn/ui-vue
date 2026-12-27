# Privacy mode · A

An account card with an eye. Closing it sends the account number and every amount up in smoke and leaves dots; opening it brings them back.

```vue
<PrivateBalanceA v-model:hidden="hidden" title="Everyday account" :balance="12480.55" :transactions="transactions" />
```

## How the smoke is used

- Each value is a `SmokeValueA` with its own `InkSmoke`. Hiding fires `vanish` from the side of the eye, later the further away it is, so the smoke travels through the card.
- Showing calls `end()` on each value, and one `swirl` curls off the eye.

`SmokeValueA` also works on its own around any inline value: `hidden`, `from`, `color`, `intensity`, `spread`, `dots`, `align`, `hiddenLabel`.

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
