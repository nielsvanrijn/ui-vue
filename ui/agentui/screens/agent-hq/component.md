# Agent / HQ

Every agent on one live board inside the App Shell. It has four stat cards with sparklines, search plus an Agents filter, the agent board (leads → agents → projects → outputs → destinations; hover a card to trace its lines), and a Latest updates feed that keeps arriving. Opening a card or an update shows a dialog with its details and Approve / Decline for what waits on you. Built from the public docs and the rendered live page.

## Files

- `AgentHqScreen.vue`: the screen.
- `hq.ts`: types (`HqAgent`, `HqProject`, `HqUpdate`, `HqDecision`, re-exported board types) and the sample (agents, leads, projects, outputs, destinations, `sampleUpdates(now)`, live steps).
- Reuses `agents/agent-board` (AgentBoard, AgentMark), `data-display/stat-card`, `data-display/trend-chart`, `feedback/dialog`, `feedback/empty-state`, `feedback/skeleton`, `buttons/button`.

## Props

`agents`, `projects`, `leads`, `outputs`, `destinations`, `updates` (left out, the sample is used and keeps arriving), `live` (default `true`), `loading`, `empty`, `active` (sidebar item, default `Agents`).

## Emits

`decide(decision)`, `newAgent()`, `navigate(label)`.

## Checked

Compared at 1440×900 with the original's full page in dark and light. The layout, stat cards, board, feed, dialog, filter and live arrivals match. Motion was compared frame by frame in dark and light: updates every 2.6 s, feed rows blur in, and the header fades the content under it once the page scrolls. The board uses AgentBoard's `size="compact"`: 36 px rows, 147 px project cards, centred 232 px leads with "3 agents · N updates", and the same row positions as the original.

## Open points

- The board's wire draw, port, swap and status-dot timings and the trend chart's clip differ slightly from the original; those live in AgentBoard and TrendChart.

- The shell header draws a bottom border, and the original's page header has none. The screen draws its own header instead.
