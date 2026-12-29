# Habit app

Dayloom, an invented habit tracker, on two iPhones that share one day: what you log on one phone shows up on the other. The left phone opens on Today, the right one on Streaks; both are the whole app, with tabs and an "Add a habit" sheet.

```vue
<HabitAppScreen moment="halfway" />
```

## Which effect fires when

| Action | Effect |
| --- | --- |
| Adding a glass or bottle | **Water splash**: a drop falls and splashes where it meets the water. At 2,000 ml the card itself spills over and drips; undo sends a ripple |
| Logging the run on Today | **Fire embers**: `flare` from the button, then `blaze` along the card, which then stays warm with a few embers. Undo douses it |
| Logging a habit on Streaks | **Fire embers**: `ignite` and `blaze` on its pillar. Pillars logged today keep a small flame |
| Closing the day's last habit | **Petals**: a sheet slides up and cherry blossom grows round it; "Close the day" lets a gust take it. The day gets a blossom in the week strip |

The other habits on Today are plain check rows. An effect plays only on the phone that was used, and so does the sheet.

## Props

| Prop | Default | |
| --- | --- | --- |
| `moment` | `halfway` | How far the day is at the start: `new`, `halfway` or `almost` (one glass left). Read once; change the `key` to start over |

## Notes

- `useHabitDay.ts` holds the day, `data.ts` the mock data.
- Below 760 px only the left phone is shown. The phones scale to the height they get.
- The clock in the mockup's status bar is fixed at 9:41.
- With reduced motion the effects are brief glows and still blossoms, and drops land at once.
- On a slow device the tab bar is nearly opaque instead of blurred, and the effects show their lighter versions.
