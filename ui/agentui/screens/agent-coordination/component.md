# Agent / Coordination

A multi-agent kanban board inside App Shell Inset, with a column for every agent. Tasks glide from one agent to the next, wait for each other, and stop where they need your OK. A task opens in the work area; a new goal is planned by the lead and dealt out. Our own build from the public docs and the rendered live page.

## Files

- `AgentCoordinationScreen.vue`: the screen.
- `coordination.ts`: types (`CoordinationTask`, `CoordinationAgent`, `CoordinationStage`, `CoordinationStep`), `DEFAULT_AGENTS`, `DEFAULT_LEAD`, `blockers()`, clocks.
- `motion.ts`: `useBoardMotion`, the glides, the shrink into the done row and the deal.
- `StageMark.vue`: the 13px stage glyph and the progress ring.
- `sample.ts`: the demo's 21 tasks and `useSampleTeam()`, which plays the team.
- Reuses `agents/agent-board` (AgentMark), `navigation/dropdown-menu`, `feedback/empty-state`, `feedback/skeleton` and the shell's toast.

## Props

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `goal` | `string` | `''` | The board's title. Without a goal and tasks the field for one shows |
| `tasks` | `CoordinationTask[]` | `[]` | `{ id, title, description?, stage: 'planned' \| 'building' \| 'review' \| 'done', agent?, by?, waitsFor?, note?, needsYou?, startedAt?, elapsed?, steps? }`. The column follows `agent`; none (or an unknown one) is Unassigned. A done task folds into the foot of its agent's column, so give it back to its maker. Times are epoch ms, `elapsed` seconds. Pass a new array for every change |
| `agents` | `{ id, name, color? }[]` | Builder, Designer, Writer, Reviewer | A column each, in this order |
| `lead` | `{ id, name, color? }` | Lead | Its mark stands before the title; new tasks come out of it |
| `defaultOpen` | `string \| null` | `null` | The task open on the right at the start |
| `suggestions` | `string[]` | three goals | Under the goal field (ours) |
| `loading` / `empty` | `boolean` | `false` | Gray cards; the goal field |

Within a column: tasks that need your OK, then what is being worked on, what can start, and what waits.

## Emits

`goal(goal)`, `assign(task, agentId | undefined)`, `approve(task)`, `sendBack(task)`, `navigate(label)`.

Your answers show at once and hold until the next `tasks` array. After `goal` the board shows "Planning…" until `tasks` changes, so don't pass a new array in between.

## Keyboard and accessibility

- J / K go from card to card, column by column; Enter opens one. In the goal field Enter starts, Shift+Enter adds a line, Esc leaves it.
- Cards are buttons named with title, what they do or wait for, and agent. The Agent menu of an open task hands it over without dragging, also back to Unassigned.
- A polite live region says how many tasks are done and how many need your OK. Focus moves on when Approve disappears with its card, and into a strip's column when it unfolds.

## Motion

Cards glide in 600ms; a finished card shrinks into the done row over 600ms; a task that can go on fills up over 500ms; a new goal's cards come out of the lead's mark in 640ms, 90ms apart. A card that moves to a folded column shrinks into its strip. With reduced motion cards only change place.

## Widths

Columns are at least 186px; where they don't fit, columns fold into 44px strips (Unassigned first, then from the right; the open task's column and the strips you opened stay). A card can be dropped on a strip. At 560px of page and below the columns stack. At 900px of shell and below a task opens in the shell's drawer.

## Comparison with the original

Full screen at 1440 × 900 in light and dark: board, open task, Agent menu, loading, empty, dragging, approve, the done list, planning and the deal, plus 1024, 768 and 390px. Sizes, type, colours, timings and easings were measured on the rendered page.

- Texts and tasks are our own. The agents' pixel marks are our AgentMark, whose patterns differ slightly for Designer and Writer.
- The Agent menu also has Unassigned; the original's lists only the agents.
- "Cancel" shows only when there is a board to go back to; the original also shows it in its Empty state.
- Starting a goal closes the work area, so every column is in view while it is planned.

## Open points

- Right to left mirrors at 1440px, checked at rest only; the shell's drawers and the glides were not checked in it.
- Dragging uses the browser's own drag and drop, so it doesn't work by touch; the Agent menu does.
