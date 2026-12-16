# Fallback Chain

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; light-mode screenshot pairs. Diffs are mean grey difference on a 0–255 scale, measured over the component box only (the docs-page background around it differs and is not ours).

## Comparison report

Fallback Chain now looks frame-identical to the original in dark mode. Final average diff over 150 matched frames is **0.28** (max 0.59), down from 1.30 at the start. The only frames above ~0.5 are the moments where a model fails, the answer arrives or the loop restarts, where the two recordings caught transitions at slightly different points. Light-mode pairs (mid-run and answered) match too. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/fallback-chain/`):

- **Dot grid:** the dots sat half a tile off. They are now offset 6px, so they fall on the tile corners like the original's.
- **Progress blocks:** the original has 39 blocks that share the row equally, not 38. That is also why 1.9s of 5s fills 15 blocks there. Blocks in waiting and skipped rows fade to 55%.
- **Waiting and skipped rows:**
  - Waiting rows used to dim the whole row to 50%. Now only the logo and the model name drop to 60%; provider, status, meta and blocks stay at full strength.
  - Skipped rows dim the logo, text, meta and blocks to 50%.
  - These opacities now ease in and out, so the reset no longer jumps.
- **Branches:**
  - The curves now use the original's slightly asymmetric control points.
  - Dashes are set along a path length of 1, so they scale with each curve. Waiting branches are short round dashes, failed ones longer red dashes that fade in, and trying and answered branches draw themselves in.
  - The answer's out-branch starts 300ms later.
  - The trying highlight was a dash running along the path with a glow. It is now a soft blue gradient that sweeps left to right, with no glow.
- **Response node:** while it waits it keeps full opacity, with a slightly darker fill (`#1f1f22` dark, `#f9f9fa` light), a muted title and a raised icon tile. When the answer arrives, the ring, fill and icon turn green after a 500ms delay, once the branch has reached it. The icon is redrawn to the original's speech-bubble shape.
- **Request and clock icons:** circle sizes and the route curve are adjusted to match.
- **Text changes:** model statuses, the response line and the header state now fade in from a 3px blur over 220ms whenever they change.
- **Header:** "Attempt 2 of 4" is spaced as three items 6px apart instead of normal word spaces.
- **Rings:** the trying and answered rings now keep the base hairline and soft shadow under the coloured ring. The ring fades out over 300ms. Light mode uses the original's paler blue ring and halo, and a lighter green for filled blocks. The number badge on waiting logos uses a white hairline in dark.
- **Hover cards:** the logo tile is lighter in dark (`#333338`). The response card says "Pending" and "Waiting for an answer" while it waits, and shows total time, cost and attempts as soon as the run has started.
- **Demo logos:**
  - Gemini was a wordmark that rendered as tiny text. It is now the sparkle with the original's blue-to-violet gradient.
  - Grok was the wrong mark. It is now the Grok logo, black in light mode and white in dark.

## Open points

- The remaining diff comes from transition frames only. The original's text swap, ring fade and response delay are matched by eye from the frames; their exact easing is a guess.
- The original's hover cards were not caught in a headless screenshot. They were compared through computed styles (sizes, colours, badges, rows), not as a picture pair.
- The light-mode check is two static pairs. Screenshots catch running animations in odd states (half-drawn branches) on both sides, so that comparison is rougher than the dark recording.
- Narrow and tree layouts were not compared. The original's demo shows only the wide layout.
- The docs page places the component at a fractional x (~.59px). The recording compensates for it, so it does not affect the numbers above. On the live page it softens the dot grid slightly.
