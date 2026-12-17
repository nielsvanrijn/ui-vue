# Deep Research Progress

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched, plus light-mode and finished-state screenshot pairs. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

In dark mode the frames now look identical to the original. The light-mode pair and the finished ("Ready") pair also match. Final average diff over 150 matched frames is **1.37** (it was 8.11 before), with a max of 5.48. On still frames the diff stays around 1.1. Nearly all of that is text antialiasing, because the docs page places the component at a fractional x. The frames above 2 come from the list's smooth scroll and the skip moment, where the two recordings caught different points of a transition. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/deep-research-progress/`):

- **Card:** corners went from 14 to 16px. A 0.5px hairline and a soft drop shadow replace the 1px ring. The background is the theme's dark card mix in dark mode and white in light mode.
- **Colours:** the original uses translucent text, not our zinc tokens. I added scoped variables for light and dark:
  - text: white at 90 / 62 / 46%, black at 88 / 61 / 45% in light
  - hairlines at 8% (6% in light)
  - the blue (77 141 255 at 85%, #0060e2 in light) and its soft tints
  - the green, and the writing-card tint
- **Header:** now 14 / 14 / 0 / 18px padding, with the agent mark in a 16px box. Gaps are 8px, the model pill is 22px tall with 5px inner gaps, and the clock sits 8px from Stop. Stop is a 28px raised button with 10px padding. The header now sizes to its content, so it shrinks to 36px once Stop is gone, as in the original.
- **Body:**
  - **Layout:** padding is 12 / 14 / 14px and the columns are 1fr : 1.3fr with a 36px gap. The column headings are 24px tall, with 4px above the lists.
  - **Report list overflow:** the list is now a `grid-cols-1` grid. Before, long summaries made it wider than its column.
- **Source rows:**
  - **Tiles and status:** tiles have 7px corners and a 0.5px edge. The status box is now 14px, not 56px. The tick is 10px, and the spinner is a 12px ring with a faint track, turning every 0.8s.
  - **Reading and queued:** the reading row tint is 12% blue, and its title shimmers like a text sweep, not with an overlay. Queued rows sit at 50% opacity.
  - **Skipped rows:** they sit at 45%, with a struck-through title and an 11px "Skipped" label.
  - **New rows:** they fade up when they're added.
- **Report sections:**
  - **Card:** 61px tall with 10 / 10 / 10 / 12px padding, 10px corners, and a 10px gap after the 16px icon column.
  - **States:** done cards are raised, queued cards are outlined with their content at 60%, and the writing card gets the blue tint, ring and glow.
  - **Icons:** done has a 16px green circle, writing has the spinner, and queued has a 12px dashed circle.
  - **Summary row:** the gap before the cite stack is 10px.
  - **Cite stack:** 18px tiles overlapping by 5px, each with a 1.5px ring in the card colour, and a "+N" label 4px after them.
  - **"Dig deeper":** now a 22px icon button that only shows on hover or focus.
- **Line:**
  - **Shape and ends:** it ends 22px below the card top. The corners are 6px arcs instead of quadratic curves. The 3.25px end dots are drawn above the cards.
  - **Comet:** the old single glint is now a comet: eight stacked dashes at 30% each, with a 3px blue glow, running source → section in 0.93s ease-in-out. The base line is 1.25px at 34%.
- **Footer:**
  - **Size and spacing:** 52px tall, 18px between items and 6px inside each one, with 14px icons.
  - **Text:** labels at 62% and figures in highlighted 13px medium. "/ 15" is at 46%.
  - **Ring:** 16px.
  - **Finished state:** a green "Ready" pill and a solid "Open report" button with no arrow, which fades in.
- **List scrolling:** the list only scrolls once the reading row is almost out of view. Then it brings that row just above the middle. The bottom fade is 22px. This matches the scroll positions measured on the original.
- **Demo:**
  - **Opening:** the original opens with a short search phase. Six sources show (4 / 6) while section 1 finishes, then the other nine arrive at about 0.9s.
  - **Reading cycle:** each source reads for 1.7s, and when it's read its words and citations land. The next source starts 0.38s later.
  - **Closing a section:** a section closes 0.65s after its last source. A skipped source follows 0.69s later, and the next section starts 0.35s after that.
  - **Finish and loop:** Ready comes 0.64s after the last section, and the run restarts after 5.2s.
  - **Content:** the medium tile is black, and Gemini and YC use simple-icons. The PDF mark has a lighter stroke, and the last summary matches the original.
- **Bug fix:** the quote highlight in the hover card used the class `drp-mark`, which AgentMark also uses, so the agent mark picked up a blue background. The highlight is now `drp-hl`.

**Icons (Hugeicons pass):** the Sources and Citations footer icons now use the original's Hugeicons (`globe-02`, `quote-up`); the rotated Lucide quote is gone. The source ticks stay Lucide's `check`, which is what the original draws.

## Open points

- The docs page places the component at a fractional x (about .59px). That softens text and 1px lines and accounts for most of the ~1.1 diff left on still frames.
- Footer and card icons still on Lucide stand-ins: Words (`i-lucide-text`, 3 lines; the original has 4), Report (`file-text`) and Dig deeper (`telescope`); the original's glyphs there have no exact match in the free Hugeicons set.
- The intercom tile in the original shows a smaller white glyph on a full blue tile. Ours uses the simple-icons glyph across the whole tile.
- The text shimmer colours, and the timing between our first run and the original's after-reset run (their reset waits about 0.7s before section 1 closes), are close guesses. I didn't measure the light-mode shimmer.
- Not compared: hover card, keyboard focus states, the stopped state and narrow layouts. None of these show in the original's demo.
