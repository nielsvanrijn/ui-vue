# Pause subscription · B

Upcoming payments as tiles. Press a month to freeze it, press it again and it drips free; the total for the period follows. With a mouse you can drag across several months.

```vue
<FrostPauseMonthsB v-model="paused" from="2027-01" :price="29" :locked="['2027-01']" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `[]` | The paused months, as `"YYYY-MM"` |
| `from` | required | First month shown, as `"YYYY-MM"` |
| `count` | `6` | Months shown |
| `price` | required | Price per month |
| `currency`, `locale` | `EUR`, `en` | |
| `max` | `3` | Most months that can be paused |
| `locked` | `[]` | Months that can't be changed any more |
| `lockedLabel`, `pausedLabel` | `Paid`, `Paused` | |
| `ice` | `#7dd3fc` | Any CSS colour for the ice |

Event: `limit` when one more than `max` is asked for; that tile only shivers.

## The effect

One `Frost` per tile, all on the effect's shared WebGL context: `freeze` from the pointer, `thaw` on release, `chill` 1 while paused. A freeze retreats by itself after a few seconds, so paused tiles on screen are renewed every 4 s.

## Accessibility

Toggle buttons with the full month, year and price as name, and a status line for the amount or the limit. Touch only taps, so the page still scrolls. With reduced motion the ice is a still picture.
