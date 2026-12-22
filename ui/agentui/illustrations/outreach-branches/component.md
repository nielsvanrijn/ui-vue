# Outreach Branches

One line from the top branches out to three tiles (Gmail, Slack, Notion). Short coloured pulses run down each line in turn and then split around the edge of its tile. Pro item: built from the public docs and the rendered live page, not from the original's code.

- **Props:** `label` (accessible description).
- **Accessibility:** one `role="img"` with the label; the SVG is hidden.
- **Motion:** a 4.2 s loop, the three branches 0.6 s apart (the live page; the docs say 3 s and 1 s). Each pulse is four stacked dashes: a bright core with softer tails. With reduced motion the pulses are hidden and only the grey lines remain.
- **Logos:** Gmail is the same mark as in Lead Sourcing; Slack and Notion are the CC0 `logos` Iconify marks, inlined as SVG paths so they sit inside the artwork. Notion's page turns dark in dark mode.

Checked against the original page in dark and light: stage screenshots side by side at the same size (560 px wide demo). Also six frames over 2 s compared in light mode. Lines, tiles, glow, the bottom-edge gradient and the pulse timing match. Re-checked as a frame sequence (all animations paused at the same times over one 4.2s loop, dark and light) plus the reported keyframes, delays and easings of every pulse: identical.

Differences: the Notion mark is the Iconify drawing, a touch different in proportion from the original's.

Open points: none.
