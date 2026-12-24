# Decision Table

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Decision Table now looks frame-identical to the original in dark mode, apart from the request photos. The light-mode static pair matches too. Final average diff over 150 matched frames is **1.13** (max 1.85). With the photos masked out it is **0.89**. Almost all of what is left comes from the docs page's fractional x position (see Open points). `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/decision-table/`):

- **Structure:** the rules were an HTML table with a 44px number column and borders from Nuxt UI tokens. They are now a CSS grid with ARIA table roles:
  - a 34px number column, then fr columns from each input's and output's `width`;
  - a 48px header and 44px rows, cells padded 6px 10px;
  - a 1px divider before the first output.
- **Card:** ours had a ring card with a muted request panel. It is now a 756px card with:
  - 16px corners and the original's hairline ring and drop shadow;
  - a 38px head with 14/16/18px padding;
  - a 64px request panel and a table box, both with 14px side margins and 12px gaps;
  - a 56px foot.
- **Colours:** the original uses its own white/black alpha greys, not zinc tokens. I added component-scoped variables with light and dark values for:
  - text: base, muted, faint, strong;
  - lines, the divider, panel and pill fills;
  - the blue check colour, and green, amber and red (text plus a background tint).
  The card background still comes from the theme tokens.
- **Type:** every number is tabular, as in the original. That made "12 days", "7 rules", "≤ 30" and the order numbers the right width. Head 13px, chips and outputs 12px, conditions 13px, headers 12.5/11px, foot 12.5px.
- **Head:**
  - The 3×3 pixel mark is now 3px dots in a 16px box. At rest it shows an "I" pattern. While checking, every dot pulses to 20% opacity over 1.2s, staggered by 120ms.
  - The version tag and the hit-policy pill (18px inverted "F" box) got the original's sizes.
- **Request:** a 32px photo instead of initials, 13/12px name lines with a 13px source logo, and 26px value chips. While its input is checked, a chip turns blue.
- **Checking motion:**
  - The current row gets a blue tint and a 2px bar on the left.
  - The cell being checked gets a 1px blue ring that drops in, and its column header gets a blue label and an underline that grows in.
  - Each cell's result pops in as a 16px circle with a check or a cross.
  - A failed row's cells drop to 55%, and the failed condition to 50% within that.
- **Decision:**
  - The matching row turns green with a green bar and a bold green number, and a light sweep crosses it.
  - Its outputs pop in late.
  - Unchecked rows fade to 40%.
  - The foot shows "Rule 3 → [badge] [logo] Refund" with a text arrow, sliding in from 4px above.
- **Outputs:** 24px tone badges, and logo steps with a 20px white logo tile and a 12px icon.
- **Foot faces:** 22px. The current one has a blue ring, the others sit at 55%.
- **Timing:** ours used ~105ms per cell. The original takes ~74ms per cell, waits ~270ms after a failed row and ~350ms before deciding, and holds a decision for 3.2s.
- **Request swap:**
  - The original does not reset at once. For ~270ms the new request's values are re-evaluated up to the old cursor, with marks popping in again, and the old matching row turns blue.
  - Then the check starts again from rule 1. Ours now does the same.
  - The name and the value chips slide in from 4px above, the chips 80ms later.
- **Demo:** the original's four requests in the same order and with the same values: Lena, Noah, Sofia and Theo, sources Intercom, Gmail and Slack. Column weights match the original's measured widths. The width is 756px with no extra padding.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- Photos are local portraits from `ui/agentui/portraits/` (deliberate), so the faces differ from the original's avatars.
- Guessed: the active header label and chip colours (the original never settles them in its 0.2 s transition) and the light-mode blue row tint.
- Our rule notes differ in wording from the original's; they are hidden in the demo.
- Not compared with the original: the rule card on row click, hover and focus states, the Note column (from 800 px) and narrow widths (ours scrolls sideways below 640 px).
