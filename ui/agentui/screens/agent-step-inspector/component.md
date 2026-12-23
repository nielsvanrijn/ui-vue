# Agent / Step Inspector

One step of an agent run opened up, inside the App Shell with the sidebar folded to its rail. The header shows the run, a Re-run step button and the run's steps as tabs. A step that needs a fix has an amber dot. On the left is the step's items list. On the right is the picked item: Input, "What the agent did" (each action as a bar on one time axis: tool calls cyan, thinking and writing violet, the one that needs a fix amber, with Why for the planning) and Output. Compare with the last run shows changed fields struck through and new. An item that needs a fix gets a bar with Ask why and Re-run. Ask why streams the agent's answer with a suggested fix. Taking that fix runs only that item again under "Ran again with your note": its steps replay one by one, the output waits as sheened lines, then lands and glows once. The later steps update with it. Our own build from the public docs and the rendered live page.

## Files

- `AgentStepInspectorScreen.vue`: the screen (header, steps, list, item, conversation, runs, Ask field).
- `TraceList.vue`: the "What the agent did" rows with their time bars and the replay state.
- `FieldBox.vue`: input and output fields, Before / Now for Compare, the waiting lines and the landing glow.
- `inspector.ts`: types (`InspectorRun`, `InspectorStep`, `InspectorItem`, `TraceRow`, `InspectorField`, `InspectorSuggestion`), `sampleRun()` (the weekly content run) and `formatMs`.
- Reuses `app-shell`, `agents/agent-timing/PixelMark.vue` (the agent's mark) and `feedback/skeleton`.

## Props

`run` (an `InspectorRun`, the sample by default), `defaultStep` (`'write'`), `loading`, `empty` (the run hasn't happened yet: Run step plays it), `workspace`, `user`.

## Emits

`rerun(step, item | null, note?)`: `item` is null when the whole step runs again. Also `ask(step, item, question)` and `navigate(label)`.

## Keyboard

- ← → Home End on the steps (tabs).
- ↑ ↓ Page Up / Page Down Home End in the list (a listbox): the item opens on the right. Enter / Space open it on narrow screens, where the arrow beside the item's name goes back.
- The list's edge is a separator. ← → resize it (Shift for bigger steps), Home / End go to the smallest and largest, and a double click resets. The range is 220–400px, and the item keeps at least 380px.

Answers, re-runs and their results are read out in a live region. Changed fields read "Before" and "Now". The question field firms its edge instead of showing a ring.

## Checked against the original

Compared at 1440×900 in dark and light on all five steps: the default Write post item, Compare, Why, Ask why with the streamed answer, the plain Re-run, the fix re-run (replay, sheen, the new output and the Check post / Save to sheet updates), Loading and Empty. Motion was compared frame by frame (screenshot sequences and running animations, dark and light): the row rise, the bar grow and the working sweep, glow and shine, the answer's Thinking and caret, the replay and the landed-row flash follow the original. Positions, type sizes, the trace grid (16px icon, 180px axis, 48px duration) and the colours match. Our own small differences:

- The rail's fourth and fifth icons are Hugeicons picks close to the original's.
- The Check post item that needs a fix wasn't visible before the fix. Its reason text is ours.

## Open points

- The agent mark twinkles at the shared PixelMark's pace (1.4 s), a little slower than the original's (1.2 s).

- Long lists (over 80 items) render every row. The docs' windowed list, which only renders the rows in view, isn't built.
- A typed question gets the item's prepared answer (or its planning note), because the sample has no agent behind it. Stream your own answer by handling `ask`.
- In the docs' full-screen stage, the Exit full screen button sits over the Data / Loading / Empty switch (docs app).
