# Levitating card · A

A kanban board whose cards float. A picked-up card rises in a spinning disc of dust, trails the pointer on a spring, and slams into its new place with a pulse that shoves the cards around it aside.

```vue
<PsychicBoardA v-model="columns" label="Sprint board" @move="save" />
```

`columns` is a `BoardColumn[]`: `{ id, title, color?, cards }`, with cards `{ id, title, code?, label?, assignee? }`. A move replaces the array, it never mutates it.

| Prop | Default | |
| --- | --- | --- |
| `v-model` | – | The columns with their cards (required) |
| `label` | `Board` | Accessible name |
| `color` | `#8b5cf6` | Any CSS colour for the force |
| `impact` | `1.5` | Strength of the landing and of the push on the neighbours, 0–2 |
| `disabled` | `false` | No moving |

- Events: `lift(card)`, `move({ card, from, to, index })` with column ids.
- Slot: `card({ card, lifted })` for the card's content; keep both states the same height.

## The effect

- The floating copy sits in two nested `PsychicForce` wrappers that fire `lift` by turns: one lift lands by itself after 2.5 seconds, so the next takes over and the disc keeps spinning for as long as the card is held.
- Every card has its own `PsychicForce`; on landing it fires `pulse`. The push on the neighbours is the board's own, falling off with distance.

## Input and accessibility

- Mouse: drag the whole card. Touch: drag by the grip, so the rest still scrolls the page. Escape cancels.
- Keyboard: Enter or Space on the grip lifts, the arrows move within and between columns, Enter or Space drops, Escape cancels. Every step is announced.
- With reduced motion the card follows directly and lands at once, with a brief glow.
- Columns sit side by side from 36rem of the board's own width and stack below it.
