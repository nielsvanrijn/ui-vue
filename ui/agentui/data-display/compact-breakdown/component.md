# Compact Breakdown

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, cropped to the same 804×390 box around the card, split into frames and matched; hover and light-mode screenshot pairs. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Compact Breakdown now looks frame-identical to the original in dark mode. Final average diff over 150 matched frames is **0.19** (max 1.64). Still frames are pixel-identical, and the only frames above ~1 are caught mid-switch, where the two recordings hit slightly different moments of the row swap or the number roll. The light-mode static pair scores 0.05 and the hovered-row pair 0.06. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/data-display/compact-breakdown/`):

- **Card:** ours had 12px corners, a zinc `ring-default` border and the zinc background. It now has 10px corners and the original's soft shadows: a 0.5px outline plus a 1–2px drop. The background is `#1c1c1e` in dark and white in light.
- **Colours:** the original uses white or black at fixed alphas, not our zinc tokens. I added component-scoped variables for both modes:
  - body text: 0.9 in dark, 0.88 in light
  - title and big number: pure white or black
  - muted text: 0.46 / 0.45
  - inactive period: 0.62 / 0.61
  - switch fill, period outline and footer line: 0.08 / 0.06
  - hovered row: 0.04
- **Bar and swatches:** the blue ramp is now one blue at falling alphas, with a neutral grey for the last part:
  - dark: `rgb(79 176 254)`, then `rgb(77 141 255)` at 0.62, 0.4 and 0.22, then white at 0.16
  - light: `rgb(0 96 226)` at 0.765, 0.5, 0.32 and 0.18, then black at 0.14

  Segments have 1.5px corners, with 3px on the two outer ends.
- **Period switch:** buttons have 4px × 10px padding, 6px corners and a 0.5px inset outline that stays on the active one. The sliding fill has 6px corners.
- **Delta badge:** it is now 20px tall with 4px / 6px side padding, 5px corners and a 12px arrow. The greens and reds come from the original: dark `rgb(95 200 138)` / `rgb(255 107 95)` on a 0.14 tint, and light `rgb(30 138 79)` / `rgb(240 68 56)` on a 0.08 tint.
- **Spacing:**
  - The gap between the header and the big number went from 12 to 14px.
  - The big number has -0.48px letter spacing.
  - Inner bottom padding went from 6 to 10px.
  - The gap inside each row went from 12 to 10px, and the share column from 36 to 34px wide.
  - Row hover corners went from 8 to 6px.
  - The footer is a 40px row.
- **Rows:** labels and values now use the body colour instead of the title colour, and the share column uses the muted colour. Non-hovered rows dim to 0.45.
- **Hover label:** it now shows the part's colour swatch before "Label · 29%", like the original.
- **Motion:**
  - On mount, numbers count up from 0 over 1s. A period switch rolls them over 600ms with an ease-out quart, measured against the original's number samples.
  - Rows trade places over 600ms instead of 520ms.
  - The new delta badge pops in from scale 0.85 straight away; it used to wait for the old one to fade out.
  - The footer text and the hover label fade in from 4px lower with a 2px blur.
- **Demo:** it starts on 7d instead of 30d and switches every 2.8s instead of 2.4s, like the original.

## Open points

- Mid-switch frames differ slightly in timing. The original's motion looks spring-driven, and ours uses fixed-duration curves fitted to sampled positions.
- The original's first frames could not be measured exactly: its count-up had already started before the page settled. The 1s count-up is fitted from the tail of that roll.
- Colours 6 and 7 of the ramp (for more than five parts) are guesses; the demo only shows five.
- The hover background in light mode (black at 0.04) is a guess mirrored from dark; only the dark hover was measured.
- Keyboard focus rings and the touch-size rules were not compared against the original.
