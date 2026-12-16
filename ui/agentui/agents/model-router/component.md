# Model Router

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; screenshot pairs of the dirty, deploying and deployed states and of the open fallback menu; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Model Router now looks frame-identical to the original in dark mode, and the light-mode static pair matches too. Final average diff over 150 matched frames is **0.13** (max 0.16); before the changes it was 0.29, with the streaks and table numbers clearly different on zoomed pairs. The demo is static apart from the streaks, so what is left is mostly where individual streaks happen to be in each frame. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/model-router/`):

- **Card:** ours used a 22px padding, a 12px radius and a Nuxt UI ring. It is now 480px wide with padding 16/18/14px, a 14px radius, and a 0.5px ring plus a small drop shadow. Everything is laid out on the original's grid: 14px between header, cost row, flow, table and footer, and 10px above the fallback box.
- **Colours:** ours used zinc tokens (muted and dimmed text, accented borders). The original uses white/black at fixed alphas, so I added component-scoped CSS variables with light and dark values for:
  - body text: 0.62 / 0.61
  - names and numbers: 0.9 / 0.88
  - labels: 0.46 / 0.45
  - soft fills: 0.04 / 0.03
  - rings: 0.08 / 0.06
  - the selected tab: 0.08 / 0.06
  - bar tracks: 0.1 / 0.07
  - the switch blue: `#4d8dff` / `#0060e2`
  
  The lane colours are now `#f04438`, `#e8b000`, `#5fc88a` and `#0190fe`.
- **Header and cost:** the env pill is 24px tall with 6px corners, a 6px dot and a 3px halo. "Live policy" now gets a "·" separator. The price is 22px at weight 500 with −0.44px tracking. The strategy tabs are 26px tall with 10px side padding, 6px corners and a 2px gap.
- **Flow geometry:**
  - The lanes are now the original's shape: they leave a gate at x=4, split between 26% and 51% of the run, and end 10px before a 176px names column.
  - Lanes sit 30px apart, starting 26px from the top, with 38px below.
  - The halo is 2 + share × 0.16px wide at 11% opacity, and the line is 1.25px at 38%.
  - The end dots have a 1.5px ring in the card colour. The model names are 12px with 14px logos.
- **Streaks:**
  - Ours were a fixed set of looping, blurred dashes with a hard head. The original keeps launching streaks at random, about four a second, picking a lane in proportion to its share.
  - Each streak is a soft glow made of twelve centred dashes 3–36px long, each at 14% opacity, with a 2.5px drop shadow in the lane colour.
  - Each streak runs the lane at a random 112–144px/s.
  - I rebuilt that, including about nine streaks already in flight on load, so the first frame isn't empty.
- **Table:** the numbers (share %, p95, cost) are 0.9 white, not muted. The columns are 78, 48 and 62px with 12px left padding, the rows are 32px and the header is 28px. The share bars are 28 × 4px with 2px corners and an 8px gap.
- **Fallback box and pickers:** the box has 8/10px padding, 10px corners and a soft fill. The switch is 28 × 16px. The pickers are 26px tall with padding 0 6 0 7, 7px corners, a raised card-coloured fill, a 12px chevron and a 14px arrow between them.
- **Open menu:** the menu is `#232326` with 4px padding, a 0.1 ring and a deep shadow. It has a 28px header row, 30px options and a 13px check.
- **Footer:**
  - The status dot is 6px. "Deploy policy" is 30px tall with 8px corners, in the strongest text colour, at 35% opacity while disabled. Revert matches its size.
  - Deploying now reads "Policy v14 · Deploying…" with a 10px spinner.
  - After a deploy the button says "✓ Deployed" and the status says "Deployed to chat-prod" until the next change, as in the original. The demo's deploy now takes 0.8s, like the original's.

## Open points

- **Light-mode guesses:** the dirty-state "−44% vs live" pill colours and the open menu's colours and shadow in light mode are guesses; only dark mode was measured.
- **Price roll:** when the strategy changes, the original rolls the price digits. Ours tweens the number instead; mid-change frames will differ.
- **Menu focus:** with the menu open, the original shows a focus ring on the selected item. Ours marks the keyboard cursor with a fill only.
- **Not compared:** hover dimming and the narrow container layouts (stacked top row, p95 column hidden).
- **Card background:** in dark mode the background is our token mix (#1c1c1f), one level off the original's #1c1c1e.
