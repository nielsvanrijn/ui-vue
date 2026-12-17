# Workflow Monitor

A browser agent at work with a log under it: Computer Use on top (the page, the cursor, the step) and a run timeline below that draws each page visit as a row with its trigger, agent spans, clicks, typed entries and your take-over spans. Our own build from the original's public docs and its rendered preview (`tier: 'pro'`).

## API

- **Props:** `title`, `agent` (all `ComputerUse` props; its Take over / Hand back move onto the page's corner), `runs` (`WorkflowRun[]`, one per page; a phase with `start = end` is a dot), `from`, `to`, `now?` (a clock you control), `labels` (your names for the phase kinds in the legend), `onShift?` (shows buttons to move the range), `onOpen?` (called when a run is clicked).
- **Slots:** default (the page inside the browser), `model-logo`.
- Reuses `ComputerUse` and the run, phase and kind helpers of `workflow-run-timeline`; the log itself is built in the block.

## Keyboard and accessibility

Rows are buttons with a label naming the page, its status and duration; focus or hover opens a card listing the phases with their times. Take over / Hand back is a plain button with `aria-pressed`.

## Checked against the original

Dark frames at several points of the demo loop, take over, the hover card and a light frame compared with the original. The axis picks second, minute or hour steps so labels stay at least 80px apart and hides labels that collide with the now and start chips.

## Differences and open points

- The demo's timing runs a little later than the original's.
- Narrow cards do not keep a 16:10 page aspect; ranges longer than a day get no day row.
- `WorkflowRunTimeline` could not be reused as is (hour-only axis); see the report.
