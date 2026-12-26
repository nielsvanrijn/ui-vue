# Decision Tree

Comparison with the original, our own build from the rendered live demo only.
Method: dark-mode recordings of both versions (a 15 s screencast, then a screenshot loop for 12–34 s because the screencast froze), split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Decision Tree now looks frame-identical to the original in dark mode for the first 15 s, and the light-mode static pair matches. With the docs page's fractional x offset cancelled out, the average diff over 150 matched frames is **0.24** (max 0.54). On the real page, without that correction, it is about 1.0, because the component sits at x .59px (see Open points). Over the 12–34 s segment (decision 3, the "Other…" flow, the empty state and the restart), the aligned average is 0.52. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/decision-tree/`):

- **Demo data and script:**
  - The demo now runs the original's three decisions with their visible text: the incident, renewal and GPU spend decisions, each with an agent, model and risk badge, three options, and follow-ups.
  - Each decision plays its own timed script: hover, press and choose; peeking at a flag note; or opening "Other…", typing an answer and sending it.
  - After the last decision it shows the empty state, then starts over. All of this stops once the user clicks or types.
- **Layout:**
  - The question column is 204px with the risk badge above it, and the branch rows are 524px wide.
  - Branch cells are 184px, with a 24px gap to the follow-up and 14px between rows.
  - The body has 28px top and 44px bottom padding, and the hint sits at the bottom.
- **Branch and then-buttons:**
  - Padding, radii, the 16px key hints and 18px app-logo tiles match the original. Branch labels are 13/18 at weight 500.
  - "Agent's pick" is a blue 11.5px line under the label.
  - The then-buttons are only as wide as their content and show an effects row with app logos.
- **Colours:**
  - These are component-scoped variables with light and dark values: card `#1c1c1f`, white text at .9/.62/.45, blue `rgb(79 176 254)`, high and medium risk badges, flag amber, and success green.
  - In light mode the blue and the text alphas are slightly translucent, as in the original.
- **Connector lines:**
  - They are drawn in SVG from measured offsets, so the grow-in transforms don't bend them. Corners are rounded at 8px.
  - At rest they are 0.5px white at .16, and the agent's-pick route is blue.
  - The active route goes to 1.25px. Other rows dim to .38 and their lines to .25, and the rows that were not chosen disappear.
- **Motion:**
  - Every part slides in from -8px over 350ms with a stagger: the question, then the rows, lines, follow-ups and sub-options. The lines draw themselves over 420ms.
  - Choosing a branch shows a short press, lights the route and wakes up the follow-up. Its options then take the keys 1–n.
  - Moving to the next decision fades the stage out over 200ms.
  - The hint fades in after 560ms.
- **Flag notes:** the flagged text gets an amber mark. On hover or focus, a 300px "Agent's note" pops up above it with a source line. The demo shows it for 2 s, as the original does.
- **"Other…":**
  - A 184px textarea grows from two to three lines while typing.
  - After sending, the text stays in place and a "Sent to the … agent" card appears beside it with the agent's answer.
- **Empty state:** a green check tile, "All decided" and one line of copy, at the same height as the tree.
- **Header:** a tree icon, "Decisions", "N waiting for you", and the progress dots with "x of y".
- **Text spacing:** 1px differences in the hint and header came from spacing between text runs. I matched them with 1px padding. A non-breaking space in "2:14 AM" makes the context wrap the same way as the original.

**Icons (Hugeicons pass):** the approved ticks and the agent's-note warning now use the original's Hugeicons (`tick-02`, `alert-02`). The empty state's `badge-check` stays Lucide (not seen on the original to compare).

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; in the narrow layout a follow-up folds to its question and "N options" until it is being answered, as on the original, and the demo grows with the tree. Where the preview leaves 640–756px (tablets around 768–820px), the demo lays the wide tree out at 756px and zooms it to fit instead of letting it run past the preview.

## Open points

- When the "Other…" textarea grows, the original's stage re-centres with different rounding, so ours sits 1 px lower in those frames.
- Guessed: the light-mode hover and lit shadows and the medium-risk light colours.
- Notes on flags the demo never opens are our own text.
- Not compared with the original: the narrow (<640 px) rail layout.
