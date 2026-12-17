# Agent / Inbox Board

Every background task your agents work on, as a board inside the App Shell. The columns are Needs you, Running and Done. Cards show the agent's mark, a ticking duration and the counts of sources and tools. The toolbar has scope tabs, an Agents filter, a Board/List switch and New task. A card opens in the work area with Approve / Reject (needs you), Retry (failed) or Open, the details and the "What it did" steps. An approved card first changes in place, then moves to its new column. Built from the public docs and the rendered live page.

## Files

- `AgentInboxBoardScreen.vue`: the screen.
- `inbox.ts`: types (`BoardTask`, `BoardTaskAgent`, `TaskStatus`, `TaskColumn`), `COLUMNS`, `columnOf`, `sampleTasks(now)`, helpers.
- Reuses `agents/agent-board` (AgentMark), `feedback/dialog`, `feedback/empty-state`, `feedback/skeleton`, `buttons/button`.

## Props

`tasks` (pass a stable array), `agents`, `defaultView` (`'board'` | `'list'`), `defaultOpen` (default `'migrate'`), `onOpen` (shows Open on running and done tasks), `loading`, `empty`.

## Emits

`approve(task)`, `reject(task)`, `retry(task)`, `create({ title, agent })`, `navigate(label)`.

## Keyboard

J/K move between cards and Enter opens one. In New task, ⌘/Ctrl+Enter creates the task.

## Checked

Compared at 1440×900 with the original in dark and light, board and list, and the approve flow.

## Open points

- The original's single work-area tab has a close ×. The shell hides it when `newTab: false` and there is one tab (shell change).
