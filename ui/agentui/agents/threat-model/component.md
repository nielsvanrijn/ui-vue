# Threat Model

Comparison with the original, our own build from the public docs and the live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched. Static pairs with reduced motion were used for exact pixel checks in dark and light mode. Diffs are the mean grey difference on a 0–255 scale.

## Comparison report

Threat Model now looks frame-identical to the original in dark mode. Final average diff over 151 matched frames is **0.59** (max 0.82), down from 1.23 at the start. Light mode matches too: the static pair diff is 0.63. What's left is the customer photo, the icon shapes, and frames where the two recordings caught the glow or the light at slightly different moments. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/threat-model/`):

- **Zoom:** the original scales the diagram with CSS `zoom`, so text is laid out at its zoomed size. Ours used `transform: scale()`, which scales a rasterised layer, so every glyph and edge was slightly off. We now use `zoom`, and the outer box height is rounded to whole pixels so a centred diagram doesn't land on half pixels.
- **Geometry:** side ports sit 42px down the card instead of 39px. Ports have a radius of 3.25, wires have round caps, and boundaries have 16px corners with a 0.14 white hairline in dark mode.
- **Type and card details:**
  - **Text:** the root uses tabular numbers and a 20px line height.
  - **Detail line:** no longer has its 1px top margin. It is drawn 1px higher, which lands it on the same device pixels as the original.
  - **Tag row:** padding is now 6px left and 4px right, with tags in a flexible group and an 8px gap before the count. The row is drawn 1px higher, for the same pixel reason as the detail line.
  - **Pills and count:** pills use an 18px line height. The count has 5px padding and a 20px line height.
  - **Boundary tag:** starts 12px in.
  - **Icons:** the database glyph and service logos are 14px.
- **Risk colours:** the risk count badges use a 14% tint. Medium-risk squares use 17% amber, and an active risky square gets a stronger tint (22.5% red, 27% amber) instead of a saturate filter. An active medium wire is 60% amber.
- **Light:** the single head-and-tail stroke is replaced by four stacked dashes, each 0.3 opacity, 2px and butt-capped. Their lengths are 1–4× min(18, 0.175 × path length), so the light is brightest at the head and fades back. It has a 3px drop-shadow glow in the flow's colour and travels to the end and off it in about 700ms with a standard ease.
- **Card glow:** it used to be a linear band. It is now a span 140% of the card wide that passes once in 1.15s and fades in and out at the ends. Inside it, three blurred radial blobs drift, morph and breathe. They are blue (red or amber on a risky flow). The span comes in from the side the connector enters, sits under the card content, and starts at about 80% of the light's travel.
- **Agent mark:**
  - **At rest:** shows a fixed pattern (top row, plus the two outer dots of the middle row) at 85% colour.
  - **While sending:** whenever the agent sends any flow, not only a risky one, the dots pulse between 1 and 0.2 over 1.2s, corner to corner, 120ms apart.
- **Timing:** the demo traces at 1500ms per flow, like the live preview, and the component holds 1.2s after the last flow before starting over.
- **Reduced motion:** the original keeps stepping the highlight (wire, ports, square, live region), with no light, glow or twinkle. Ours did nothing, and now does the same as the original.
- **Demo photo:** now a woman's portrait, closer to the original's. It is not the same image.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

Containers too narrow for the diagram at 62% zoom (about 570px, so phones) get a stacked layout of our own instead of the original's small, scrolling one: grid columns become rows, flows run from top to bottom, and the text keeps its size (12px names, 11px details, down to a 334px wide container). Cards show the name on up to two lines and only the PII tag; the other facts are in the info card. Boundary labels sit at the bottom left. It zooms below 325px and scrolls only when more than three cards sit side by side. The wide layout is unchanged.

## Open points

- The customer avatar is our own portrait; the original uses its own photo.
- The lock, warning, arrows and database icons are the original's own 1.6–1.8 drawings; ours are the nearest Lucide icons (stroke 2).
- The 1px lifts on the detail line and tag row compensate a rendering difference; recheck them if the docs font or card layout changes.
- The glow blobs' drift, morph and breathe keyframes are guesses, and the amber blob strengths were assumed equal to the red ones.
- The info dialogs, tooltips and the original's scrolling/fade mode below 62% zoom were not compared; ours stacks there.
