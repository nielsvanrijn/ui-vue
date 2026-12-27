# Freeze card · A

The freeze switch of a banking app. Switched on, the bank card loses its colour and ice grows over it from the side of the switch; switched off, the block cracks and bursts and the card is warm again.

```vue
<FrostBankCardA v-model="frozen" bank="Harbour" holder="Mila Jansen" last4="4821" expires="09/29" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `false` | The card is frozen |
| `bank`, `holder`, `last4`, `expires` | `Bank`, –, `0000`, – | Printed on the card |
| `network` | `i-logos-mastercard` | Iconify name of the network's mark |
| `color` | `#d23b12` | Any CSS colour for the card; its text is white |
| `label`, `frozenLabel`, `hint`, `frozenHint` | | Texts beside the switch |
| `ice` | `#7dd3fc` | Any CSS colour for the ice |
| `disabled` | `false` | |

Default slot: content under the switch, e.g. recent payments.

## The effect

One `Frost` round the card: `freeze` and `shatter` with the press on the switch as `origin`, `chill` 1 while frozen. A freeze retreats by itself after a few seconds, so it is renewed every 4 s while the card is on screen. Keep about 50 px free under the card for the icicles.

## Accessibility

A labelled switch, described by the hint; the card is one image whose name says that it is frozen. With reduced motion the ice is a still picture.
