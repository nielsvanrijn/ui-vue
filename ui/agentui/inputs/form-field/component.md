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

## Open points

- The near-invisible dark chevron copies the original on purpose. It may be a bug there. If we would rather have a visible chevron, put the white 46% variant back in the `.dark .ffd` block.
- Not checked: the native select popup (it is drawn by the OS), touch layouts (`pointer: coarse`), the disabled state, and RTL. The demo uses none of these.
- The page background behind the stage, and the stage width (846px there, 882px here), are outside this folder. Neither changes how the form looks.
