# Prompt History

Comparison with the original, our own build from the live demo only (Pro item).
Method: a 15 s dark-mode recording of both versions, split into frames at 10 fps and matched to the closest frame; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Prompt History now looks frame-identical to the original in dark mode, and the light-mode static pair matches too. Final average diff over 150 matched frames is **0.16** (max 1.29). The few frames above about 0.4 are mid-transition ones (a new row blurring in, the edit box opening), where the two recordings caught different moments. `pnpm typecheck` passes with 0 errors.

**What I aligned with the original** (all in `ui/agentui/agents/prompt-history/`). The work ran over two sessions, so this list describes the result rather than every intermediate fix:

- **Card:** 12px corners, a hairline ring plus a soft shadow instead of a border, `rgb(28 28 31)` in dark and white in light.
- **Colours:** component-scoped variables with light and dark values for text, soft/muted/faint greys, chip and tag fills, branch lines, the active path (`rgb(1 144 254)` dark) and the head dot. They are measured from the live page, not our zinc tokens.
- **Type:** 13px base on a 20px line, prompts at weight 500, meta and cost at 12px on 16px, chips at 11px.
- **Graph:** 30px rows, 14px lanes starting at x 22. Lanes follow parent links only: the first child keeps its parent's lane and an edit gets the leftmost free lane. The first turn of every later version gets a `v2`/`v3` chip. Lines are 1.5px, and off-path rows fade to 50%.
- **Answer marks:** the small pixel marks per answer come from the turn id. The demo ids are chosen so each row gets the same mark and colour as the original.
- **File tags:** 22px tall with 6px corners and stacked file icons (folder, Word, Excel, Figma, PDF, PowerPoint via the installed logo sets). A `+n` counter shows extra files.
- **Motion:**
  - New rows rise 4px while fading in, and tags and chips blur in.
  - Links draw themselves. A branch link takes longer.
  - While an answer is being written, the prompt text runs a 1.6s shimmer and the tag gets a light sweep.
- **Demo sequence:** loops like the original. It opens the edit box on "Make it shorter", clears it and types "Make it more playful", which branches into v2. Then "Keep it under 80 words" is answered, edited into "Add a P.S. about annual plans" (v3), held for about 4.7s, and reset. Clicking or typing stops the loop.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- Mid-transition timing (blur-in, typing cadence) is tuned by eye on 10 fps frames.
- Hover and the failed/stopped chip states are not in the original demo, so their styling is our own.
- Not checked: narrow widths where tags truncate, and more than three lanes.
