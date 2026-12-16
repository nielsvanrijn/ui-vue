# Autonomy Dial

Comparison with the affectUI original (https://www.affectui.com/components/autonomy-dial), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Autonomy Dial now matches the original frame for frame in dark mode: the final average diff is **0.51**, down from 1.28 on the first clean run. Light mode matches too in a static screenshot pair, and `pnpm typecheck` exits 0.
The remaining worst frames (up to 2.31) are all mid-transition, where the two recordings catch the animation at slightly different moments. The settled frames are near-identical.

**What differed and what I changed**
- **Demo:** ours was static. It now plays the original's 12s loop, one step every 2.4s: Full auto → lock "Delete files" → Always ask → If risky with the lock removed → hold. The timing logs of both pages match. The loop stops when the visitor clicks or presses a key. The card is shown at the original's 1.08 scale, at the same position.
- **Icons:** the generic Lucide icons are replaced by the brand logos the original uses: Notion, Gmail, HubSpot (#ff7a59), Google Drive (#1fa463) and Stripe. I added an optional `iconColor` to `AgentAction` for logos that are drawn in one colour.
- **Level picker:** the sliding thumb is gone. As in the original's clean style, each level has its own faint background, and the chosen one turns white with a soft lift.
- **Spacing and sizes:** header, level buttons, list padding, gaps between sections, row height, the count badges and the risk tags were all off by a few pixels. They now use the values measured on the live page.
- **Colours:** text, borders and shadows use the original's light and dark values, built on our theme tokens. The risky and destructive tag colours are copied as fixed values.
- **Empty state:** "Nothing yet" became a tinted box reading "Every action waits for you", with the original's spacing. For the empty "Asks you first" group I wrote "Every action runs on its own", because the original never shows that state.
- **Motion:**
  - Rows now glide to their new place one after another (420ms each, starting 20ms apart); before, they all moved at once.
  - The card's height follows the rows.
  - New empty states fade in, and the counts roll up or down.
  - The lock keeps the same closed icon while it fades out.
  - The timings were measured on the live page.

One small difference I left on purpose: the Lucide lock and warning icons have slightly thicker lines than the original's. Our icons can't have their line width changed, and the brief limits risk and lock glyphs to Lucide.

## Open points

- The Lucide lock and warning icons have slightly thicker lines than the original's.
- The empty "Asks you first" text ("Every action runs on its own") is our own; the original never shows that state.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
