# Agent Consensus

Comparison with the affectUI original (https://www.affectui.com/components/agent-consensus), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Consensus now matches the affectUI original in dark mode almost frame for frame. The final average diff is **1.20** (median 1.19, max 2.82) on a 0–255 grayscale scale, over 150 frames of theirs matched against ours. `pnpm typecheck` passes with 0 errors.

Most of the remaining diff that you can see on every frame is the page background and a slight tint (their card is rgb(28,28,31), ours 28,28,28 from the theme's neutral gray). The worst frames are a few transition moments, like the reset and the swing to consensus. Those differ by roughly one frame of timing and change from run to run.

**What differed and what I changed:**
- **Sizes and spacing:**
  - Card corners 12px instead of 16.
  - Header top padding 12px with 24px lines.
  - Agent rows 10px radius, 10/14px padding, 7px gap, mark in a 16px box.
  - Answer cards 14/12px padding with a 2px gap between rows. The second row also had the wrong line height (16 instead of 20px), which pushed the label down 2px.
  - Vote bars 3×11px.
  - Detail icon 14px with a 5px gap.
  - Disagreement panel and spacing below the board: 4px + 10px.
- **Colours:**
  - Text now uses the original's opacity levels (90/62/45/28%).
  - Agent palette changed to theirs.
  - Exact greens (#4ade80 dark, #1f8a3b light), because the theme's success green was off.
  - Amber for "No consensus".
  - Agent rows at 5% (3% in light).
  - Card and option shadows, plus the stronger shadow on the winning answer.
- **Status pill:**
  - Text now reads "Round 1 · 2/5 answered".
  - New progress pie.
  - Pill width animates and the new label fades in.
  - "No consensus" has no icon.
- **Lines:**
  - Width 1.5 at 90% opacity with round caps.
  - Losing votes are dashed at 50%.
  - Lines start and end exactly at the ports.
  - Several votes for one answer sit 5px apart.
  - Retracting lines go solid, meet in the middle of the port and use the original's measured easing (430ms).
  - The spark is now a 10-step fading tail. The old version never moved because its keyframes didn't animate in Chrome.
- **States:**
  - Any agent that voted against the winner turns grey, not only those with a reason.
  - The "Consensus" badge grows in width.
  - The winning answer's port pops in.
  - On reset, the disagreement panel hides at once and collapses 280ms later.
  - The square marks twinkle with empty squares hidden, as theirs do.
- **Demo:** same vote order as the original (Architect, Cost, Security, Data, Ops), one step every 0.9s, round 2 at 6.3s and 7.2s, and a 13.5s loop. Each agent keeps the original's mark, using a new optional `mark` field on `ConsensusAgent`.

**Light mode:** the static pair matches. The one thing I saw is that their winning port looked faint in one screenshot, although its computed style is the same as ours, so I left it.

Two limits:
- The check icon and the "column store" icon are the closest Lucide icons, so their stroke is slightly thinner than the custom originals.
- To record at the same size, my recording script makes our demo wrapper a centred 804×430 stage like theirs, snapped to whole pixels. That only happens in the script; nothing outside the folder was changed.

- AgentConsensus.vue
- AgentMark.vue
- demo.vue

## Open points

- The check and "column store" icons are the closest Lucide icons; their stroke is slightly thinner than the original's custom icons.
- The card tint was measured before the theme moved to zinc; re-check it against #1c1c1f.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
