# Savings · A

A savings goal that is a tank. A deposit is held as liquid gold in the button until the bank confirms; then it runs out at the top of the button and into the tank right above it. The parts of the goal are marks on the tank, which the gold covers one by one, and at the goal it fills the whole card.

```vue
<LiquidSavingsGoalA
  v-model="saved"
  title="Lisbon in May"
  :goal="1400"
  :marks="[{ label: 'Flights', amount: 420 }, { label: 'Apartment', amount: 980 }]"
  :transfer="moveMoney"
/>
```

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `0` | What has been saved; changes once `transfer` resolves |
| `title`, `goal` | required | |
| `marks` | `[]` | `{ label, amount }`: parts of the goal, each at the height where it is covered |
| `amounts` | `[25, 50, 100]` | The last deposit is cut to what is still missing |
| `transfer` | – | `(amount) => Promise`, below zero for a withdrawal; rejecting leaves the level and shows the error |
| `currency`, `locale` | `EUR`, `en` | |
| `liquid` | `gold` | One of the effect's liquids |
| `addLabel`, `takeLabel`, `busyLabel`, `reachedLabel`, `reachedText`, `errorText` | | Texts |
| `disabled` | `false` | |

Events: `deposit(amount)`, `withdraw(amount)`, `reached`, `error(reason)`.

## The effect

Two `LiquidPool`s: the tank with `level`, and the button with `filled`. On a deposit the button drains towards its top edge and the tank's `inlet` lies right above the press; on a failure the gold draws back to where it was pressed. A withdrawal only lowers the tank. The amount changes at once, the metal follows.

Leave some room between marks, and keep the highest one below about 85% of the goal, where the title stands.

## Accessibility

The amounts are radio buttons, every mark says whether it is covered, and results are announced. With reduced motion the level is there at once.
