# Agent / Activity

What your agent did, inside the App Shell. Every step is a sentence with its app's logo and shows who let it happen (on its own or you approved). Steps are grouped by day, and each has Undo while it can still be taken back. The filter tabs are All / On its own / You approved / Undone, with counts. The work area on the right shows the open step: what happened, why it could (the rule, with a Permissions link) and how to take it back. Built from the public docs and the rendered live page.

## Files

- `AgentActivityScreen.vue`: the screen.
- `activity.ts`: types (`ActivityApp`, `ActivityItem`, `ActivityLabels`), `DEFAULT_LABELS`, `SAMPLE_APPS`, `sampleActivity(now)`, time helpers.

## Props

`apps`, `items` (newest first; pass a stable array), `defaultSelected` (default `'a1'`), `labels` (partial override of the texts), `loading`, `empty`.

## Emits

`undo(item)`, `openTask(task)`, `select(id)`, `navigate(label)`.

## Keyboard

`/` focuses search and Esc clears it. ↓ moves from search into the rows. J/K or ↑/↓ move between rows, Enter opens a row, U undoes. ←/→ switch the filter tabs.

## Checked

Compared at 1440×900 with the original in dark and light, including undo (strike-through, then Undone) and the detail panel. Motion was compared frame by frame (screenshot sequences and running animations, dark and light): the sliding tab fill, hover and focus states and the undo strike, fade and Undone pop now follow the original's timing.

Narrow widths (390, 768, 1024) were compared too: under 560px of page the times and the title go, the tabs scroll sideways without counts, search folds to an icon that opens over the tabs, row text wraps and Undo is icon-only.

## Open points

None known.
