# AI Answer

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions from a fresh start (the original reloaded, ours remounted through the router), split into 10 fps frames and matched; a light-mode screenshot pair and a hover-preview pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

AI Answer now looks frame-identical to the original in dark mode, and the light-mode pair and the citation preview match too. The final average diff over 149 matched frames is **0.24** (max 0.94). That leaves out four frames where the original's page is blank while it reloads. Still frames are at about 0.2. Frames while the answer is writing average about 0.4, because the two recordings catch different words in the middle of their fade. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/chat/ai-answer/`):

- **Sources row:**
  - **Card count:** ours showed two cards and a "+4" tile. It now shows three cards and a "+3" tile, in a grid of three equal columns plus a 52px tile. Below 480px it shows two cards.
  - **Cards:** padding is now 8/10/9px, corners 8px, and the gap 4px. The ring and border are replaced by a hairline shadow with a soft drop.
  - **Favicons:** each logo now sits on a white 14px tile with 4px corners. The number label is 10px/500 with 0.5px letter spacing.
- **Demo data:** six sources as in the original (Notion, Slack, Wikipedia, Google Flights, Airbnb, Booking.com), with its titles, hosts and citations (`[1,3]`, `[2]`, `[5,6]`, `[4]`, `[5]`).
- **Colours:** the original uses white/black alpha greys, not our zinc tokens. I added component-scoped variables with light and dark values for:
  - the card (`#1c1c1e` in dark)
  - text at 0.9, titles in pure white/black, muted text at 0.62, faint at 0.46, dim at 0.28
  - hairlines, chips and the blue accent (`rgb(79 176 254)` in dark)
- **Answer:**
  - The list uses real disc markers with an 18px indent, 4px between items and 8px between blocks.
  - Citation chips are 18px tall with 5px corners, 11px/500 text and a softer "+1". They sit 1.1px higher, so they no longer stretch the line.
- **Label and caret:**
  - The label has its own two-star sparkle in the accent colour, which breathes and twinkles while busy. A white highlight sweeps over the muted label text.
  - The caret is a 6px blue rounded square inside the newest word, so it fades in with that word.
- **Follow-ups:** "Related" is 10px uppercase. Each item has a hairline on top, 6px vertical padding and a thin chevron in the dim colour.
- **Footer:** 44px tall with a hairline on top.
  - **Stop:** now a raised 28px button with an 8px square.
  - **Actions:** 28px buttons with 2px gaps, solid copy and thumbs glyphs, and a stroked regenerate arrow. The thumbs-down glyph is the thumbs-up flipped vertically, as in the original.
- **Source preview:** a 300px card with 10px corners and 4px padding, centred under the chip and kept 8px inside the answer. Rows are 8/10/9px. A snippet appears only when the chip cites a single source.
- **Motion** (measured on the live page):
  - **Reading:** cards rise 4px from 97% scale over 450ms, starting at 120ms and 90ms apart. Writing starts about 1.06s in.
  - **Writing:** the first word comes 40ms later, then 38 words per second. Each word fades out of a 3px blur over 420ms, and chips pop from 80% scale.
  - **Done:** the related block and its items rise 3px with an 85/65ms stagger, and the actions rise one after another 45ms apart. The height glides over 400ms. "Answered in 3.4s" matches.
- **Timing:** words now follow the clock instead of chained timeouts, so a busy main thread no longer stretches the stream. Before this, ours showed "Answered in 3.5s". Writing also waits until the cards have started.
- **Demo:** the demo reserves the original's 684px stage height, so the card doesn't move the page around while it grows.

## Open points

- **Original's missing card:** in plain screenshots, without scrolling, the original often leaves the Wikipedia card blank, while its screen recordings show it. I matched the recordings.
- **Glyph shapes:**
  - The copy glyph is a small inline drawing of two squares, because Lucide's copy icon can't be filled cleanly.
  - The thumbs are Lucide's, filled. The original's cuff has a thin gap that ours doesn't.
  - The sparkle is my own path and close to the original but not identical.
- **Guessed values:**
  - Hover tint and lit-card shadow in light mode.
  - Exact keyframes of the sparkle and the shimmer direction.
  - Feedback-reason chip spacing once opened.
- **Not compared:** the thumbs-down reasons row and the stopped state.
- **Text rendering:** cards at fractional x positions render text a little differently from the original, which adds about 0.1 to still-frame diffs.
