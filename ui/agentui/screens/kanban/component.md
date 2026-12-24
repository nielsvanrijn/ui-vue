# Kanban Board

An issue board inside App Shell Inset: columns by priority with cards you drag between them, a list view grouped the same way, scopes (All tasks, Open, Completed), a Filter menu to show or hide columns, Sort by (Manual, Title, Most comments), a New task window, and an open issue that takes the page with editable title and description, sub-issues, activity with a comment box and a details card whose status, priority, assignee, labels and project are menus. Our own build from the public docs and the rendered live page.

Blocks / Task Board was not reused: its columns are statuses with labels, assignees and a side panel, while this board's columns are priorities with a status line and counts per card.

## Files

- `KanbanScreen.vue`: the screen. Also exports `KANBAN_NAV` and `KANBAN_GROUPS` (the sidebar).
- `data.ts`: types, the sample columns and cards, `toIssue()` (fills in number, assignee, labels, project, sub-issues and activity for an open issue).

## Props

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `workspace` / `user` | | `'Acme'` / Alex Morgan | Passed to the shell; `user.name` signs your own activity |
| `columns` | `{ id, label, tone: 'low' \| 'medium' \| 'high' \| 'done' }[]` | Low, Medium, High priority, Completed | Tone picks the priority mark |
| `cards` | `{ id, column, title, description?, status?, comments?, attachments? }[]` | 11 issues | `status`: `review`, `attention`, `progress`, `fixed` |
| `loading` | `boolean` | | Gray cards (board) or rows (list) under the real column heads |
| `empty` | `boolean` | | "No tasks yet" with a New task button |

Events: `navigate(label)`, `create(issue)`, `open(issue)`.

The screen keeps its own working copy of the cards: drags, edits and new issues change it, and it resets when `cards` or `columns` change.

## Keyboard and accessibility

- Cards and rows are focusable buttons; Enter opens one. Closing the issue returns the focus to its card.
- Board / List is a radio group (←/→), the scopes a tab list; Filter and Sort are menus with checked items.
- ⌘Enter sends a comment, or creates the issue in the New task window; Esc closes the window.
- Status and priority marks are decorative; the status is written next to them.

## Motion

Columns and cards rise in 35ms apart; the + at the foot of a column fades in when the pointer is over the column; scopes and Board/List have a sliding fill; the open issue rises in; Filter and Sort are the shared drop-down menus. A dragged card fades in place and a 2px accent line shows where it lands; dropping it in another column, creating an issue and Copy link show a short toast. Esc closes the open issue. Reduced motion turns these off.

## Comparison with the original

Checked against the original's full-screen page (1440 × 900) in dark and light: board, list, Filter menu, an open issue, the New task window, loading and empty. Board, list and the issue page line up within a couple of pixels. Motion was compared frame by frame (screenshot sequences and the page's running animations) in dark and light: entrance, fills, menus, hover, the issue page, drag and the toasts.

Differences:
- The attachment glyph is Hugeicons `attachment`; the original's paperclip is not in the free set.
- The New task window's Status and Priority show no icons, and its expand button is left out.
- The New task window is the shared Dialog with its screen options: contained at the screen's root, so the overlay covers the whole screen. The layer fades in over 180ms, the card drops in from `translateY(-6px) scale(.98)`, and it closes at once, as measured on the original.
- Your own activity is signed with `user.name` ("moved it to high priority · just now"); the original's wording for these lines wasn't checked.

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view; the header wraps into path and tools and columns narrow as on the original.

## Open points

- Drag and drop is HTML5 drag only; moving a card by keyboard goes through the issue's Priority menu.
- Attach and Unsubscribe only show the control; Copy link copies the issue number and shows a toast.
