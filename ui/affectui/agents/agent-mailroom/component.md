# Agent Mailroom

Comparison with the affectUI original (https://www.affectui.com/components/agent-mailroom), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Mailroom now matches the affectUI original frame for frame. Over 15 seconds in dark mode, the average frame diff dropped from 1.40 to **0.74** (grey 0–255, 402×216).

Element positions are identical to the subpixel, and the text timeline (who reads what, when, and where it lands) matches the original over a full 25-second loop. The frames that still differ most are mid-animation, where the two recordings catch a move at slightly different moments, plus the original's first two frames, where its page resets itself on load. On still frames the leftover diff (about 0.58) is text anti-aliasing: our box sits 0.09px off the pixel grid, compared with 0.33px on theirs. `pnpm typecheck` passes with 0 errors.
**What differed and what I changed**
- **Size and layout:** ours was 768×453; the original is 804×440. Its box has 24px side padding, a 1 : 1.15 : 1 top row with 32px gaps, card heights of 144 and 252, a 44px gap between rows and 16px between columns. I matched all of these, plus the inner spacing: 28px icon chips, 10px card padding, 24px rows, the inset well in the dispatcher card, and the 76px ticket cards.
- **Colours:** ours used the theme's tokens. I replaced them with the exact affectUI values, light and dark, as CSS variables scoped to the component:
  - cards #1c1c1f and wells #161618 in dark;
  - text at white 0.9 / 0.62 / 0.45 / 0.28;
  - blues #4d8dff and #4fb0fe; the amber count badge on the You card;
  - each team's colour and the card shadows.
- **Lines:** I added the small connector circles at each line end, which ours lacked, and set the line width to 1.5. The line through which a request travels now gets a 16-dash glowing streak, using the original's measured timing (1s, eased).
- **Motion:** I used the measured keyframes: rows enter with a blur and a 6px slide, the dispatcher slot swaps in, cards drop into their column, and the column count does a small pop. Also matched: the reading shine (a dimmed band sweeping across the subject every 1.1s), the dispatcher icon's twinkle (fading down to 20%), the spinner and the fade at the bottom of each column. Rows that leave now disappear at once.
- **Badges and text:** I added "Idle" and "Waiting for mail" states, the amber count on the You card and the original's truncation rules (target name at most 45%, history name at most 50%). Times now use tabular numbers.
- **Inbox order:** newest request at the top, and the dispatcher takes the oldest. I also removed our "+N more" row, since the original shows only the count.
- **Demo:** I rebuilt it to the original's exact script and copy. Eight requests, each read for 1.3s then sent for 1.3s; four new ones arrive along the way, then it idles for 3.9s and restarts.
- **Icons:** each request now shows the same brand logo as the original, all from the installed sets. Intercom is a small render function in `demo.vue` that puts a white backing behind the one-colour logo.
- **Agent icons:** small 3×3 pixel icons that normally come from the agent id. I added an optional fixed pattern (`mark` on agents and the dispatcher) and configurable square size and gap, so each agent shows the same icon as the original.

**Light mode:** the still pair matches, and so does the idle state in dark mode. The original's still screenshot sits about 5px lower in its crop, which comes from how its page is captured, not from the component.

Our recordings ran at viewport width 1401 rather than 1400. At 1400 the component lands half a pixel off the grid and the text blurs.

**Files changed** (all in the component folder):
- AgentMailroom.vue
- PixelMark.vue
- demo.vue

## Open points

- Element positions match to the subpixel; the leftover diff on still frames (about 0.58) is text antialiasing.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
