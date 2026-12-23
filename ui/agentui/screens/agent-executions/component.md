# Agent / Executions

Every run of a team of agents as one waterfall on a shared timeline, inside the App Shell. A row per run (the agent's pixel mark and the run's title), a bar per run on a one-minute window with now two thirds along, and the open run in the work area: when it started, how long it took, its trigger and cost, what it waits on (Approve / Reject) or why it failed (Retry), its steps and its handoffs to and from other runs. Built from the public docs and the rendered live page.

## Files

- `AgentExecutionsScreen.vue`: the screen.
- `executions.ts`: types (`AexAgent`, `AexRun`, `AexStep`, `AexStatus`), `SAMPLE_AGENTS`, `createSample(t0)` (the scripted support team that plays on in real time) and the time / money helpers.

## Props

| Prop | Default | |
| --- | --- | --- |
| `title` | `'Support Ops'` | The team in the head |
| `agents` | sample agents | `{ id, name, color, model?, mark? }` |
| `runs` | the sample | `{ id, title, agent, trigger, start, end?, status, progress, dependsOn?, cost?, tokens?, steps?, error?, ask?, blockedBy?, activity? }`; times in epoch ms, `progress` 0–1. For a queued or blocked run `end` is its planned end, which sets the bar's length |
| `now` | the clock | Where the now line stands; without it the screen follows the clock once a second |
| `defaultOpen` | `'b1'` | Run open at the start; until it exists the newest running run stands in |
| `loading`, `empty` | | Gray rows and panel / "Nothing has run yet" |
| `workspace`, `user`, `active` | `active: 'Executions'` | Passed to the shell |

Run now is the shared Button (secondary, with its icon and label entrance on mount, as the original).

Emits: `approve(run)`, `reject(run)`, `retry(run)`, `runNow()`, `navigate(label)`. With your own `runs` the screen only emits; with the sample it also plays the result (approving or retrying starts the runs behind it, Run now adds a run).

Bars: done / running / waiting / failed in the agent's colour (running with a sweeping sheen and a breathing edge, waiting in amber up to now, failed in red), queued as an outline, blocked hatched. A run wholly left of the window keeps its time pinned to the left edge ("1m ago · 9s"); one past the right edge is pinned right. Labels flip in front of the bar near the right edge.

## Keyboard and accessibility

- The list is one tab stop: ↑/↓ move, Home/End go to the first / last run, Enter (or Space) opens the run, and again on the open run folds the work area away (focus stays on the row).
- Each row is named with the run, agent, status (with %), start time and what blocks it. The bars and the axis are `aria-hidden`.
- Runs that wait on you are announced in a polite live region. Rings show for the keyboard only.
- Live (`aria-pressed`) pauses the clock, the sheens and the twinkles. Reduced motion stops all animation and transitions; the clock still ticks.
- Past 120 runs only the rows in view (plus a margin) are rendered.

## Checked

Compared at 1440×900 with the original's full-screen page in dark and light: the start (five runs), the waiting run with its Approve card, the failed run with Retry, a blocked and queued runs, after Approve and Retry, and the Loading and Empty states. Header, row grid (250px names, 32px rows), axis ticks, dashed grid, now line with its dot, bar and label colours, panel layout (badge, dl, note card, steps with dots and line, handoffs) match closely. Motion was compared frame by frame (screenshot sequences and running animations, dark and light): the sample's clock, the order and moments runs start, wait and fail, the bar grow, the running sweep and glow, the live dot and the row entrance follow the original.

## Open points

- The sample is our own script with the original's runs and titles; it runs 1.6× faster than real time, as the original's preview does. A run that waits on you in the sample decides itself after about 5 s so the sample keeps playing (the original's preview does the same); real runs never do.
- Refund and Carrier show as queued before they start; the original only adds them when they start.
- Rows reorder by start time; a blocked run sits at now and so stays at the bottom.
- Running agent marks twinkle all nine squares (Handoff Swimlanes' `AgentMark`), as the original does.
- On narrow widths the names column slims (container query) and below 480px only "needs you" and "failed" keep their label; not compared against the original at those sizes.
