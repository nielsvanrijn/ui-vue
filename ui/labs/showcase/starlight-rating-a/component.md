# Star review · A

A review form in one card: stars, a comment field and a button.

```vue
<StarlightReviewA v-model="rating" v-model:comment="comment" title="How was your stay?" :submitted="sent" @submit="save" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `0` | The rating, 0 for none |
| `v-model:comment` | `''` | The comment |
| `title`, `hint` | `How was it?`, `Tap a star to rate` | Heading, and the line under it until a star is chosen |
| `labels` | five phrases | One per star, lowest first; their number sets the number of stars |
| `placeholder`, `prompts` | | Comment placeholder before rating, and one per rating |
| `commentLabel`, `maxlength` | `Your review`, `280` | Accessible name and limit of the comment |
| `submitLabel`, `submittedLabel` | | Button text |
| `submitted`, `loading`, `disabled` | `false` | Set by the parent; `submitted` locks the form |
| `color` | gold | Any CSS colour for the dust |

Emits `rate(rating)` and `submit({ rating, comment })`. Slots: `media` (above the title), `title`.

## The effect

- The stars light up one by one, each with a small `twinkle`; the chosen one gives the most. Their target is the comment field, so what falls that far settles on its top edge.
- A full score adds a `wish` with the card as its target: the last star leaves the card, lands on the top edge and skips along it.

## Accessibility

Native radio buttons in a fieldset: arrow keys choose, each star is read as "4 of 5 stars, Really good". With reduced motion the stars change without a pop and the effect is a brief glow.
