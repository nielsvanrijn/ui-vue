# Form Field

Comparison with the original, an MIT port of its clean style.
Method: 15 s of dark-mode frames of both versions, cropped to the same 846×440 box around the form and matched; screenshot pairs for hover, focus, typing (valid, invalid and mid-animation) and light mode. Diffs are mean grey difference on a 0–255 scale, measured over the form.

## Comparison report

Form Field now looks frame-identical to the original. The final average diff over 50 matched dark frames is **0.000** (max 0.000). Light mode scores 0.004, and hover, focus, invalid and the error fade-in all score 0.08 or less. Neither demo moves by itself, so the 15 s run only shows that nothing drifts. Our layout and computed styles already matched the original down to the sub-pixel. Every difference was in the demo.

**What differed and what I changed** (all in `demo.vue`):

- **Stage padding:** the form had 40px above and below it. Now it has 6px, as in the original, so the form sits in the same place in the stage.
- **Select chevron in dark mode:** ours turned the chevron white at 46%. The original keeps the light-mode chevron (black at 45%) in dark mode too, so it is barely visible. Ours now does the same.
- **Budget field:** the original has a hint ("In US dollars – the run stops once it's spent.") that shows whenever the value is valid, and three errors. Ours only had the over-limit error and no hint. It now has the hint and the same three rules:
  - empty or blank: "Enter an amount."
  - not a number by `Number()`, or below 0: "Use a number, like 40."
  - above 100: "Your plan allows up to $100 per run."

  I checked 17 inputs, including `1.`, `.5`, `1e3`, `+5`, `1,5` and `$50`. Ours gives the same message and `aria-invalid` as the original for every one.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its minimum height at each width but keeps our padding, since the demo already carries the room the original's padding gives; a scan found no content running past the preview.

## Open points

- The dark-mode select chevron is near-invisible, copied from the original (maybe a bug there). Owner decision: keep, or restore the white 46% variant in `.dark .ffd`.
- Not compared (the demo doesn't show them): the disabled state, touch layouts and RTL.
