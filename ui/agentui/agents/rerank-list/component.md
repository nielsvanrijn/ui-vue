# Rerank List

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of the original, matched frame by frame against a 22 s, 30 fps recording of ours, plus per-frame timelines measured on both live pages and a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

In dark mode, Rerank List looks frame-identical to the original on still frames. The light-mode pair also matches. The final average diff over 150 matched frames is **0.64** (max 2.82). Still frames score 0.5–0.65. Every frame above 1.0 falls in the first ~30 ms of a sort or a question swap, where the two recordings caught different moments. `pnpm typecheck` passes with 0 errors.

**What differed and what changed** (all in `ui/agentui/agents/rerank-list/`):

- **Layout, colours, type and demo data:** these were matched in an earlier pass: card, tray, rows, bars, pill, the "Into the prompt" line, the three demo questions with their chunks, and the scores. That pass ended at an average diff of 0.84.
- **Question swap:**
  - Ours ran the list out-in (the old list first, then the new one) with shorter timings.
  - The original crossfades. The old query and list leave over 260 ms `ease`, moving 6 px up. The new ones enter after 110 ms over 380 ms `ease`, moving up from 6 px below.
  - Both now overlap the same way. The leaving list is laid over the entering one.
- **Column label:** "Similarity" / "Relevance" now switches instantly, like the original, instead of crossfading.
- **Sort motion:**
  - The row glide is a `linear()` curve resampled from the original's measured row positions, running over 700 ms (was 650 ms).
  - The kept-row background, shadow and fade now run 320 ms `ease`, fitted to the original's measured values.
- **Rhythm:**
  - One question took about 6.53 s against the original's 6.45 s.
  - The beats are now 900 ms found → 6 × 298 ms scoring → 417 ms settle → 3605 ms hold. The two loops now stay within about 50–100 ms of each other per question.
- **Header:** the header sat 1 px lower. Its top padding is now 4 px.
- **Agent mark:** the gap between squares is now 1.5 px (was 1.44 px).

## Open points

- **Source tile glyphs:** the original draws small filled glyphs (a document with a fold, lines, a speech bubble). Ours uses outlined `i-lucide-*` icons at 10 px, so the tiles look slightly lighter inside.
- **Fast-motion frames:** the remaining larger diffs are in the first frame of a sort or a swap. They come from sampling phase, not from a different motion. Comparing at a higher frame rate for both recordings would confirm this.
- **Pill colour:** the "Top 3 → prompt" colour change was not measured frame by frame. It uses a 200 ms colour transition.
- **Not checked:** hover/focus states, the pager that opens on pause, and narrow widths (under 440 px the bars hide).
