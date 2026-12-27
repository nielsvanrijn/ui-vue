# Streak counter · A

A daily streak card that gets hotter the longer the streak runs. Checking in lights today's token first; the card catches fire from that token a moment later and keeps burning at the level the streak has reached.

```vue
<StreakCardA v-model:streak="streak" v-model:checked="checked" :today="3" title="Dutch lessons" />
```

## How the fire is used

- `smoulder` on the card follows the streak: every tier has a `heat`, and the days in between move towards the next one.
- Check in: `ignite` round today's token (a small `FireEmbers` of its own), then `blaze` on the card, starting above that token.
- Reaching a new tier adds an `ignite` round the whole card.
- A streak that drops to 0 is put out with `douse`.

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model:streak` | `0` | Days in a row, today included once checked in |
| `v-model:checked` | `false` | Checked in today |
| `today` | required | Index of today in `days` |
| `title` | `Daily streak` | |
| `days` | Mon–Sun | Day names of the strip |
| `tiers` | Spark, Ember, Flame, Blaze, Inferno | `{ at, label, heat }[]`, lowest first |
| `icon` | `i-lucide-flame` | |
| `checkLabel` / `checkedLabel` | `Check in` / `Done for today` | |
| `color` | fire palette | Any CSS colour to tint the fire and the card |
| `disabled` | `false` | |

Events: `check-in(streak)`, `tier-up(tier)`. Slots: `title`, `action({ checked, checkIn })`. Exposed: `checkIn()`.

The card needs about 96 px of free room above it for the flames. With reduced motion the edge only glows and the check-in is immediate.
