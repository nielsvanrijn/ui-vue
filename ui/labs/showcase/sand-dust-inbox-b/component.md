# Sand inbox · B

A stack of notifications, one at a time. Swipe the front card aside, press its close button or Delete: it crumbles on the spot while the next card moves up and shows through the holes. Bring back rebuilds the cards one by one, last cleared first.

```vue
<SandStackB v-model="cards" @dismiss="archive" @restore="unarchive" />
```

## How the sand is used

- One `SandDust` around the stack; the card is the burst `target`, and `dissolve` starts where the pointer let go.
- A light `gust` marks the point past which letting go clears the card.
- Cleared cards stay in the DOM, hidden, as far as `history` reaches. Shadows are separate elements, so they fade instead of being cut off with the card.

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | required | `{ id, app, title, body?, time?, icon?, color? }[]`, front card first |
| `label` | `Notifications` | Accessible name |
| `depth` | `3` | Cards that show |
| `history` | `10` | Cards that can be brought back |
| `intensity` | `1` | Amount of sand and strength of the wind, 0–2 |
| `color` | own colours | Any CSS colour for the sand |
| `emptyText` | `No new notifications` | |

Events: `dismiss(item)`, `restore(item)`. Slots: `card({ item })`, `empty`. Exposed: `dismiss()`, `undo()`.

Only the front card takes focus and clicks. With reduced motion cards fade.
