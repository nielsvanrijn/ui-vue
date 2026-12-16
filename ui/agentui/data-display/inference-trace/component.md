# Inference Trace

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Inference Trace now looks frame-identical to the original in dark mode, and the light-mode static pair matches too. The final average diff over 150 matched frames is **0.37** (max 0.58). The highest frames are ones where the moving sheen on the running bars sits at a slightly different spot. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/data-display/inference-trace/`):

- **Numbers:** the original uses tabular figures on the whole card, so the title's "3.1 8B" was narrower in ours. The card now sets `tabular-nums`.
- **Bar colours (dark):**
  - load is `#e6c24d` and prefill is `#0190fe`.
  - decode is `#7dcf9f`.
  - KV cache is prefill mixed into the card at 38%, and stream is decode mixed in at 45%. The same formulas give the light-mode values, so the light-only colours are gone.
  - Decode stripes are 3px colour and 1px gap (was 3/2), and the gap is decode mixed into the card at 55%.
- **Running bars:**
  - Ours had a soft eased sheen and a blinking light cap at the leading edge.
  - The original has a fixed 58px triangular white band (peak 60%) that sweeps linearly across the bar every 1.5s, starting when the bar appears. There is no edge cap.
  - The 520ms grow-in on bars is gone too: the original's bars appear at their real width.
- **Spinner:** lucide's loader-circle was thinner, lighter and showed a 270° arc. It is now a small inline SVG: a ring at 20% of the accent colour with a solid ~100° `#0190fe` arc, 1.6/16 stroke and butt caps, spinning in 0.9s.
- **First-token marker:** the line in the chart sat half a pixel off and was too bright. It is now a 1px repeating gradient, 3px dash and 1.5px gap, at 65% opacity, on the exact first-token x. The footer mark uses the same dash and moved 4px right.
- **Header tile:** now card-coloured with the card's ring and drop shadow (was a lighter `#232325` with only a ring). The Meta logo is `#0467df`.
- **Spacing:**
  - 2px gap between the tick row and the first row.
  - The "0" tick starts exactly at the track start (was nudged 1px left).
  - Footer background is 6% white (was 5%).
- **Icons:** Tokenize uses `i-lucide-text-cursor` (an I-beam, like the original) instead of `type`.
- **Demo:**
  - The clock ticks in 50ms steps, like the original's readouts.
  - The decode token count rounds up (`ceil`), so the counts match the original value for value.

## Open points

- **Stream icon:** the original's is a single sine wave. Lucide has none, so `i-lucide-audio-waveform` stays. Load uses lucide `cpu`, which has an inner square that the original's chip lacks.
- **Sheen phase:** ours depends on when each bar mounts, which matches the original's behaviour. Its colour on the striped decode bar was not measured separately.
- **Light mode:** checked with one static pair in the done state. The first-token line there is about 70% opacity in the original against our 65%.
- **Light-mode sheen:** the 60% white peak was measured in dark mode only. Light mode uses the same value, unverified.
- **Entrance motion not compared:** the row fade-up and the badge tick pop on first load. Recordings start after load, and the loop restarts instantly in both.
