# Badge

Comparison with the original, an MIT port of its clean style.
Method: a 15 s dark-mode recording of the demo card in both versions, split into frames and matched, plus dark and light screenshot pairs. Diffs are mean grey (video) or RGB (screenshots) difference on a 0–255 scale.

## Comparison report

Badge now looks frame-identical to the original in both modes. Final average diff over 150 matched frames is **0.03** (max 0.04). The dark screenshot pair is at 0.027 and the light pair at 0.029. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/data-display/badge/`):

- **Badge itself:** nothing. Its sizes, paddings, tone colours, dot, live pulse, icon box and count pill already matched the original pixel for pixel.
- **Demo spacing:** the original wraps the card in 28px of vertical padding. Its header and footer are 44px tall with 16px side padding, the list has 4px vertical padding, and each row is 48px. Ours had 18px sides, 15px and 12px vertical padding and an 8px list padding, so the card was 14px taller.
- **Dividers:** the 1px `border-default` lines are now 0.5px inset shadows in `rgba(255,255,255,.08)` (light `rgba(0,0,0,.06)`).
- **Card:** the background is `#141416` in dark and white in light, and the light shadow gets the original's extra `0 1px 1px -1px` layer.
- **Text colours:** the original uses alpha whites and blacks, not our tokens. "Runs" is 62% (was highlighted white), row titles are 90% (light 88%), and meta text, "Needs you" and "Triage agent" are 45%.

## Open points

- The Scheduled and Paused icons are now the original's Hugeicons glyphs (`i-hugeicons-clock-01`, `i-hugeicons-pause`). The original draws them with a 2px stroke, Iconify's with 1.5px, so ours look slightly thinner.
- The demo card colours are hard-coded in a scoped `<style>` block because the original's greys don't follow the zinc tokens.
- Only the docs demo was compared. Other combinations (md size with a dot or icon, counts above 999, custom `max`) were not checked against the original.
