# Sand inbox · A

A notification panel. A cleared row crumbles to sand from the press and blows off to the right, then the gap closes. Clear all runs down the list as one wave; undo brings every cleared row back from its grains.

```vue
<SandInboxA v-model="notices" @dismiss="archive" @restore="unarchive" />
```

## How the sand is used

- One `SandDust` for the whole list, with each row as the burst `target`, so rows share one wind and one canvas.
- The model leads: a row that leaves `v-model` (from here or from outside) gets `dissolve`; one that returns while its undo is still open gets `restore`.
- A cleared row stays in the DOM, hidden and without height, until the undo has passed. Rows have the panel's colour as background, so the whole row turns to sand and not just its text.

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | required | `{ id, title, body?, time?, icon?, color?, unread? }[]` |
| `title` | `Notifications` | |
| `clearLabel` | `Clear all` | |
| `undo` | `7` | Seconds the undo stays; it waits while hovered or focused. 0 leaves it out |
| `intensity` | `1` | Amount of sand and strength of the wind, 0–2 |
| `color` | own colours | Any CSS colour for the sand |
| `emptyTitle`, `emptyText` | | Shown when the last row is gone |

Events: `dismiss(items)`, `restore(items)`. Slots: `item({ item })`, `empty`. Exposed: `clear()`, `undo()`.

Focus moves to the next row's close button, and back to the restored row after an undo. With reduced motion rows fade.

## Lighter version

On a slow device the sand is the lighter version and the undo ring runs down in small steps.
