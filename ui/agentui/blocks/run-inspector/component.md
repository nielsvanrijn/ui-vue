# Run Inspector

A live trace of a multi-agent run: a header with the goal, agent count, running count and cost; a facts card (duration, cost, tokens, model calls, tool calls, errors); and a tree of agent cards – the orchestrator, a supervisor beside it on a dashed line, and sub-agents below – each with a trace of its calls drawn as bars on the agent's own time. Our own build from the original's public docs and its rendered preview (`tier: 'pro'`).

## API

- **Props:** `run` (`RunSpan` tree: `id`, `kind` agent / model / tool, `name`, `model`, `icon`, `status` queued / running / done / failed, `start`, `end`, `tokens`, `cost`, `args`, `output`, `error`, `children`), `supervisor?`, `now?` (the run's clock; without it the block ticks while something runs), `startedAt?`, `selected` (`v-model:selected`, an agent id), `call` (`v-model:call`, a call id), `formatCost`.
- **Emits:** `update:selected`, `update:call`.
- Picking an agent fades the others and fills the facts card with that agent's numbers. Opening a call shows its tool or model, status, error or output, arguments, tokens and cost. Cards with more than five calls show four and a "+N more" button.

## Keyboard and accessibility

Cards and call rows are buttons (`aria-pressed` / `aria-expanded`); the sub-agent fold is a button with `aria-expanded`. Focus rings sit inside the rows. Running bars have a sheen that reduced motion turns off.

## Checked against the original

Dark frames across the demo loop (start, sub-agents appearing, the failed checkout test with the coder picked and its call open, the finished run) and a light frame compared with the original's 1100px canvas scaled to fit: layout, connectors, bars and the selection phase match closely.

## Differences and open points

- With a call open on a card of more than five calls, ours keeps "+N more" where the original shows the next row.
- Below the wide layout the tree becomes an indented stack; the original's narrow layout was not checked.
- `AgentTree` could not be reused (fixed card height, no per-node slot, no supervisor); see the report.
