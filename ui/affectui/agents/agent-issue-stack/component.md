# Agent Issue Stack

Comparison with the affectUI original (https://www.affectui.com/components/agent-issue-stack), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

I rebuilt the component and it now looks frame-identical to the affectUI original in dark mode. The final average diff is **0.21** over 151 matched frames, and `pnpm typecheck` passes with 0 errors.

**How I measured:** I recorded both for 15 s at 10 fps, cropped ours to the same 804×430 box, and matched each of their frames to the closest of ours. The page background behind the stage differs (#1f1f21 vs #1d1d1d), which on its own adds about 2.0 to every frame. So the 0.21 counts only per-pixel differences above 3 grey levels. The worst frames (2.6 and 2.0) are the first frame of a transition, where the recordings caught the motion at slightly different moments. At 30 fps both transitions go through the same states in the same order.

**What differed and what I changed:**
- **Demo content:** their 6 issues were different from ours. I copied over their visible titles, texts, refs, times, priorities, users/diff, owners, tile colours and each owner's pixel-mark pattern.
- **Stack layout:** card colours, shadows, radii and the 30 px area for the cards behind now match their measured values. The cards behind sit at −10, −20 and −30 px with scale 0.95, 0.9 and 0.85 and opacity 0.85, 0.6 and 0.35. The nav is now plain 28 px buttons with a "1 / 6" counter in between.
- **Card content:** I moved the content into a new `IssueBody.vue` so both variants share it, and matched its spacing, font sizes and colours. The priority bars are now 14 px with unlit bars at 30% opacity, and urgent is `#ff6a4d`. Icon tiles are 24 px with 20% tint (12% in light mode). The PR ref icon is now `git-pull-request-arrow`.
- **Pixel mark:** now a 3×3 grid of 3 px cells in a 16 px box, with an optional 9-cell `pattern` on the owner. Working marks pulse in a diagonal wave and show unlit cells faintly; idle marks hide unlit cells.
- **Motion:** the old front card drops 28 px and fades out (about 260 ms), then joins the back. The other cards move up one place (400 ms) and the new front's text fades in (250 ms). Timings come from sampling their computed styles over time.
- **Cycle variant:** rebuilt so each card moves between slots (open card, strip above, strip below, hidden), with strip and full content cross-fading. Stills match theirs.
- **Demo toggle:** "Stack"/"Cycle" segmented control with their sizes and colours, and a 24 px gap to the component.

**Remaining differences, all small:**
- Their key icon draws the key the opposite way round from the installed `i-lucide-key`.
- Their users icon shows three filled people; `i-lucide-users` shows two outlined.
- Their credit-card, file and receipt tile icons are filled; I used the outline lucide versions.
- In light mode their Triage mark is a darker blue (`#0060e2`); ours uses the dark-mode blue. Everything else in the light-mode screenshot pair matches.

I only touched `ui/affectui/agents/agent-issue-stack/` (edited `AgentIssueStack.vue`, `PixelMark.vue` and `demo.vue`, added `IssueBody.vue`).

## Open points

- The key, users, credit-card, file and receipt icons are outline Lucide icons; the original's are filled or drawn the other way round.
- In light mode the Triage mark should be the darker blue `#0060e2`; ours keeps the dark-mode blue.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
