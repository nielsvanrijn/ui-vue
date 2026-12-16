# Agent Plan

Comparison with the affectUI original (https://www.affectui.com/components/agent-plan), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Plan now matches the affectUI original frame for frame in dark mode, and light mode matches too. The average frame diff is **1.58** (median 1.54) on a 0–255 grey scale, down from about 3.5 before. `pnpm typecheck` passes with 0 errors.
**What differed and what I changed**
- **Size and layout:** our card was 460px wide; the original is 440. I rebuilt each row as a grid with the original's measured spacing. The left padding shrinks from 30px to 10px when the plan starts running, which frees the space the drag handle used. The header, list, "Add step" row and footer spacing now match too.
- **Colours:** our text, code chips, lines, rails, step circles and shadows were Nuxt UI defaults. They now use the original's dark and light values, built on `--ui-text-highlighted` plus component-scoped colour variables (`--apl-*`). Blue and red are now #4fb0fe / #ff6b5f in dark and the original's values in light.
- **Step markers:** the running spinner is smaller and thinner (14px). The done check and the failed "!" now sit in 12px icons on a coloured circle, with the original's pop-in and line-drawing animations. The line between finished steps now fills in blue from the top.
- **Footer:**
  - The buttons were Nuxt UI buttons; they're now plain 28px buttons matching the original (white "Run plan" with a play arrow, outlined Cancel, Run again and Retry from here).
  - Error text was 13px and is now 12px.
  - The "Running · n of 5" text has the original's shine sweep (1.6s).
  - The elapsed counter starts at "1s".
  - "Stopped · step 4 failed" is red.
  - "Done in 10s" now uses fixed-width digits like the original.
- **Motion timings** now follow the original: rows slide into a new order (420ms), the "Add step" row folds away, footers and step times fade in, and the rails fade in with a short delay.
- **Icons:** I used `i-lucide-*` sized to match the original's stroke weight. The status marks and the play arrow are small inline SVGs, as before.
- **Demo:** I removed the "Start over" button the original doesn't have. The demo now runs the original's loop: memo moves up at 1.2s, run starts at 2.7s, steps take 1.3 / 1.1 / 1.3s, the slides step fails after 1.4s and is retried 1.6s later, then it shows "Done in 10s" and starts over after 3.7s. Clicking Run or Retry yourself stops the automatic loop.

**What's left**
- The worst frames are all transition moments (the reorder, and the switch from review to running), so they're about timing, not appearance.
- The only other visible difference is the small list icon in the header: lucide's dots are slightly smaller than the original's.
- I compared only the card area, so the docs page's slightly different stage background (outside this folder) isn't counted.

The files I changed are `/Users/nielsvanrijn/Documents/personal/ui-vue/ui/affectui/agents/agent-plan/AgentPlan.vue` and `/Users/nielsvanrijn/Documents/personal/ui-vue/ui/affectui/agents/agent-plan/demo.vue`. Backups of the previous versions are in the `cmp-agent-plan` folder as `AgentPlan.orig.vue` and `demo.orig.vue`.

## Open points

- The Start over button was removed to match the original; check whether anyone relied on it.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
