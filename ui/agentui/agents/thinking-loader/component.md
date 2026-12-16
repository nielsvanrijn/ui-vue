# Thinking Loader

Comparison with the original, an MIT port of its clean style.
Method: a 15 s dark-mode recording of both versions, cropped to the chat column, split into frames at 10 fps and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Thinking Loader now looks frame-identical to the original in dark mode. The final average diff over 150 matched frames is **0.18** (max 0.82). The light-mode static pair scores 0.15, and the only visible difference is where the shine band happens to be. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/thinking-loader/`):

- **Component:** no changes needed. Size, padding, radius, shadow, colours, spinner, font and letter spacing already matched the original's computed styles exactly.
- **Demo:** ours showed three loaders and a Finish/Start again button. The original shows a chat instead, and the demo now matches it:
  - **Layout:** a 420px column with an 18px gap. The user bubble sits on the right: 13px/20px text, 8px × 12px padding, corners 10/10/4/10, with `white/8` and `white/90` in dark and `black/4` and `black/88` in light.
  - **Loader:** one loader in the pill style.
  - **Phases:** Thinking, Searching the web, Reading 12 sources, Comparing pricing, then Writing response, with 2000ms per phase.
  - **Loop:** after 10s it turns done ("Thought for 10s"), holds for 2.6s, and then starts again. It does not remount, so the done label rolls back into "Thinking" as it does on the original.
  - **Height:** vertical padding sets the stage to the original's 330px height.

## Open points

- The worst frames (≤ 0.82) are mid-roll transitions, where the two recordings caught different moments. The sweep and spinner phase also drift a little between the two recordings.
- The demo leaves out the `sm` size, the `plain` variant and the controlled `phase` prop. These are not shown on the original either, so I didn't compare them visually.
- The docs-page background behind the stage differs slightly. That is outside this folder.
