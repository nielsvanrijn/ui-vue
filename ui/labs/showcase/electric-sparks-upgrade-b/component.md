# Upgrade to Pro · B

A pricing card you slide to upgrade. The slide drives everything: a line of current closes round the card from the top, the thumb crackles harder, and each feature lights up with a small spark as the slide passes it. At the end the whole card goes off and becomes the current plan. Let go early and it drains back.

```vue
<ElectricUpgradeCardB v-model:upgraded="isPro" plan="Pro" price="€24" :features="['Unlimited projects', 'Priority support']" @upgrade="pay" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model:upgraded` | `false` | The upgraded state; set from outside it follows without sparks |
| `plan`, `price`, `period`, `description` | `Pro`, `€24`, `/ month`, – | |
| `features` | `[]` | Lit one by one along the slide |
| `slideLabel`, `upgradedLabel`, `currentLabel` | | Rail text, rail text after, badge |
| `color` | primary | Any CSS colour |
| `engine` | `'random'` | Pin one of the electric engines |
| `disabled` | `false` | |

Events: `upgrade`, `cancel(level)`. Slot: `header` (replaces plan name, price and description).

## The effect

`useElectric` with several targets on one canvas: `setProgress` on the card, `setCharge` on the thumb, `tick` on each bullet, `fizzle` on the thumb when let go, `trace` + `burst` on the card at the end. One engine per slide.

## Keyboard

The thumb is a `slider`: arrows and Page Up/Down move it, End or Enter runs it to the end, Home, Escape or leaving it lets go.
