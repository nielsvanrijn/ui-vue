# Agent / Memory

What an agent remembers about a person and their work, inside the App Shell. Memories are grouped under About you (applies everywhere) and one group per project, each row with its source glyph, the memory, where it came from, how often it was used and when. Saved and To review are tabs; memories the agent picked up on its own wait under To review until you keep them. A memory opens in the work area: its words (editable), Applies to, where and when it was learned, where it came from (the question and your words) and where it was used. Our own build from the public docs and the rendered live page.

## Files

- `AgentMemoryScreen.vue`: the screen.
- `memory.ts`: `AgentMemory` and friends, `DEFAULT_LABELS`, the sample, time and count formatting.

## Props

`memories` (left out: a sample whose agent recalls a memory every few seconds), `projects` (group order and Applies to choices), `defaultTab` (`'saved'`), `defaultSelected` (`'friday'`), `inboxCount` (5), `onOpenSource(memory)` (without it Open emits `navigate('Thread')` or `navigate('Agent Inbox')`), `workspace`, `labels`, `user`, `loading`, `empty`.

## Emits

`select(id)`, `create(memory)`, `change(memory)`, `forget(id)` (after the row has folded away), `restore(memory, index)`, `keep(id)`, `navigate(label)`.

## Keyboard and accessibility

- The list is a `role="tree"` with one Tab stop: ↑/↓/Home/End move, Enter/Space opens a row or folds a group, ←/→ fold and unfold (→ on an open group steps in, ← on a row goes to its group), Delete/Backspace forgets (or doesn't keep) with Undo for five seconds.
- J/K step through the rows anywhere on the screen while you're not typing, / focuses search (Esc clears, ↓ steps into the list), N opens the Remember line (Enter saves and clears, Esc closes).
- In the panel, Enter saves an edit and Esc puts the old words back. Applies to is an inline listbox (↑/↓, Enter, Esc).
- Rows are named in full; the faint columns are hidden from screen readers. A polite status region says what happened.

## Motion

Every 3.2 seconds the agent recalls a memory, in a fixed order: a purple sheen runs through its row, the glyph warms, the count ticks up and the time says now. New memories glide in. A forgotten one folds away to the side while the Undo toast shows, and the selection moves on. The tabs share a sliding fill. Nothing sweeps under reduced motion.

## Checked

Compared at 1440×900 with the original in dark and light (Saved, To review, loading, empty), plus J/K, Delete with Undo, Keep, Remember and the Applies to menu. Motion was compared frame by frame (recall, tabs, forget, keep, toasts) in dark and light.

## Open points

- Applies to is an inline listbox, built when portalled menus rendered unscaled in the docs stage. The stage now scales them, so it could become a Nuxt UI dropdown.
- Remember always adds to About you; there is no project choice on the line itself (change it in the panel).
- The narrow layouts (two-line rows below 560px, the sheet, the folded search below 400px) are not built; below 720px the source column hides and below 340px To review says Review.
- The list is not virtualised or memoised per row.
