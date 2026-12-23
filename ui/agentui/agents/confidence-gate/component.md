# Confidence Gate

Where an AI decides on its own and where a person checks. Every recent decision is a square on a 0.50–1.00 score scale, and a draggable threshold splits them into "on its own" and "human review". Our own build (pro item) from the public docs and the live demo (DOM, computed styles, screenshots and frame series), not from the original's code.

## Files

- `ConfidenceGate.vue`: the component. Input card, gate card (chart, threshold, stats), the two ways out, and the wires between them.
- `GatePixelMark.vue`: the 3×3 pixel mark. Its pattern comes from an id. It twinkles while busy and finishes its wave when it stops.
- `GateRoll.vue`: rolling digits for the stats.

## API

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `decisions` | `GateDecision[]` | – | Oldest first. The last one is shown in the input card. Each decision is `{ id, score, correct?, source?: { name, logo? }, title?, text?, output?: { name, value } }` |
| `model` | `{ id?, name, subtitle? }` | – | Its pixel mark comes from `id` (or `name`) |
| `auto` / `review` | `{ label, via?, logo? }` | "On its own" / "Human review" | Without `logo`: a bolt / a person mark |
| `threshold` | `number` | `undefined` | Controlled; use `v-model:threshold` |
| `defaultThreshold` | `number` | `0.85` | |
| `min` | `number` | `0.5` | Lower scores sit in the first column |
| `window` | `number` | `80` | Number of latest decisions shown and counted |
| `arrivedLabel` | `string` | "Just came in" | Subtitle of the input card |

- **Emits:** `update:threshold`.
- **Slots:** `source-logo` (`{ source }`), `auto-logo` and `review-logo`.

### Behaviour

- **New decision:** when the last decision's id changes, the input pieces blur out and in one after another (staggered by 70 ms), a light runs to the gate and both marks twinkle. At 0.62 s the square slides 14px into its column with a short ring, and the stats, the decision tag and the way-out count (with a bump) update. At 0.98 s a second light runs to the way out, its count is tinted until 1.8 s and the live region announces the decision.
- **Stats:**
  - **Automated:** share of decisions at or above the threshold.
  - **Accuracy:** right share among the automated decisions whose outcome is known.
  - **Caught:** wrong decisions below the threshold, out of all known wrong ones.
- **Threshold:** a native range input over the chart. It moves in steps of 0.01, Home and End jump to the ends, and its `aria-valuetext` says how much runs on its own. The flag gets a focus ring only for the keyboard.
- **Square size:** squares shrink when a column grows taller than the chart (3 squares per row, 7 px at most).
- **Narrow layouts:** below 760 px of container width the cards stack and the wires are hidden. Below 420 px the two ways out stack too.
- **Reduced motion:** nothing animates; the new decision and the numbers just appear.

## Checked against the original

I compared dark and light screenshots, then frame sequences of whole cycles in dark and light, plus the browser's animation timings (comet, swap, slide, roll, bump, wire and port transitions), against the live page.

- **What matches:** the layout (column ratio, 36 px gaps, card sizes), colours in both modes, type sizes, wire and port geometry, the comet light, the swap and slide keyframes, the count bump, and the demo's starting chart (72 decisions, 10 wrong, the same column heights), its six messages and its score sequence, with a new decision every 2.8 s.
- **Differences:**
  - The pixel mark's pattern uses our own hash, so "Jev" looks different.
  - The original's counts and Automated figure flicker for one frame when a decision comes in (and the count bumps then); ours don't.
  - The ring on a newly landed review square is our guess (pink); only auto squares were sampled.
  - Scores after the 18th decision repeat; the original's sequence goes on.
  - The default bolt is our own drawing.
  - The Intercom mark is `i-simple-icons-intercom` tinted blue in the demo.

## Open points

- Stacked layouts: the original moves the wires aside when the cards stack; we hide them (narrow-layout round).
