# Review Center

Comparison with the original, our own build from the public docs and the live demo.
Method: a 15 s dark-mode recording of both versions, split into frames at 10 fps and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Review Center now looks frame-identical to the original in dark mode, and the light-mode static pair matches too. The final average diff over 150 matched frames is **0.68**, with a median of 0.39 and a max of 4.7. Every frame above about 1.5 is mid-transition: a queue row leaving or arriving, or the detail pane swapping items. In those frames the two recordings caught different moments. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Header:**
  - The "· oldest" segment sits 4px closer to the count.
  - The filter counts use a 16px line height.
- **Queue rows:** the rows sit 4px wider (a negative inline margin), and the title line centres the badge instead of aligning to the baseline.
- **Detail pane:**
  - The title and the "Why" paragraph form their own group with a 10px gap.
  - The title wraps balanced and the paragraph wraps pretty.
  - The risk badge is a 20px-tall flex box.
- **Agent's note:** the text wraps pretty, so short last lines move up as in the original ("throws / for them."). The source chip has 4px top margin and the popover has no extra small shadow.
- **Flags:** prose flags get a −1px inline margin, so the text around them lands on the same pixels. Field values use tabular numbers, which makes `$12,480.00` and the IBAN as wide as the original.
- **Code diffs:** code text is white at 88% and line numbers and comments at 42% (a separate code palette), no longer the muted UI grey.
- **Action buttons:**
  - In dark mode they sit on `#26262a`.
  - The primary button text is `#111113`, and its key hint uses a dark tint.
  - A trailing key hint gets 2px extra space.
- **Edit mode:** the textarea is now a transparent box with a 1px inset ring (white 28% / black 22%) and a blue caret. It is offset −8px by −6px, so the text stays where it was. `edit(false)` opens the editor without focusing it, and the demo uses that, so no blue focus ring shows. Clicking Edit or pressing E still focuses it.
- **Demo:**
  - **Reject reasons:** "Incorrect, Too risky, Not allowed, Other".
  - **Gemini mark:** the simple-icons four-point star, painted with the original's blue-to-violet gradient through the `icon` slot. It replaces the multicolour logo.
  - **GitHub and Notion sources:** shown in the strongest text colour (white in dark, black in light), as in the original.

- **Icons:** the original's Hugeicons glyphs (`i-hugeicons-*`): checkmark badge, tick, cross, pencil, arrow, alert, undo and link. Bot is still the Lucide fallback.

## Open points

- **Icon stroke:** the original draws its Hugeicons at a 1.6–1.8 stroke; the Iconify set is 1.5, so ours are a little thinner.
- **Leave animation:** the queue row leaving after a decision (dim, check badge, collapse) runs slightly faster in ours. The worst frames are mid-collapse. I didn't tune the exact curve.
- **Demo timing:** the original's typing in the editor goes "12 → 2 → 24", ours goes "12 → 1 → 2 → 24". That only shows up in single frames.
- **Focus ring:** we can't see the original's focused-textarea style, because its demo never focuses the editor. Ours keeps the blue focus ring for real use.
- **Light mode:** I checked one static frame (the Redline item). The edit and code states in light mode are not compared.
