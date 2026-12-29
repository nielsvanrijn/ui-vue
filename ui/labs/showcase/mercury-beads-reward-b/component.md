# Reward · B

A thank-you after an order. Loose beads run together into a metal coupon; a press breaks it open over the code inside, and the metal gathers again as the copy button.

```vue
<MercuryRewardB v-model:code="code" value="€10" title="off your next order" note="Valid until 31 March" :claim="claim" />
```

| Prop | Default | |
| --- | --- | --- |
| `value` | required | The reward in a few characters |
| `title` | required | What it is for |
| `claim` | required | `() => Promise<string>` with the code; rejecting keeps the coupon closed and shows `errorText` |
| `v-model:code` | – | The code; set it for a reward that was opened before |
| `note` | – | Under the code, e.g. how long it is valid |
| `label`, `copyLabel`, `copiedLabel`, `errorText` | | Texts |
| `liquid` | `copper` | |

Events: `opened(code)`, `copied(code)`, `error(reason)`.

## The effect

One `MercuryBeads` for both buttons. It forms with `appear`, gives way under the finger with `press="dent"`, and breaks with `trigger` once the code is there. The coupon then makes way for the much smaller copy button, and the same beads close that one. Copying breaks it once more, lightly. Keep about 80 px free around it for the beads.

## Accessibility

Two real buttons; the focus moves from the coupon to the copy button, and the code and the copying are announced. Without access to the clipboard the code is selected instead. With reduced motion the coupon simply opens.
