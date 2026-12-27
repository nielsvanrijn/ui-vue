# Star review · B

A rating summary (average, total, bars per score) with the user's own vote in its footer. The vote is something you see arrive.

```vue
<StarlightRatingSummaryB v-model="rating" :counts="[0, 1, 1, 3, 4]" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `0` | The user's own rating, 0 for none |
| `counts` | – | Ratings per score, from 1 star up, **without** the user's own; its length sets the number of stars |
| `label`, `ratedLabel` | `Tap to rate`, `Your rating` | Text beside the stars |
| `unit` | `ratings` | Noun after the total |
| `locale` | `en` | For the numbers |
| `disabled` | `false` | |
| `color` | gold | Any CSS colour for the dust |

Emits `counted(rating)` once the vote is in the bars. Slot `action({ rating })`: beside the stars.

## The effect

- Every vote is a `wish` with the bar of that score as its target. The bar, the total and the average change when the star lands; that moment is an estimate of its flight, as the effect has no landing event.
- Changing the vote takes it out of the old bar while the new star is on its way.
- A rating set from outside is counted at once, without the effect.

## Accessibility

Native radio buttons in a radiogroup; the new average is announced when the vote is counted. With reduced motion the bar glows and changes at once.
