# Agent Checkpoints

Comparison with the affectUI original (https://www.affectui.com/components/agent-checkpoints), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Checkpoints now matches the affectUI original frame by frame in dark mode, and light mode matches in a still screenshot. Final average diff is **1.81** over 150 frames (max 3.24, at the rewind frame where the timing differs). `pnpm typecheck` passes with 0 errors.
**What differed and what I changed:**
- **Demo sequence:** ours showed a "running → done" pass that ended with "Switched to Stripe Elements" and then looped. Theirs runs 9 checkpoints:
  - after "Tests failing – 4 of 12", it branches from "Built the pricing table" into "Switched to Stripe Elements", "Tests pass – 12 of 12" and "Opened the pull request";
  - steps are 1.43 s apart, the Failed badge appears about 0.72 s after its row, and it holds about 5 s before restarting.

  I copied that order, with their titles, costs, times and file counts. Each restart uses new ids so the rows animate in again. Clicking Rewind yourself pauses the loop for 9 s.
- **Card:** 480 px wide (was 500), 12 px corners (was 16), their background and soft-edge shadow, and the overflow is clipped so a new row slides in from under the bottom edge.
- **Header:** their padding, a new branch icon (two dots and a line), and lighter text for the task and summary. The summary now uses fixed-width digits (`tabular-nums`), which made it about 3 px narrower, like theirs.
- **Rail:**
  - lanes sit at x = 22 with 14 px between them, and the left padding grows from 38 px to 52 px when a second lane appears;
  - the branch now uses their curve shape;
  - lines are 1.5 px. Plain dots have a radius of 3.5, the current one 4.5, each ringed in the card colour;
  - their blue shades (`#0190fe` for the line, `#4fb0fe` for the current dot; `#83c7fe` and `#0070d6` in light mode);
  - left-behind dots are hollow;
  - a white highlight sweeps once across the current dot when it lands.
- **Rows:** 18 px icon tile, 8 px gaps, 0.9-strength titles, a fixed 58 px files column with a new two-tone folder icon, a 30 px right-aligned time, and 11 px badges for Failed and Attempt. Left-behind rows fade to 50% (was 45%).
- **Motion:**
  - all transitions now use spring curves fitted to their measured timings (card height, padding shift, fades, line draw, row and dot pop-in);
  - a new row fades in and rises 4 px;
  - the "working" shimmer is their dark band sweeping across the title, repeating every 0.8 s while the row is running;
  - the Rewind button fades and scales in on hover.
- **Icons:** Slack, GitHub, Notion and Figma come from the installed Iconify logo sets. Stripe needed a white S on a purple tile, so I added an `icon` slot to the component and the demo uses it for that tile.

**Comparison method:** I compared the card area (528×340). For our recording only, the test script repaints the page background behind the card to their stage colour, so the different docs-page background doesn't inflate the diff. Before that the average was 3.61. One small leftover: our card sits at x = 423.59, so text renders about half a pixel softer. That offset comes from the docs page layout, outside my folder.

- AgentCheckpoints.vue
- demo.vue

## Open points

- The Stripe tile uses the new `icon` slot; consider a brand icon from Iconify instead of a custom slot.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
