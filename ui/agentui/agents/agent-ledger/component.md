# Agent Ledger

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Ledger now looks frame-identical to the original in dark mode, and the light-mode screenshot pair matches too. Final average diff over all 150 of their frames is **0.71** (worst 2.84); steady frames come in at 0.33–0.8, and it started at 0.82. `pnpm typecheck` still fails, but only with 2 errors in `agent-monitor/AgentMonitor.There are none in agent-ledger.

**What differed and what I changed**
- **Demo sequence:** theirs starts with one row and adds the next ones one at a time: the second after 1.5 s, then one every 1.1 s, up to 8 (including the Slack "Posted in #launch" row). At 10 s it points at the price change's Undo, at 12.2 s it undoes that change plus "Updated 212 deals", and at 24 s it starts over. Their clock runs fast: each 100 ms tick adds 2.2 s ("just now", then 11s, 13s…). The demo now plays this on its own clock through the `now` prop. I removed the Replay button, set the width to 640 px and reserved the stage height, so the header doesn't jump as rows are added.
- **Dependencies:** "Updated 212 deals" builds on the price change (it gets "Also undone"), and "Sent email" is irreversible and builds on price and coupon (it gets "Can't undo").
- **Component:**
  - Sizes now match the original: rows 56 px with padding 9/12/9/10, logo tiles 28 px with radius 7, list radius 10 with padding 4, and a fixed 108 px right-hand slot.
  - Lines between rows are 0.5 px and start 50 px in. They hide next to a highlighted row.
  - Text uses their four white (or black) opacity steps (90/62/45/28 %), plus their exact accent, warning and highlight colours.
  - The "before → after" arrow is now a text character.
  - Undo/Redo are plain buttons (24 px, sitting 6 px past the slot edge) instead of `UButton`. The flags are 11.5 px with a 4 px gap. The header counts are spaced 14 px apart.
- **Motion:**
  - New rows grow in height together with their padding (the row is a grid, so content stays centred at the top as it grows). Their content then fades in from 4 px above, starting 140 ms later.
  - The strike line takes 380 ms, and rows further down the dependency chain follow 110 ms later.
  - Undone rows go grey and fade in 300 ms.
- **Small behaviour changes:** "just now" now lasts up to 10 s (was 5 s). The component exposes `undo(id)` / `redo(id)` so the demo can trigger them.
- **Icons:** header icon is now `i-lucide-square-text` (closer to their custom glyph), HubSpot is `i-simple-icons-hubspot` in #ff7a59, Slack is `i-logos-slack-icon`. Stripe is drawn in the demo's icon slot as a rounded #635bff tile with `i-simple-icons-stripe`.

**Why it doesn't reach 0:** the leftover diff is text edges. Our page centres the component at a fractional x position (505.59 px), so text lands on half pixels. The worst frames are mid-animation captures where the two recordings sampled the row-growing animation at different moments, so rows sit 2–5 px apart.

- AgentLedger.vue
- demo.vue

**Icons (Hugeicons):** the "Can't undo" lock is `i-hugeicons-square-lock-01`. The original draws the same Hugeicons lock without the keyhole stroke, which Iconify does not have.

**Icon strokes:** Undo and Redo at 1.8, as measured on the original. The "Can't undo" lock keeps the set's 1.5; it could not be measured on the original.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

Responsive review (Dec 2026): below 480px the time slot shrinks to its content and the action keeps its full text before the target truncates. This may deviate from the original on tablets and phones.
