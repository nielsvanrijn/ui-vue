# Mission Timeline

A one-screen view of an agent team: a "Since you looked" curve of what happened while you were away, a status filter, swim lanes per agent (with sub-agents), and a "Needs you" tray with the asks and failures that wait on you. Our own build from the original's public docs and its rendered preview (`tier: 'pro'`).

## API

- **Props:** `agents` (`MissionAgent[]` – `id`, `name`, `model`, `avatar`, `color`, `status` running / waiting / failed / done / idle, `task`, `ask`, `error`, `cost`, `started`, `ended`, `tools`, `tasks`, `children`), `events` (`MissionEvent[]` – the recap events with an `agent` id and `at` in epoch ms), `since`, `now?` (a clock you control), `span` (how far back the lanes reach, default 30 min), `filter` / `defaultFilter` (`v-model:filter`: all / running / needs / failed / done), `title`.
- **Emits:** `update:filter`, `approve(agent)`, `reject(agent)`, `retry(agent)`. An answer shows at once and holds until that agent's status changes in your data.
- Reuses `AgentLanes` for the lanes and the recap event types; the curve and the tray are built in the block. The lanes get `highlight` (the agent of the pointed dot, so the other lanes fade) and `showZeroRunning`. The block no longer reaches into AgentLanes' markup.

## Keyboard and accessibility

The filter is a radio group with one tab stop (arrows, Home, End). Curve points and lane dots are focusable and show their tooltip on focus; hovering or focusing a dot fades the other lanes and inbox cards. Tray cards are disclosure buttons; their Approve / Reject / Retry buttons are plain buttons.

## Checked against the original

Screenshots of the original's 1100px canvas (scaled to fit, as our demo does) compared in dark and light. Hover fade, opening an inbox card, approving (counts and lanes update) and the Failed filter (the row keeps its height) were run in a headless browser and behave like the original.

Frame sequences from the first frame and the browser's animation list compared in dark and light: the demo now runs on a fixed clock passed as `now`, so the curve, chips and inbox are there in the server render (no draw-in, no dots flying in after hydration), and it zooms instead of scaling so the frame's height is right from the start. The filter has the original's sliding fill (380 ms), curve dots pop in (360 ms), and the tray fades in from 40% with its status icons popping.

Narrow widths (390, 768 and 1024px viewports) compared with the original in dark and light at the same preview width: below a 640px frame both show it at full size, curve and tray stacked, and the same height at 390 and 1440 (a failed card's error wraps to two lines, as on the original).

## Differences and open points

- `AgentLanes` draws its own lane separators. Its names column is 196px here, as in the original, so names next to "Needs you" no longer truncate.
- The curve's shape is an approximation (a smooth max of per-event peaks).
- Deviates from the original on tablets: below a 760px preview the block stacks at full size instead of zooming the desktop layout down to unreadable 6–7px text.
