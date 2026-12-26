# Plan vs Actual

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; dark and light screenshot pairs of the overrun and finished states. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Plan vs Actual now looks frame-identical to the original in dark mode, and the light-mode pairs match too. Final average diff over 150 matched frames is **0.23** (max 1.34). The only frames above ~0.7 are the moments when a step starts or ends: the two recordings caught the same state one demo-second apart. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/plan-vs-actual/`):

- **Layout:** the name column went from 218px to 188px (110px when narrow), and the rows are now a grid with a 14px gap, so the chart starts 30px after the name column. The header uses 12px vertical padding instead of a fixed minimum height. The "Step" header row is a 30px flex row with 10px uppercase text and 0.5px letter spacing.
- **Axis:** the range used to be "later finish plus a minute". It now leaves 92px for the label after the later finish, as the original does, so a fifth tick (4:00) appears once the run falls behind. The range is a registered CSS property, so bars and ticks glide to the new scale over 0.7s instead of jumping. Ticks are 0.5px and fade in.
- **Plan, ETA and now lines:** they stop above the footer and the chips sit below them, 2px from the line. The plan line uses the ghost-edge colour. The ahead/behind band is a flat 6–7% tint between plan and ETA. The now line has a 5px dot with a ring in the card colour. When the run finishes, the ETA chip reads "Done".
- **Header stats:** the value takes the tone colour (orange) for Cost when over budget and for Time while the run is past its plan, fading back to white once it is done. The live shimmer is faster (0.9s) and lighter. The status chip is at least 92px wide with centred text, and in dark mode it keeps the neutral chip background while only its text takes the tone.
- **Colours:** the dark card is `#1c1c1f`. I retuned the chip, now line, expected, actual, over and ok fills and edges to the measured values, and added separate band colours for the gap.
- **Rows:** new icons for done, running (14px spinner) and waiting. They pop in on a state change and their colour fades over 240ms. Labels show the duration in the text colour and the rest in the muted colour. A running step shows its delta as soon as it runs over by 2s or more. Differences under 2s count as "on plan" everywhere.
- **Running bar:** the old light sheen is replaced by a dark sweep along the bar and a pulsing glow at the leading edge. Once a step runs over, the glow moves to the orange part.
- **Footer legend:** swatches are 14 × 8px with 2.5px corners, drawn as pseudo-elements.
- **Demo:** step costs and start times now match the original's numbers. It ticks with `requestAnimationFrame` instead of a 100ms interval, so the clock and bars move smoothly.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the demo still bleeds to the preview's edges at every width (`stage-bleed`), and a scan found no content running past the preview.

## Open points

- Only 0:06–2:35 of the run was compared frame by frame; the overrun and finished states (3:00 on) were checked on screenshot pairs, and whether the original moves bars in steps was not checked.
- The dependency lines (`deps`) are our own; the original demo doesn't show them.
- The narrow layout (< 560 px) and hover dimming of related steps were not compared.

Responsive review (Dec 2026): narrow axes label every n-th tick so the labels stay about 44px apart. This may deviate from the original on tablets and phones.
