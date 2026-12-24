# Experiment Card

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Hover and picked states were compared from screenshots. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Experiment Card now looks frame-identical to the original in dark mode, and the light-mode static pair matches almost pixel for pixel.

- **Dark:** final average diff over 150 matched frames is **0.35** (max 1.24). The only frames above ~0.6 are mid-transition ones (the card folding open or shut, the numbers rolling).
- **Light:** the static pair diff is **0.06**.

`pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/data-display/experiment-card/`):

- **Colours:** ours used zinc tokens and Tailwind palette tones. The original has its own neutral greys and accents. I added component-scoped CSS variables with light and dark values for:
  - the card: `#1c1c1e` in dark, white in light, with a 0.5px hairline shadow
  - the text levels: 0.9, 0.62 and 0.46 white in dark; 0.88, 0.61 and 0.45 black in light
  - hairlines and the soft fills
  - the variant colours: control is 30% white or 22% black, then `#4fb0fe` and `#b98af0` in dark
  - the green and red change chips, the status tones, the picked row and the dark button
- **Variant badges:** the badge fill is the variant colour at 14%. The letter is the variant colour mixed with white (75%) in dark or black (80%) in light.
- **Frame:** corners went from 12 to 10px. The 1px ring became the original's 0.5px hairline shadow.
- **Header:**
  - **Chart tile:** inset 0.5px ring, padding 7/6/6. Column heights scale from 38% to 100% of 23px.
  - **Title area:** two fixed 20px lines. The status badge has 5/6px padding and a two-circle dot instead of a filled one, and the gap before the note is 6px.
  - **Lead chip:** 7px side padding with a 12px trend icon.
- **Metric switch:**
  - **Fill:** one shared fill now slides between the options (90ms ease-out), instead of each option changing its own background.
  - **Options:** each has a 0.5px inset ring, 10px side padding, and a 3px inset wrapper.
- **Rows:** now a grid of 20px / 1fr / auto / auto columns, so the bar track runs from the name to the right edge. Each row has 7/6/8px padding, a 2px gap between rows, and 50px-wide chips with 5px corners.
- **Footer:** sits in its own fold, so it collapses with the body like the original. The text sizes and colours changed, and the hover line now starts with a bold letter. The Ship button is 28px tall with 10/7px padding and a 16px arrow.
- **Motion:**
  - **Fold:** the body folds over 520ms, with the opacity fading in over 380ms after a 120ms delay.
  - **Bars and columns:** they glide over 620ms by CSS. The numbers roll in a 600ms quart ease-out.
  - **Lead chip:** pops in (fade plus scale from 0.94, 360ms) on every metric change.
  - **Footer text:** rises 3px as it fades in (280ms).
  - **Hover:** the other rows fade to 55%. The hovered column widens 1.25× and the other columns drop to 30%, or to 35% around a pick.
  - **Pick:** the picked row gets a blue tint and hairline. Its badge fills with the variant colour and the letter cross-fades to a check.
- **Demo:** it now loops like the original, one step every 2.2s: open, Revenue, Bounce, Conversion, close. The stage keeps a 320px-high box with the card at the top.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- The lead chip's trend icon is lucide's; the original's is slightly smaller and bolder.
- Mid-transition frames differ a little: the closing curves of the fold, roll and chip pop were not verified separately.
- Not compared: status tones other than green, the palette after the second variant (amber, teal, pink are guesses), widths below 300px, touch sizes, focus rings.
