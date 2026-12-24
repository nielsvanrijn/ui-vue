# Workflow Monitor

A browser agent at work with a log under it: Computer Use on top (the page, the cursor, the step) and a run timeline below that draws each page visit as a row with its trigger, agent spans, clicks, typed entries and your take-over spans. Our own build from the original's public docs and its rendered preview (`tier: 'pro'`).

## API

- **Props:** `title`, `agent` (all `ComputerUse` props; its Take over / Hand back move onto the page's corner), `runs` (`WorkflowRun[]`, one per page; a phase with `start = end` is a dot), `from`, `to`, `now?` (a clock you control), `labels` (your names for the phase kinds in the legend), `onShift?` (shows buttons to move the range), `onOpen?` (called when a run is clicked).
- **Slots:** default (the page inside the browser), `model-logo`.
- Reuses `ComputerUse` and the run, phase and kind helpers of `workflow-run-timeline`; the log itself is built in the block.

## Keyboard and accessibility

Rows are buttons with a label naming the page, its status and duration; focus or hover opens a card listing the phases with their times. Take over / Hand back is a plain button with `aria-pressed`.

## Checked against the original

Compared as frame sequences in dark and light: the demo loop (each step, typed character, page change and the 12.2s period within a few tens of ms of the original), the server-rendered first frame (about:blank, page hidden), take over and hand back, and the hover card. The axis picks second, minute or hour steps so labels stay at least 80px apart and hides labels that collide with the now and start chips.

Narrow widths (390, 768 and 1024px viewports) compared with the original in dark and light at the same preview width: the page is always scaled into the card; cards up to 448px show a 16:10 page drawn at 820px like the original, so heights match.

## Differences and open points

- The fake page inside the browser is our own drawing; the original's page differs in detail.
- Ranges longer than a day get no day row.
- `WorkflowRunTimeline` could not be reused as is (hour-only axis); see the report.
