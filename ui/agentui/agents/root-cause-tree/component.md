# Root Cause Tree

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair; computed styles, SVG geometry and transition curves sampled from the live page. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Root Cause Tree now looks frame-identical to the original in dark mode. The light-mode static pair (final state) matches too, with a diff of 0.03. Final average diff over 150 matched frames is **0.08** (max 0.62). Still frames are at 0.02–0.05. The frames above about 0.2 are single frames mid-fade, where the two recordings caught different points of the same 200 ms transition. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/root-cause-tree/`):

- **Base colour:** the root text colour was the strong grey (0.9 white). It is now the soft grey (0.62), as in the original. The failure summary "5 hypotheses to check." is muted, like a hypothesis that hasn't been checked yet.
- **Header:**
  - The tree glyph now uses the original geometry (a smaller rounded block and 1.9 px dots), with a faint 45 % connector.
  - The "Investigating" pill has 6/4 px padding, a 10 px spinner with a 25 % track, a 0.9 s spin, and a 200 ms fade. Before this, a CSS layering issue had given it a 5 px padding.
  - The count has a 156 px right-aligned minimum width.
- **Card rows:** the three rows no longer shrink, so the status row is 18 px tall instead of 17, and icons and text sit 0.5–1 px lower, as in the original.
- **Failure card:**
  - It has a 204 px minimum width.
  - The alert icon sits in a 10 px slot.
  - "4 of 12" takes the free space.
  - "Investigating" shows only while a hypothesis is being checked. Before, it showed for the whole run.
  - "Cause found" fades in 0.7 s after the cause is confirmed, once the lit path reaches the top.
  - The card gets the raised shadow while the evidence panel shows it.
- **Status glyphs and numbers:**
  - The "not checked" ring is now r 2.9 with a 1 px stroke.
  - Status text and "+1" use tabular figures.
  - Gate labels and the evidence kind label have 0.5 px letter spacing.
  - The code block background is 3.5 % white.
  - "Fix it" is 92 % white in dark mode.
- **Motion** (I measured the curves on the live page):
  - The lit path draws in 0.4 s `ease`, with a 400 ms delay per step up the tree. It was 0.3 s with a 260 ms delay.
  - Titles, tiles and cards change in 0.3 s instead of 0.4 s.
  - The evidence panel's height animates over 0.22 s `ease`, and its content fades in over 0.2 s on every change.
  - The "Root cause" badge fades in over 0.2 s.
- **Demo:** the script now matches the original's loop. It lasts 22.5 s, and the first check starts 1.8 s after a reset. Each check takes 1.8 s, with 0.9 s between checks. Before, it lasted 22.9 s, the first check started at 2.2 s, and one gap was 0.8 s.
- **Accessibility label:** the failure card's label no longer counts the hypotheses below it, and it says "investigating" only while a check is running.

## Open points

- **Icons:** the database and alert icons are the original's Hugeicons (`i-hugeicons-database-02`, `i-hugeicons-alert-02`), but the original draws them at a 2 stroke, so ours are thinner. The terminal is the original's own drawing, and the brand icons are Iconify icons (`i-lucide-square-terminal`, `i-simple-icons-stripe`, `i-simple-icons-github`). Two of them differ slightly at 11 px:
  - The terminal glyph is a little squarer.
  - The Stripe "S" is smaller inside its purple tile.
- **Fade timing:** the remaining diff is the phase of the fades, which the recordings sample at 10 fps. The fade durations themselves match the measured curves.
- **"Investigating" in the failure card:** it appears and disappears without a fade. I didn't measure whether the original fades it.
- **Not checked:**
  - Light mode during the animation; only the final state was compared.
  - Hover and focus states.
  - The narrow list layout against the original. I only checked that it still renders.
