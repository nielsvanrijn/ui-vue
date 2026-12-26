# Run Inspector

A live trace of a multi-agent run: a header with the goal, agent count, running count and cost; a facts card (duration, cost, tokens, model calls, tool calls, errors); and a tree of agent cards – the orchestrator, a supervisor beside it on a dashed line, and sub-agents below – each with a trace of its calls drawn as bars on the agent's own time. Our own build from the original's public docs and its rendered preview (`tier: 'pro'`).

## API

- **Props:** `run` (`RunSpan` tree: `id`, `kind` agent / model / tool, `name`, `model`, `icon`, `status` queued / running / done / failed, `start`, `end`, `tokens`, `cost`, `args`, `output`, `error`, `children`), `supervisor?`, `now?` (the run's clock; without it the block ticks while something runs), `startedAt?`, `selected` (`v-model:selected`, an agent id), `call` (`v-model:call`, a call id), `formatCost`.
- **Emits:** `update:selected`, `update:call`.
- Picking an agent fades the others and fills the facts card with that agent's numbers. Opening a call shows its tool or model, status, error or output, arguments, tokens and cost. Cards with more than five calls show four and a "+N more" button.

## Keyboard and accessibility

Cards and call rows are buttons (`aria-pressed` / `aria-expanded`); the sub-agent fold is a button with `aria-expanded`. Focus rings sit inside the rows. Running bars have a sheen that reduced motion turns off.

## Checked against the original

Compared as frame sequences in dark and light across the demo loop (start, sub-agents appearing, the failed checkout test with the coder picked and its call open, the finished run) against the original's 1100px canvas scaled to fit; loop length, card rise, bar growth, the running bar's sweep and the cost shimmer follow the original. The scale is set in CSS, so the server-rendered frame is already fitted.

Narrow widths (390, 768 and 1024px viewports) compared with the original in dark and light at the same preview width: below a 640px frame both show the tree at full size as an indented stack; below 560px the header wraps the goal onto its own line like the original.

## Differences and open points

- The demo's totals differ from the original's (51k vs 100k tokens, 7 vs 5 model calls, 15 vs 14 tool calls); the cost matches.
- With a call open on a card of more than five calls, ours keeps "+N more" where the original shows the next row.
- `AgentTree` could not be reused (fixed card height, no per-node slot, no supervisor); see the report.
- Deviates from the original on tablets: below a 760px preview the block stacks at full size instead of zooming the desktop layout down to unreadable 6–7px text.
