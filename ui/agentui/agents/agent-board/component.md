# Agent Board

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Our Agent Board now looks the same as the original's frame by frame in dark mode, and light mode matches too. Across 150 frame pairs the average pixel difference is **2.69 out of 255** (worst 2.95). Most of what's left is the page background behind the board: theirs is `#1f1f21` and ours is `#1d1d1d`. That colour comes from the docs page, outside this folder. The rest is ours sitting about 0.4 px off horizontally, because the docs page centres the board on a fractional pixel.
**What differed, and what I changed (all inside `ui/agentui/agents/agent-board/`):**
- **Size and spacing:** the board is now 772 px wide, like theirs. Card paddings and gaps match. Project cards are laid out as 38 px header, 74 px note, 16 px bars and 24 px footer. Bars have 2 px corners, and footer avatars are 22 px, overlap by 5 px and follow the agent order.
- **Colours:**
  - Card background is a mix of the theme tokens (`bg` with 30% `bg-muted`), with their thin ring and shadow, separately tuned for light and dark.
  - Text uses the theme's main text colour at 46%, 62% and 90%. Agent names on project cards are the agent's colour mixed with 18% of the text colour.
  - The four agent colours are now theirs. Bars use the agent colour at 70%, lines at 42% and 1.25 px wide (55% when an agent asks you something), and ports at 60%.
  - The "working" dot is their muted green.
  - The "needs you" state uses the error colour for the dot, a light red note box, red text, and a small white Review button.
- **Lines:** lanes are now 14.4 px apart with 6 px corners. A line keeps the colour of the first update that drew it, which is how theirs behaves.
- **Logos and icons:**
  - Intercom and Linear are their brand blue and indigo.
  - Kenny and Keith get round coloured badges I drew myself (a purple circle and a red blob), which replace the pixel marks.
  - The folder icon is now theirs: a two-tone blue folder.
  - The OpenAI/Codex logo is already white, so I didn't touch it.
- **New options on the component:** an `agent-icon` slot and a `project-icon` slot (the agent one gives you the size), and a `color` on a project's source. The demo uses these for the badges and logos.
- **Motion** (re-checked against the original's `getAnimations()` timings and frame sequences, dark and light, here and on Agent / HQ):
  - Entrance: lines draw over 700ms `cubic-bezier(.32,.72,.24,1)` (dash offset 1 → 0), ports fade in over 300ms after 200ms, bars grow over 420ms and the faces on project cards fade over 300ms. Texts have no entrance.
  - A new update runs one spark along its whole route, straight through the cards: ten short dashes fading towards the tail, easing in and out, 5.5ms per px it descends. The agent, lead and project count it once the spark's head passes into the project; outputs when it ends.
  - A changed text blurs out upwards (260ms) while the new one blurs in from below (460ms after 80ms).
  - When a project starts needing you, "Needs you" and Review blur in over 420ms (Review 60ms later); the note box and lines change colour over 240ms and 200ms.
  - Status dots change over 240ms.
  - Numbers use fixed-width digits; this is also what puts the spaces around hyphens, as in "billing - api".
- **Demo:** it now runs their sequence:
  - Same starting state, then their 10 updates in the same order, one every 1.7 s, then a reset.
  - Claude asks for a sign-off on billing-api, and the question is cleared just before "Merged #603 after your sign-off".
  - An agent shows as working for 4.2 s after each of its updates.

One small difference remains: the Intercom bars are a little thicker than theirs, because I used the installed Simple Icons logo on a white backing.

## Options

- `size: 'default' | 'compact'` (default `'default'`). `compact` is the board as Agent HQ shows it:
  - 36px rows, 147px project cards, 84px between rows and 8px between cards.
  - Counts sit beside the names. Leads show "3 agents · N updates" (the updates of the agents they lead).
  - Leads and destinations are 232px wide and centred.
  - Leads only show their count in `compact`, where it fits on the line. The default demo is unchanged.
- Lines between two rows split the gap evenly: n lanes, n + 1 spaces. A lead's lines share one lane, as do the lines out of one output. Lines from a lead take the colour of the agent they reach, and lines into a destination the colour of the output's first update.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

Under a 640px board, as on the original (component page and Agent HQ at 390 and 768): no connectors, leads and agents wrap as chips without counts (6px apart, 16px between rows); in `default` size the chips are 34px pills with a 16px icon.

## Open points

- The Intercom bars are slightly thicker than the original's, because we use the Simple Icons logo (deliberate).
