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

## Open points

- **Icons:** the expand toggle now uses `i-hugeicons-arrow-expand-01` and `i-hugeicons-minimize`. The original draws its own simplified, slightly heavier (1.6) versions; its expand arrows have a wider gap in the middle.
- I couldn't compare the error, read-only and disabled states, because the original demo doesn't show them. They follow the MIT source's values but were not checked against the live page.
- I didn't check touch screens, where the field uses 16px text, larger hit targets and 42px end padding.
- Hover and focus frames include the box-shadow fade (140ms). They were caught at the same moment, but frames in the middle of that fade weren't compared one to one.
