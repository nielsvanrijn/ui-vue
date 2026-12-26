# Approval Gates

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The component now matches the original frame for frame in dark mode. Over the 15-second recording the **final average diff is 0.35** (max 2.95, out of 255 per pixel). The only frames that differ are the middle of a ~360 ms transition, where the 10 fps samples catch the animation at a slightly different point. Light mode matches too: a static pair diffs at 0.37. `pnpm typecheck` shows 0 errors.

**What differed, and what I changed** (all inside `ui/agentui/agents/approval-gates/`):
- **Demo sequence:** the original loops a 14-second run. It approves the pricing change, then a "Start a browser agent" request comes in behind the stack. Next it approves the email with changes, rejects the browser agent ("The run stopped") and starts over. Our demo was static, with different data. `demo.vue` now plays that loop with the original's texts. It drives the component through its exposed `decide()`, so the motion is the real component's.
- **Stack layout:** the stack is now a fixed 360 px area holding a 338 px card. The card behind shows as an empty edge (11 px up, 95% size, 78% opacity), and a newly arriving card slides in from further back.
- **Motion:**
  - A decided card leaves as a compact card with an "Approved" / "Approved with changes" / "Rejected" badge. It drops 36 px and fades out over about 360 ms, while the next card rises in from 96% size.
  - "The run stopped" panel fades in.
  - The "Holds …" line fades in when the top card changes, and the "1 of 2" nav fades out when only one request is left.
  - The badge dot pulses on a 1.44 s cycle.
- **Sizes and spacing:** every element now sits at the original's position. The summary row's columns needed fixed minimum widths, and the diff box is capped at 128 px. Card padding, button sizes, badges, the decided rows and corner radii also changed.
- **Colours:** the component now has its own light and dark values (`--g-*`) for text, the 0.5 px edge shadows, wells, amber/red/green badges and diff lines. The decided labels now read "Approved with changes" and "Stopped the run".
- **Icons:** Coder uses `i-logos-claude-icon` and Researcher uses `i-logos-google-gemini-icon`. Growth agent keeps its initials. The chevrons and the approved tick use the original's Hugeicons glyphs (`arrow-down-01`, `tick-01`); the cross is Lucide's `x`, as in the original. The lock and the pencil are not in the free Hugeicons set, so they stay Lucide. The header's stacked-cards icon is an inline SVG, as in the original.
- **New files:** `GateMark.vue` (the agent avatar) and `GateInput.vue` (the diff or arguments block, used on the card and in an expanded decided row). `gates.ts` gained an `icon` field and the badge labels. `GateCard.vue` and `ApprovalGates.vue` were rewritten.

The decided list keeps its expandable rows, now in the original's layout (reason, a "Changed to: …" or red "Rejected – …" note, then the input). The card still has its Edit / Ask for changes textarea flow.

**Icon strokes:** chevrons, pager arrows and the Edit pencil at 1.8 and the decided row's cross at 3, as measured on the original.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; the card now fills a narrow preview instead of overflowing it.
Under a 560px card, as on the original: the summary has two columns with Run on its own row below, and the header drops the task name.

## Open points

- The lock and pencil are close Lucide stand-ins; the free Hugeicons set has no exact match.
- Not compared with the original: the pager chevrons and the empty-state tick (the original's demo never shows them).
