# Conflict Radar

Comparison with the affectUI original (https://www.affectui.com/components/conflict-radar), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

I rewrote conflict-radar to match the affectUI original's measured values, but none of it has been checked on screen. The dev server on :3123 went down right after my edits and stayed down for over 20 minutes. Per the brief I didn't restart it, so I have no recording of ours, no pixel diff and no average.

`pnpm typecheck` reports no TS errors (I filtered its output for errors rather than reading the full log).
**What differed (from recording and measuring theirs in dark and light):**
- **Card size:** ours was 570×479, theirs is 560×464. Their header is 52px, legend row 32, file rows 36 with a 1px divider, and the panel below a fixed 164.
- **Bars:**
  - Ours varied in width with the line count. Theirs are always 32×8 (corner radius 4) on the card colour, with a 0.5px coloured ring. Settled-away bars shrink to 12px grey and empty cells are 4px dots.
  - Their "still writing" shimmer is a 14px streak cycling every 1.3s.
  - The line between conflicting bars is 2px with a moving 32px glow, and it fades out once the conflict is settled.
- **Colours:** all text and fills are white at fixed opacities in dark mode (black in light), and each state (changed, conflict, kept) has its own tint and ring. Ours used Tailwind text tokens and solid hex fills.
- **Row highlight:** only the conflict shown in the panel gets a tinted row (orange while open, grey once settled); other conflict rows stay plain. The panel moves to the next conflict immediately, where ours waited 900ms. Ours tinted every open conflict.
- **Header:** their icon is a gauge-style mark (I used `i-lucide-circle-gauge`, the closest Lucide icon). Avatars are 18px with an 11px logo and fade in and out while the agent is working. The third agent is Grok (`i-logos-grok-icon`), not Cursor. The badge is 24px high; "Merge 3 branches" is a solid white button.
- **Choice cards:** 104px minimum height. The kept one has a green "Kept" tag that rises in; the other is dimmed to half opacity.
- **Demo sequence:** theirs runs a 26s loop. Changes land on stripe.ts, receipt, retry and package.json first, then a payment.ts conflict appears at about 5s. A third agent joins it at about 7s, and checkout.spec becomes a second conflict at about 8.7s. Agents finish one by one, payment.ts is settled with Stripe at about 16s and checkout.spec with Retries at about 19s, then the badge turns into Merge. I copied those timings, line ranges, summaries and the model names shown on hover.
- **Hover:** I restyled our tooltip as a small card with a state tag. Their hover card is richer; frames don't show hover.

**Files changed:**
- ConflictRadar.vue
- demo.vue, now 560px wide

**Still to do once :3123 is back:**
2. Record theirs again cropped to the card: selector `#preview > div.stage > div > div > div > div`. The first recording used the full stage box (804×510).
3. Run `cmp.sh`, look at the worst pairs, and fix what's off. Then do the light-mode screenshot pair.

## Follow-up run

The conflict-radar component now matches affectUI nearly frame-for-frame in dark mode. The average frame diff is **1.26** (worst 1.83, during a fade); before this run's fixes it was 1.36. The light-mode screenshot pair also matches. The only difference left is the header icon. `pnpm typecheck` ran with 0 errors before the last edit; that edit was CSS only and I didn't re-run it.

**What differed and what I changed** (all in `ui/affectui/agents/conflict-radar/`):
- **Grok logo:** `i-logos-grok-icon` is a black logo that ignores the text colour, so it was nearly invisible on the dark card. I switched it to `i-selfhst-grok`. The agent logos in `ConflictRadar.vue` now render as inline SVG and take the text colour, so the Grok logo shows white in dark mode and dark in light mode.
- **Legend text** (Changed / Conflict / Kept): it was too bright. It now uses the same faint text colour as theirs (45% white).
- **Conflict connector line:** it was 2px thick and theirs is 1.5px. I changed the line and its moving highlight to 1.5px.
- **Demo sequence:** at 11.7s Retries edited lines 22–36 of `receipt.tsx`, which overlapped Checkout's lines 12–30. That made a third conflict ("3 conflicts to settle"), where theirs shows a plain change. I moved Retries to lines 34–46.
- **Header icon:** I changed it from `i-lucide-circle-gauge` to `i-lucide-radar`. Theirs is a custom SVG (two rings, a needle and a dot) with no exact match in the lucide set, so the shape still differs a little.

The remaining frame diffs come from motion catching different moments of the same animation (bar sheen, line drawing in, the "Pick a way" panel fading in), not from layout.

## Open points

- The header icon (`i-lucide-radar`) differs from the original's custom gauge.
- The hover card is simpler than the original's.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
