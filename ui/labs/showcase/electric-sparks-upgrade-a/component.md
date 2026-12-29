# Upgrade to Pro · A

An upgrade button that behaves like a capacitor. Pressing it starts the charge: colour rises through the face and the bolt cell while arcs build up along the edge. The charge holds at 82% until the payment settles, then goes off all round and the button stays in its upgraded state. A declined payment shorts out in the error colour and the button is ready for another try.

```vue
<ElectricUpgradeButtonA v-model:upgraded="isPro" description="€24 a month" :action="pay" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model:upgraded` | `false` | The upgraded state; set from outside it follows without sparks |
| `action` | – | `() => Promise`: the upgrade itself. Without it the button just charges for `duration` |
| `duration` | `1300` | Shortest charge in ms |
| `label`, `chargingLabel`, `upgradedLabel`, `errorLabel` | | First line per state; each has a matching `…Description` |
| `icon`, `upgradedIcon`, `errorIcon` | bolt, check, retry | Iconify names |
| `color`, `errorColor` | primary, error | Any CSS colour |
| `engine` | `'random'` | Pin one of the electric engines |
| `block`, `disabled` | `false` | |

Events: `start`, `upgrade`, `error(reason)`. Slot: `trailing` (idle arrow).

## The effect

`useElectric`: a small `burst` under the press, `setCharge` every frame while charging, `trace` + `burst` on success and `jolt` on a rejection. One engine per attempt.

State changes are announced; the button stays focusable and is `aria-busy` while charging. Reduced motion drops the tremble and transitions, the effect becomes a glow.

## Lighter version

On a slow device the sparks are the lighter version and the button fills at half the rate.
