# Agent / Orchestration

A live multi-agent run as a tree on a pan/zoom canvas: an orchestrator hands work to agents, which start sub-agents of their own. Under the canvas a run panel shows the trace (a timeline per agent with its LLM and tool calls), tokens and cost per agent, and the event log. Opening an agent shows its overview, tasks and context in a side panel; an agent that needs you can be approved or rejected there. Built from the public docs and the rendered live page.

## Files

- `AgentOrchestrationScreen.vue`: the screen (inside `../app-shell/AppShell.vue`): header with the project and run menus, run controls, live clock, toast.
- `OrchCanvas.vue`: the canvas (cards, links with the flow animation, toolbar, pan/zoom, roving focus).
- `RunPanel.vue`: Trace / Tokens & cost / Events, summary, resize grip.
- `AgentPanel.vue`: Overview / Tasks / Context of one agent (Context uses `agents/context-map`).
- `FlowLine.vue`, `TraceBar.vue`, `TraceNow.vue`: the lit segment on a link, a running bar and the now line, each moving on its own.
- `AoMark.vue`, `AoChip.vue`: maker mark and status chip.
- `orchestration.ts`: types, labels, formatters, tree layout, spans from tasks, and the sample run.

## Props

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `agents` | `AoAgent[]` | sample run (17 agents) | Id, parent, name, role, model, maker, status, task, tasks, tokens, cost, start/end, ask, error, retryOf; `rate` lets a running agent's figures grow |
| `tools` | `AoTool[]` | sample tools | Id, name, icon |
| `spans` | `AoSpan[]` | from the tasks | Trace bars, when you have real spans |
| `events` | `AoEvent[]` | sample events | Events with a time after `elapsed` arrive live |
| `elapsed` | `number` | `94000` | How far the run is when the screen opens, in ms |
| `live` | `boolean` | `true` | `false` opens it paused |
| `project` / `runId` | `string` | `'Market research'` / `'run_8f3a2c'` | |
| `defaultTab` | `AoTab` | `'Trace'` | |
| `labels` | `AoLabels` | | Run control labels |
| `workspace`, `user`, `active` | | shell defaults, `'Orchestrations'` | |
| `loading` | `boolean` | | Skeleton cards and trace |
| `empty` | `boolean` | | A run that hasn't started |

## Events

- `navigate(label)`: a sidebar item.
- `select(agent | null)`: an agent opened or closed.
- `resolve(agent, 'approve' | 'reject')`: an answer to an agent that needs you.
- `runControl('start' | 'pause' | 'resume' | 'stop' | 'restart')`.

## Behaviour

- Cards are a tree (`role="tree"`, one Tab stop): ↑ parent, ↓ first child, ←/→ siblings, Home/End, Enter/Space opens. Alt+arrows pan (Shift further), +/- zoom, ⇧1 fits. Drag or wheel pans; Ctrl/⌘+wheel zooms. The view glides so the focused or opened card stays clear of the side panel.
- Toolbar: next running agent, fit, zoom out / reset / in.
- Opening an agent dims the rest of the tree and of the trace; Esc closes the panel and returns focus to its card.
- Trace rows are a tree too: → expands a row into its calls, ← folds. The axis, grid and now-line follow the clock; running bars shimmer, waiting bars are striped.
- Approve sets the agent running and logs it; Reject stops its branch. Stop ends the run (focus goes to Run again); Pause/Resume holds the clock.
- Project and run menus are the shared `navigation/dropdown-menu` (240px, focus on the checked item), with the original's items: the projects plus New project and Project settings; the runs with their notes (the open one follows Live / Paused / Stopped) plus Compare runs, Copy run ID and Download trace. Picking a project switches it; the other items answer with the original's toasts. Box, rows and colours match the original in dark and light.
- Reduced motion turns off the flow, sheen and glides.

## Checked against the original

The full-screen page at 1440 × 900 in dark and light, compared with probes of the DOM and computed styles and with screenshots. States checked: default, an agent open (Writer, needs you), Tasks and Context tabs, Tokens & cost, Events, approved, stopped with the run menu, fit, loading and empty. Card size, indent, row pitch, link and dot geometry, the initial view (70 %), chip and link colours, the trace axis and the panel layout match. Motion was compared frame by frame in dark and light: bar growth, the running sweep and glow, dimming, the panel's entrance, the sliding tab fills and the event rise.

Narrow widths (390, 768, 1024) were compared too: the environment crumb goes below 710px, below 640px the canvas zooms to 0.6 and centres, buttons and tabs go icon-only and the trace tightens, and the project crumb goes below 480px.

## Open points

- Figures update every 100 ms where the original ticks once a second with 1 s linear transitions; it reads the same.
- The OpenAI and Gemini marks are the icon-set logos, not the original's own drawings (deliberate); some tool and event icons are picked by eye.
- No pinch zoom.
