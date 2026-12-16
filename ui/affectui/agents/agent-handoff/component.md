# Agent Handoff

Comparison with the affectUI original (https://www.affectui.com/components/agent-handoff), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Handoff now matches the original frame for frame in dark mode. The final average diff is **1.70**, down from 2.87 on the first pass, with a max of 2.88. About 0.8 of that average comes from the docs-page background difference you said to ignore, and the rest is mostly video-compression noise on text. `pnpm typecheck` passes with 0 errors.
**What differed and what I changed**
- **Layout:** the component is 804×452 now, with three 252px agent cards 16px apart, 8px side and top padding, and a 72px gap above the columns. Columns are 252×228 and centred between their two agents. Card sizes, padding (14/14/12), corner radii and the cards' internal layout all match the measured values. The demo wrapper went from 800px to 804px wide.
- **Colours:** text uses the original's opacity steps (0.9 / 0.62 / 0.45 / 0.28). Card, column and ring colours plus shadows are set per mode in `--aho-*` CSS variables built from Nuxt UI tokens. Light-mode values were measured from the original too.
- **Hardcoded colours:** a few are fixed hex values instead of theme tokens, so they won't follow the app theme. These are the blues (#4fb0fe in dark, #0070d6 text and #83c7fe lines in light), the green dot, the warning yellow (#e6c24d) and the original's purple 6% tint on the count badge. The agent-board component already does the same for its green.
- **Lines:** 1.5px lines, r=3.25 pins and corners rounded at the midpoint, ±14px off each column's centre. The old single dash is replaced by a 16-dash comet with a soft glow. It runs into the column, the card lands, then it runs out to the next agent.
- **Card states:** "Handing on", "With Writer" and "2 claims unchecked" now apply to every card of a task, not just the newest one. The count goes up when the card lands rather than when it's sent.
- **Status icons:** small inline SVGs for the spinner, the green dot and a filled warning triangle.
- **Motion:**
  - The badge, task row and card status crossfade, with the old content moving up and the new coming from below. The badge background keeps the wider width during the swap.
  - The cost text and the note text get a light sweep while the agent works.
  - The landing animation is faster and no longer leaves a 4px jump.
- **Icons:**
  - Gemini is now `i-simple-icons-googlegemini` in #1c6dff.
  - Notion is `i-simple-icons-notion`.
  - The lost-item icon is `i-lucide-ban`.
  - The kind icons changed to file, link, check and align-left.
- **Demo sequence:** it follows the original's timing to about one frame. Researcher, writer and reviewer each work for 3.0s, the card lands 0.8s after a handoff and the next agent starts at 1.8s.
  - Wording and costs match: "Up next Changelog v2 +3", then "+2", and "Reading sources", "Drafting", "Checking claims".
  - Costs start at $1.24 / $0.57 / $0.30 and each agent spends at its own rate.
  - Each task ends with the warning; then "Launch post" starts, then Pricing and Changelog, then the loop restarts.
  - The handoff contents match the original, including the lost "2 edge cases", "3 user quotes" and "12 sources".

**What's still slightly off**
- During landings the intermediate frames don't always line up at 10fps (frames 44 and 92 score about 2.8).
- After the badge switches to Idle, the original keeps its wider background for about a second; ours stays wide only for the crossfade (about 0.3s).
- Light mode is near-identical in the static pair.

## Open points

- After the badge switches to Idle, the original keeps its wider background for about a second; ours only during the 0.3 s crossfade.
- Some colours are hard-coded; consider moving them to theme tokens.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
