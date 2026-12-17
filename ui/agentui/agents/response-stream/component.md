# Response Stream

Comparison with the original, our own build from the public docs and live demo.
Method: dark-mode recordings of both versions (15–22 s), split into frames at 10 fps and matched; screenshots of the loop restart; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Response Stream now looks frame-identical to the original in dark mode, and the light-mode pair of the finished answer matches too. Final average diff over 180 matched frames is **0.18** (max 0.57). The only frames above about 0.4 are the first words after the loop restarts, which our recording did not cover; screenshots of that moment show the same states (Thinking, then words blurring in). `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/response-stream/`):

- **Steer divider:** the "Steered · …" row used a `corner-down-right` icon and a faint dotted gradient line. It now uses `i-lucide-forward` and a 1px dashed border at 28% white (28% black in light), at least 24px wide, directly after the 6px gap.
- **Stopped row:** the label went from 12 to 11px, and the rule is now 8% white instead of 10%.
- **Spacing:** the "Stopped" row and the error line sat 10px under the text because the paragraph's sibling margin won. Both now sit 8px under it.
- **Footer:** the gap between buttons went from 8 to 6px, and the meta text sits 6px after the icons.
- **Buttons:** padding is now 0 10px 0 8px, and the Esc hint no longer has its own 2px left margin, so Stop keeps its width.
- **Done actions:** the copy and regenerate icons went from 14 to 16px and use the full text colour, not the muted one. Regenerate now uses `i-lucide-rotate-cw` (one arrow), like the original.

An earlier pass had already matched the layout, type, colours, word blur-in, caret, agent mark, steer and queued chips, and the demo sequence and timing.

## Open points

- The original draws its own icons with a 1.6 stroke; ours are Lucide at 2, so they look slightly heavier. Only Continue is a Hugeicons glyph there, and it now uses `i-hugeicons-play` (1.5, a little thinner). The copy icon is also a different shape: the original uses its own glyph.
- Streaming frames sometimes catch the newest word at a different point of its 180ms blur-in, so the caret can sit one word apart. Both versions start each word fully transparent; only the timing differs.
- The restart frames were checked with screenshots, not in the recording.
- Only the finished state was checked in light mode; the stopped and failed states were checked in dark only.
- The docs page background behind the stage differs slightly (#1d1d1d vs #1f1f21). This is outside the component folder.
