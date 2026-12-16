# Extraction Review

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched, plus lossless screenshot pairs of the final state (dark and light), the "Mark as wrong" form, the saved failure case and the Invoice tab. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Extraction Review now looks frame-identical to the original in dark mode. The final average diff over 150 matched video frames is **0.47** (max 0.65), and most of that is video compression. On lossless screenshots of the same state the diff is **0.12** in dark mode and **0.13** in light mode. The form, saved-case and Invoice states also measure between 0.11 and 0.35. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Scale and frame:**
  - The original lays the component out at 1200 px and scales it to 0.63 in a 756 px frame. Ours scaled to the full stage width, about 0.74.
  - The demo frame is now 756 px wide, with the same 2 px canvas padding and a reserved height of 650 px, enough for the open form.
- **Colours:**
  - Ours used zinc tokens and Tailwind palette tints. The original uses its own neutrals: cards are #1c1c1e (white in light mode), text is white at 0.9, 0.62, 0.46 and 0.3 opacity, and fills are white at 0.07 and 0.04.
  - The component now defines these as scoped CSS variables with light and dark values, together with the original's shadows (0.5 px ring plus a soft drop) and inset rings.
  - Field colours are the original's five hues. Chips mix them with the card colour, marks use 13 % opacity, and wires use 45 %.
- **Type:**
  - The original sets `tabular-nums` on the whole component. Without it, "#48213" was narrower, which changed where the input text wrapped.
  - Keys, types and calls use the original's monospace stack.
- **Layout:**
  - Every box now matches the original to within 0.1 px, including tabs, cards, rows, chips, pills and the failure list. For example: tabs are 40 px, field rows are 34 px with 2 px gaps, and the field card has 12 px padding.
  - Headers have 6 px padding with a 28 px tile.
  - Our extra wrapper paddings and rings are gone.
- **Wires:**
  - Wires now end at the row's left edge and run under the cards. Only the 3.25 px ports sit on top.
  - Wires on the same line of text start 8 px apart. Line ends are round.
  - The selected field's wire is solid at 1.75 px. The link from the row to the card ends 24 px below the card's top.
- **States:**
  - Ours showed placeholder skeletons in the card while a field was read. The card now always shows the selected field, like the original.
  - The selected field's words get a stronger tint and a ring.
  - Unfilled rows show a 64 × 8 shimmer bar.
  - The pixel mark uses 3 px squares with hidden cells. The `field-extractor` seed already gave the original's pattern.
- **Logos:**
  - Gmail now uses `i-selfhst-gmail`, which has the original's colours.
  - Intercom gets a new `solid: 'framed'` style: the brand-coloured glyph on a white plate inside a tile.
  - The Orders, CRM and Books tiles use the original's colours, and Books has a document glyph.
- **Form:**
  - It is rebuilt to the original's measurements: 32 px input with an inset ring, 26 px reason chips with a 4 px gap, a lesson box without a tile, and 28 px buttons.
  - The primary button is #ededed in dark mode and #171717 in light mode.
- **Motion:**
  - One field fills every 660 ms, after a first read of 670 ms.
  - Values and the card content come in from blur(6 px) and translateY(6 px) over 380 ms. The source pill fades in 140 ms later.
  - Row highlights and chip colours change over 220 ms.
  - Wires draw over 650 ms and the card link over 520 ms, both ease-out cubic, and ports fade in after 220 ms.
- **Demo data:**
  - The order_total lookup now uses the original's call and record.
  - The Acme MSA lookups use `accounts.search("Acme")` and "Lena Park · since Oct 2026".

## Open points

- The remaining video frames above about 0.55 are mid-transition ones, where the two 10 fps recordings caught different moments of a step.
- The Intercom, PDF, Orders, CRM and Books glyphs come from Iconify (Lucide and Simple Icons), so their inner shapes differ by a pixel or two from the original's custom glyphs.
- Text renders very slightly differently because the original loads Inter as a variable font and the docs app uses static Inter weights. This is outside this folder.
- Not compared: hover states, keyboard focus styles, the narrow (stacked) layouts below 1060 px and 640 px, and the reduced-motion path. They follow the same tokens but were not measured against the original.
- The unfocused input ring is a guess (the original's input is always focused when the form opens).
