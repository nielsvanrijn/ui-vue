# Mail client

Marram, an invented desktop mail client: folders and labels, a message list grouped by day, and a reading pane with threads, poster proofs, an invitation, attachments and replies. What leaves the list says where it goes: sand is kept, fire is gone.

```vue
<MailClientScreen folder="inbox" @archive="save" @delete="remove" />
```

## Effects

| Action | Effect |
| --- | --- |
| Archive (row, toolbar, selection, `E`) | Sand dust `dissolve`: the row crumbles from the press and blows over the reading pane. A selection goes as one wave |
| Undo an archive (`Z`) | Sand dust `restore`: the gap opens and the grains rebuild the row |
| Delete (`Del`) | Fire embers, through `BurnRowA`: a front burns across the row. Undo runs it back |
| Empty trash | Rows that touch burn as one sheet, after a question. This can't be undone |
| Last message leaves the inbox | A raked sand garden draws itself in the reading pane (`SandGarden.vue`, plain SVG) |

Opening, starring, replying, moving to the inbox and sending have no effect.

## Props and events

| Prop | Default | |
| --- | --- | --- |
| `mail` | sample mail | `Mail[]`, newest first; see `data.ts`. Copied at the start |
| `user` | Ines Okafor | `{ name, email }` |
| `folder` | `inbox` | The folder that is open at first |
| `undo` | `8` | Seconds the undo stays; it waits while hovered or focused |

Events: `archive(ids)`, `delete(ids, forever)`, `undo(ids)`, `send({ to, subject, body })`.

## Keys

`J` / `K` next and previous, `E` archive, `Del` delete, `S` star, `U` unread, `X` select, `R` reply, `C` new message, `/` search, `Z` undo, `Esc` clears the selection. They work while the focus is inside the screen.

## Notes

- The effects run on copies of the rows (`MailEffects.vue`, `ghost.ts`), on a layer over the screen. Sand and flames can then cross the panes instead of stopping at the list's edge, and the list can close the gap meanwhile.
- With reduced motion rows fade, gaps close at once and the garden is there without being drawn.
