# Agent / Inbox Board

Every background task your agents work on, as a board inside the App Shell. The columns are Needs you, Running and Done. Cards show the agent's mark, a ticking duration and the counts of sources and tools. The toolbar has scope tabs, an Agents filter, a Board/List switch and New task. A card opens in the work area with Approve / Reject (needs you), Retry (failed) or Open, the details and the "What it did" steps. An approved card first changes in place, then moves to its new column. Built from the public docs and the rendered live page.

## Files

- `AgentInboxBoardScreen.vue`: the screen.
- `inbox.ts`: types (`BoardTask`, `BoardTaskAgent`, `TaskStatus`, `TaskColumn`), `COLUMNS`, `columnOf`, `sampleTasks(now)`, helpers.
- `motion.ts`: `useFill` (the sliding tab and view fills) and `useFlip` (cards glide to their new place).
- Reuses `agents/agent-board` (AgentMark), `navigation/dropdown-menu`, `feedback/dialog`, `feedback/empty-state`, `feedback/skeleton`, `buttons/button`.

## Props

`tasks` (pass a stable array), `agents`, `defaultView` (`'board'` | `'list'`), `defaultOpen` (default `'migrate'`), `onOpen` (shows Open on running and done tasks), `loading`, `empty`.

## Emits

`approve(task)`, `reject(task)`, `retry(task)`, `create({ title, agent })`, `navigate(label)`.

## Keyboard

J/K move between cards and Enter opens one. In New task, ⌘/Ctrl+Enter creates the task.

## Checked

Compared at 1440×900 with the original in dark and light, board and list, and the approve flow. Motion was compared frame by frame (screenshot sequences and the page's running animations) in dark and light: entrance, tab and view fills, the Agents menu, hover, approve / stop / start, and the toasts.

- Columns, cards and list rows rise in 35ms apart; scope tabs and Board/List have a sliding fill; after Approve the card settles in place and then glides to its column.
- Approve, Reject and a new task show a short toast at the bottom ("Approved “…”"); Retry shows none, as on the original.
- The sample has the original's four agents (Builder, Reviewer, Ops, Writer); the list view has the original's group headers and row layout.
- New task is the shared Dialog with its screen options, contained at the screen's root. The layer fades in over 180ms over a 16% / 40% black backdrop, the card rises from `translateY(8px) scale(.98)`, and it closes at once. Its buttons use `:appear="false"`, so nothing blurs in. As measured on the original.
- The Board/List labels are the shared Tooltip below the button: 120ms `ease` fade and 2px drift after 400ms, 3px 7px padding and no shadow, as on the original.

## Open points

- Between Board and List the second label shows at once (Tooltip's skip-delay window), where the original waits 400ms for each; needs a skip-delay opt-out in `feedback/tooltip`.
