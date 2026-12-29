# Streak counter · B

A habit tracker as a row of torches. Each pillar is as tall as its streak and is a toggle button for today: flames mean done, a glimmer means the streak still waits for today, no fire means there is no streak.

```vue
<HabitTorchesB v-model="habits" title="Sunday" />
```

## How the fire is used

- One `FireEmbers` round the row has a spot per pillar with its own `color` and room; `smoulder` is high when done (rising with the streak) and just above the glow when it is not.
- Lighting one plays `flare` and `blaze` while the pillar grows; undoing it plays `douse`.
- The last open habit sets off `ignite` and `blaze` along the whole row.
- The pillar is the spot's `target`, the button round it, of a fixed height, its `room`, so the flames survive the change in height.

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | required | `{ id, name, icon, streak, done, color? }[]` |
| `title` | `Today` | |
| `goal` | `30` | Streak at which a pillar is full height and burns hardest |
| `height` | `156` | Height in px of a pillar at the goal |
| `disabled` | `false` | |

Events: `toggle(habit)`, `complete()`. Slot: `header({ lit, total })`. Made for three to five habits.

Pillars are native buttons with `aria-pressed`; the summary under the title is announced. With reduced motion the edges glow and the pillars change height at once.
