# Kbd

Comparison with the original, an MIT port of the clean style.
Method: a 15 s dark-mode capture of both stage boxes (846 × 400) as a 10 fps screenshot loop, frames matched; plus static card screenshots in light mode and in the Windows state. Diffs are mean difference on a 0–255 scale.

## Comparison report

Kbd now looks frame-identical to the original. Over 151 matched dark frames the average diff is **0.00** in grey (0.004 RGB on a sample pair). The dark card on its own is 0.009, the light card 0.000, and the dark card in the Windows state 0.013. `pnpm typecheck` passes with 0 errors.

The chip itself (`Kbd.vue`, `keys.ts`) already matched: sizes, glyphs, gaps, tints and radii were identical. Only the demo differed:

- **Dark card colours:**
  - The card background was `#1b1b1e` and is now `#141416`.
  - The OS toggle track is now 6% white instead of a mix of the ink colour.
  - The pressed toggle is now `#2a2a2e` with a 0.5px ring at 10% white.
  - The footer text alpha went from .46 to .45.
- **Light card:** the toggle track is now exactly 4% black instead of a colour-mix that came out at 3.95%.
- **Stage:** the demo pulled itself out to the docs stage edges with negative margins, made a 577px-high box and painted its own dark background. It is now a plain 400px-high grid that centres the card, like the original's stage, on the docs page background.

## Open points

- The demo is static. Chrome's screencast wrote empty files because nothing repaints, so the dark capture used a screenshot loop instead.
- The docs stage is 882px wide inside our page against 846px on the original. That comes from the page layout outside this folder, and the card is centred the same in both.
- Hover and focus-visible styles of the OS toggle were not compared frame by frame.
