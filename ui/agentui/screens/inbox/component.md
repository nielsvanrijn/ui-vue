# Agent / Inbox

What the orchestrator needs from you, one item at a time, inside the App Shell. The list on the left has Open and Done. The reading column shows the item: a decision (options with pros and cons, the recommended one picked), a pick (variants as sketched tiles), an approval (what will go out) or a question (an answer field with suggestions). Send confirms with a check that draws itself ("Sent – it'll take it from here"), then the row folds out of the list and the next item glides in. The work area is the Task panel: the task's goal, status, steps, artifacts and earlier decisions, with artifact tabs and a New tab. Our own build from the public docs and the rendered live page.

## Files

- `InboxScreen.vue`: the screen.
- `TaskPanel.vue`: the Task tab (goal, status pie, steps, artifacts, Decided).
- `Wireframe.vue`: the grey sketches in a variant's tile (`illustration`, `checklist`, `chart`, `list`, `table`).
- `inbox.ts`: types (`InboxItem`, `InboxOption`, `InboxTask`, `InboxAnswer`, `InboxLabels`), the sample items, tasks and artifacts, and the time helpers.
- Reuses `app-shell` (AppShell, ArtifactChips, useWorkArea), `feedback/empty-state`, `feedback/skeleton`.

## Props

`items` (pass a stable array; the screen follows it), `running` (3), `defaultTab` (`'open'` | `'done'`), `defaultSelected`, `tasks`, `artifacts`, `defaultOpenArtifacts`, `suggested`, `labels` (partial, e.g. for a translation), `workspace`, `user`, `loading`, `empty`.

## Emits

`decide(id, answer)`: `answer` is `{ option?, text? }` or `'approve'` / `'decline'`. Also `later(id)`, `reopen(id)`, `select(id | null)`, `navigate(label)` (sidebar, "Thread" from the empty state, "Tasks" from "You're all caught up"), `openArtifact(task, name)` and `artifactChange(name, artifact)`.

## Keyboard

- J / K: next and previous item, anywhere in the screen while you're not typing.
- ↑ ↓ Home End: move through the list (one Tab stop).
- 1 / 2 / 3: pick that option. Arrow keys move inside the options.
- Enter sends from anywhere, the reply field included. On an option, Enter picks it and sends.
- L: Later. R or /: the reply field. Esc leaves the field, or goes back to the list on a narrow screen.
- ← →: switch between Open and Done.

Later moves the item to the end of the list and shows a short "Moved to the end of the list" toast.

Focus moves to the item's heading after you send, choose Later or Reopen, and to "You're all caught up" once the list is empty. A polite live region reads "Sent. 4 left.", "Later. Next: …" and "Reopened. N open."

## Checked against the original

Compared at 1440×900 in dark and light: the decision, pick, approval and question items, the Done list and a done item, the send moment and the next item coming in, Loading and Empty. The layout, type sizes, colours and spacing match the measured values: a 320px list with 56px rows, a 24/32 heading in a centred column and a 13px Task panel. Motion was compared frame by frame against the original in dark and light (frame sequences plus the running animations): the item gliding in (420ms, 8px), the unread dot fading and shrinking after 600ms, picking an option (its pros and cons fold open), the send moment (ring pop, tick draw, text rising), the row folding out and the next item, Later with its toast, row hover and the sliding Open / Done fill. Switching Open / Done swaps the list without row animations, as on the original. Our own small differences:

- The kind icons come from Hugeicons and are close to the original's, not identical (pick and decision especially).
- The original's "You're all caught up" and the Done details of the other items weren't visible. Ours are built from the docs.

## Open points

- Artifacts open in the shell's read-only viewer. The docs describe an editable sheet, document and Finder-style folder, which the shell doesn't have yet (shell change).
- In the docs' full-screen stage, the Exit full screen button sits over the Data / Loading / Empty switch, and Esc leaves full screen before the screen sees it (docs app).
