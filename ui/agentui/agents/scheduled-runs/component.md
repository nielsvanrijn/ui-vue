# Scheduled Runs

Compared with the original. This is our own build, made from the public docs and the live demo.
Method: a 15 s dark-mode recording of both versions, split into frames at 10 fps and matched, plus a light-mode screenshot pair. Diffs are the mean grey difference on a 0–255 scale.

## Comparison report

Scheduled Runs now looks frame-identical to the original in dark mode, and the light-mode static pair matches too (diff 0.16).

- **Dark mode:** the final average diff over 150 matched frames is **0.64**. The median is 0.42 and still frames are about 0.3. Before this pass the average was 2.48 and still frames were about 1.1.
- **Frames that still differ:** all are mid-flight frames (a card in the air or the stack collapsing) where the two recordings caught different moments. They peak at about 3.
- **Typecheck:** `pnpm typecheck` passes.

**What differed and what I changed:**

- **Stack layout and motion:** this was the biggest difference.
  - In the original, the list is a grid of rows that stretch to fill the column. When a card leaves, it fades out in about 150 ms and its row collapses to zero height, but the row stays. The free space is shared over all rows, so the remaining cards spread out instead of sliding to the top.
  - On restart every row grows back at once.
  - Ours used a flex list with a 10px gap, and the cards that left were removed. Now cards that leave keep a collapsed row until the loop restarts. They are marked inert and hidden from screen readers.
  - The list now has `minmax(0,1fr)` columns, so truncated text can't widen it.
  - The list is 4px wider on each side, as in the original: cards are 212px wide instead of 204px.
- **Flight into a session:**
  - Ours scaled the week card from the stack size. Now it moves and narrows its width, so the text stays at its normal size and re-truncates as the card narrows.
  - The card has the original's purple glow (`rgba(166,81,240,.28) 0 12px 28px -10px`), and its z-index is raised while it flies.
  - A split task shows its stack face (full %, no "1/2") until its other pieces drop in.
  - Those pieces now come in with `translateY(-6px) scale(.96)` over 480ms.
  - The first card after a loop restart flies after 300ms instead of 900ms.
- **"Everything's scheduled":**
  - It is centred in the list area (top 34px, 4px inset) instead of the whole column.
  - Type is 12px with a 20px line height, in the faint colour (0.28 alpha) instead of the muted one.
  - It fades over 0.3s after a 0.3s delay instead of popping in and out.
- **Spacing:**
  - Cards in a session are 3px apart instead of 4px.
  - The stat icon-to-number gap is 3px instead of 4px.
  - The gap between day name and date is 4px instead of 6px, and the date uses tabular figures.
  - The Auto/Manual buttons have a 5px gap instead of 6px.
- **Counter badge:** the "To schedule" badge is at least 20px wide with its number centred, as in the original.
- **Logos:**
  - Mono brand logos (GitHub, Notion, OpenAI) are now the strong colour (#fff in dark, #000 in light) instead of 0.9 alpha.
  - Gemini in the header is now `i-simple-icons-googlegemini` with the original's blue-to-purple gradient, set through a new optional `logoColor` on `ScheduledAgent`, which takes a CSS colour or gradient.
- **Card detail line:** uses tabular figures, and the title and detail carry a `title` tooltip.

## Open points

- The stat icons are the closest Lucide icons, not exact matches. The original draws its own 16px icons:
  - Its pull-request icon has a third circle.
  - Its link icon is smaller than `i-lucide-link`.
  - Its file icon has no folded corner.
- In the original, the card in the stack stays visible at its old spot for about 150ms while its flying copy leaves. Ours fades its row at the same pace, but flight frames still differ slightly in phase.
- Light mode was only checked with a static screenshot. The purple flight glow is the same in light and dark, which I haven't checked against the original's light mode.
- I didn't compare drag-and-drop, Manual mode, agent focus, the details popover or the narrow (stacked) layout frame by frame.
- The docs-page background behind the stage differs slightly. That is outside this folder.
