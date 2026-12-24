# Agent Crew

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Crew now matches the original frame for frame in dark mode, and the light-mode static pair matches too. `pnpm typecheck` passes with 0 errors.
**Final diff:** across a full 27 s demo loop, I matched each of their 425 frames to the closest of our 163. The average difference is 0.16 out of 255 grey levels, and the worst frame is 0.76. Static frames are pixel-identical. The few remaining differences are floor-glow frames where the two captures caught the fade at slightly different moments. Comparing the glow peaks directly, all three entry edges match.

**What differed and what changed** (the previous run made the edits; I re-verified them all against the current code):
- **Demo sequence:** the demo used to start in the middle of the story. It now starts at "Planning the fix" and runs the same 25 s loop as the original: Lead → Researcher → Web search → back up → Coder → Linter / Test runner → Reviewer → Docs writer → "Needs you" → reset. The token figures and the "last handoff" texts match at each step.
- **Colours:** the agent palette now uses the original's semi-transparent colours. The lead's colour follows light/dark mode, and the status badges now use the component's own colours instead of Nuxt UI tokens. Linear uses `i-simple-icons-linear` in its brand colour, through a new optional `color` on tools.
- **Card geometry and type:** fixed row heights, the 13/11/10 px sizes, the badge shape, and how connectors and ports are laid out.
- **Handoff light:** made of eight dashes, brightest in the middle, with matching timing and easing.
- **Floor glow:** the glow on the receiving card now rises from the edge the light came in by (top, left or bottom) with matching blur, colour and fade. An earlier version spread a broad diagonal band over the left-entered cards; that is fixed.
- **Pixel mark:** a working agent now shows all nine squares twinkling, as in the original.

**Recording problem on this machine:** Chrome's screen recording stopped producing new frames about 15 s into each run. It wasn't our component: their site and our Agent Board page froze the same way, and freezing persisted with all our animations and filters switched off. The machine was heavily loaded by other agents' Chrome instances (load average around 9). So the final comparison uses a screenshot loop instead (about 6–15 frames per second), which captured the whole loop for both sides.

**Icons (Hugeicons):** the folder-picker chevron is `i-hugeicons-arrow-down-01`; the done and needs-you status icons are `i-hugeicons-tick-02` and `i-hugeicons-clock-01`, as in the original. The other status and action icons stay Lucide (not seen as Hugeicons on the original).

**Icon strokes:** the folder-picker chevron and the last-message arrow at 1.8, the folder at 1.6, status icons at 2 (done 2.4), as measured on the original.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.
