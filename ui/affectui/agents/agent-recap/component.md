# Agent Recap

Comparison with the affectUI original (https://www.affectui.com/components/agent-recap), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Recap now matches affectUI frame for frame in dark mode. The final average frame diff over 150 matched frames is **0.84 / 255**. The 2× still diff is **1.52** in dark and **3.26** in light. Most of what's left is anti-aliasing: our card sits at x=423.59 and theirs at a whole pixel, and the page that places it is outside my folder.

`pnpm typecheck` fails, but none of the errors are in `agent-recap`. All three are in `agent-roadmap/AgentRoadmap.vue`, which another agent seems to be editing right now.

**What differed and what I changed** (all in `ui/affectui/agents/agent-recap/`):
- **Size and layout:** the demo was 832 wide and is now 804, like theirs (`demo.vue`). Card padding is 16/16/12 with a 14px radius. The gaps, header spacing, lane trays (14px radius, 4px padding, 32px heading) and cards (90px tall, 10px radius) now use their measured sizes. Every text box now has the same position and size as theirs.
- **Colours:** their text opacities, card/tray colours, chips, outlines and shadows are now set as variables for light and dark. So are the dot colours, the red for failed items and the green "Done" tag.
- **Chart:** peaks are now simply added together, with a narrower width and their per-count heights, and the line sits a little above the bottom. The traced curve now matches theirs within 1px. The grid is hourly with lines at 0/25/50/75/100%, the line is 1.5px at 50% white, the fill fades from 9%, and the dots are 5px with a ring in the card colour.
- **Buttons and numbers:** buttons are plain `<button>`s that copy their ghost and solid styles. Digits are tabular only where theirs are (times, counts, chips), which fixed the text cut-offs.
- **Lane counts:** each lane's count now shows its total from the start; only the header numbers count up during the opening replay, as theirs do.
- **Icons and logos:** the "needs you" icon is now `i-lucide-user`. Drive and Linear are now one-colour `i-simple-icons-*` logos in #1fa463 and #5e6ad2. Linear used to render blank.
- **Demo text:** the merge card now reads "needs a code owner".

One addition to the component's options: `RecapEvent` (in `recap.ts`) has a new optional `logoColor` field, so a one-colour logo can be tinted.

Their component doesn't move after load. Both versions open with the same replay: the line draws in, then cards and counts appear. Its timing may differ a little.

## Open points

- The light still diff is 3.26, higher than dark; mostly antialiasing from the fractional position.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
