# Text Area

Comparison with the original, an MIT port of the clean style.
Method: 15 s dark-mode capture of both demos (a screenshot loop at about 5 fps, because the static demo gives the screencast no frames), split into frames and matched. Then one screenshot per interaction state (rest, hover, focus, typed, ⌘ Enter sent, expanding, expanded) in dark and light, and a sampled expand glide. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Text Area was already frame-identical to the original, so I changed no code. Over 75 matched dark frames the average diff is **0.01** on the form card and 0.33 on the whole stage box. The stage figure is only the docs-page background, which is outside this folder. `pnpm typecheck` passes with 0 errors.

**What I checked:**

- **Layout and type:** every element has the same box size and offset as the original, from the form card (400 × 362, 20px padding, 18px gap) down to the label, the 154px and 54px fields, the 26px corner button, the hint and the counter. Text widths differ by about 0.01px at most.
- **Colours and edges:** the card, the field surface, the hairline shadows and the text tones match in both themes.
- **Interaction states:** after hover, focus, typing and ⌘ Enter, the diff stays below 0.36 in dark and light. The rest is the site's sticky header crossing the capture and the caret blink.
  - Both demos show "Sent – thanks!" after ⌘ Enter.
- **Expand motion:** I sampled the field height and the icon swap opacity every frame for 400ms after the click. Both versions run 154 → 254px on the same curve, within one frame. The swap fade matches as well.
- **Light mode:** the static pair has a diff of 0.000.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- The expand/minimise icons are Hugeicons; the original draws its own versions with a wider gap between the arrows.
- Not compared (the demo doesn't show them): the error, read-only and disabled states, and touch sizes.
