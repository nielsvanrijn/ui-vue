# Tool Call Card

Comparison with the original, an MIT port of the Clean variant.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Tool Call Card now looks frame-identical to the original in dark mode, and the light-mode static pair matches too. Final average diff over 150 matched frames is **0.10** (max 0.67). The only frames above about 0.3 are mid-transition ones (the error card folding open, the retry folding it shut), where the two recordings caught different moments. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/tool-call-card/`):

- **Demo:** this was the big difference. Ours was a static showcase (an open `search_web` card, a group with a CRM error and a "Run again" button). The original plays one agent turn on a loop, and the demo now does the same:
  - **Layout:** a user bubble ("Compare CRM pricing for our 10-person team and check open deals.") sits above a tool group in a 460px chat column, 56px from the top, with an 18px gap.
  - **Bubble:** 88% max width, 14px/1.45 text, 10px × 14px padding, 18/18/6/18px corners, `#f0f0f0` / `#171717` in light and `#262628` / `#ededed` in dark.
  - **Scale:** the group is drawn at 1.08× (CSS `zoom`), like the original.
  - **Sequence, on an 11.4 s loop:**
    - `search_web` runs for 1.5 s.
    - `fetch_page` times out after 1.2 s and opens with the error and Retry.
    - 1.6 s later it is retried, and it succeeds after 1.1 s.
    - `crm.list_deals` runs for 1.3 s.
    - The group folds shut 1.3 s later and stays shut until the loop restarts.
  - **Restart:** each run mounts a fresh group that is closed and then folds open, so the title fades in and the chevron turns, as in the original.
  - **Content:** the arguments, results, summaries and error text are the original's, and the icons are `i-lucide-search`, `i-lucide-file-text` and `i-lucide-database`.
  - **Durations:** the cards show fixed durations (1.5 s, 1.0 s and 1.2 s) and the group shows fixed totals (2.7 s and 5.0 s), so every loop shows the same numbers.
- **Icons:** Lucide glyphs fill more of their box than the original's own 16px glyphs, so they read about 15% too big and too thin. They now render as inline SVG (`mode="svg"`) and are drawn smaller with a heavier stroke:
  - In the card header: a 14px glyph with a 1.4px stroke, in the same 16px box.
  - In the group's icon stack: 10.5px with a 1.125px stroke.
  - The search glyph now matches the original pixel for pixel.

Everything else (card, header, status icons, code panels, error panel, group header, motion) already matched the clean source and needed no change.

## Open points

- `i-lucide-file-text` is slightly taller than the original's page glyph (15 vs 13 px); no closer Lucide icon was found.
- Mid-transition frames differ only because the recordings sample different moments. The original's restart fold looks a frame further along than ours at the same time, but I did not tune this further.
- Clicking in the demo (toggling a card or the group, or pressing Retry) does not stop the loop. The next scripted step overrides it. I did not check how the original behaves there.
- Copy, "Show all" and hover states were not compared frame by frame: the original's demo never shows them.
