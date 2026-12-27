# Pay button · A

A checkout button that carries the whole payment. It folds into a round spinner while the payment runs, turns green and draws its tick, then opens again to "Paid". A refused payment shakes and turns into a retry.

```vue
<PayButtonA :amount="120" :pay="submit" @success="next" />
```

## How the effect is used

The tick lands with a `pop` round the circle. Once the button is back at full width it becomes the launch pad: a `celebrate` leaves from its top edge and bursts over the order above it.

## Props

| Prop | Default | |
| --- | --- | --- |
| `amount` | – | |
| `currency`, `locale` | `EUR`, `en` | For `Intl.NumberFormat` |
| `pay` | – | Runs the payment and returns a promise: resolving celebrates, rejecting shows the error |
| `status` | – | `v-model:status`: `idle`, `processing`, `success` or `error`. Drives the button without `pay` |
| `label`, `paidLabel`, `errorLabel`, `processingText` | `Pay`, `Paid`, `Declined. Try again`, `Processing payment` | |
| `icon` | `i-lucide-lock` | |
| `palette` | success, warning, info, fuchsia | Shells |
| `engine`, `spread` | `random`, `220` | Passed to `Fireworks` |
| `disabled` | `false` | |

## Events

`pay` (pressed), `success`, `error(reason)` and `update:status`.

## Notes

- With `pay`, processing lasts at least 900 ms so the morph can be read.
- The button keeps focus throughout: it is `aria-disabled` and `aria-busy` rather than disabled, and ignores presses while processing and after success. Each state is announced.
- With reduced motion it changes state without the morph, and the effect shows soft glows.
