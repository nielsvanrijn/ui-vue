# Delegate Board

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched (board area only), plus a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Delegate Board now matches the original frame for frame in dark mode, and the light-mode static pair matches too. The final average diff over 150 matched frames is **1.50** (median 1.41, max 3.2). About 0.45 of that comes from the docs page placing our board at x + .59 px. With the board snapped to the original's sub-pixel position, the average is **1.05**, and most text lines become pixel-identical. The remaining diff is mid-glide frames caught at different moments and the live clock in "Busy until". `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/delegate-board/`):

- **Scale and frame:** the original's preview shows a 720px board zoomed to 105%. Ours was a 756px board at 100%, which gave every size slightly wrong. The demo now zooms a 720px board to 1.05. The card has 10px corners, `#1c1c1f`, a 0.5px white/10% ring and a small drop shadow (not a 14px Nuxt UI ring).
- **Colours:** the original uses white/black at fixed alphas, not zinc tokens. I added component-scoped light and dark variables for:
  - text: titles 0.9, body 0.62, muted 0.45, faint 0.28
  - lines, the pile wash and the badge fill
  - the switch track and the accent `#4fb0fe`
  - the blue preview text and the running-chip fill
  - the highlight wash and ring, and the green Free badge
- **Header:** padding is 12/12/12/16 with a 1px line. The Auto label is 12px weight 500 at 45% opacity, going to 100% when on, and it sits inside the switch button with an 8px gap. The header icon is our own filled four-point star with a small dimmed dot (the original's glyph is not a Lucide icon).
- **Layout:** the body is now a 236px pile column plus the agents column, with no grid gap.
  - **Pile:** 12px inset, 10/6/6 padding, 10px corners.
  - **Cards:** 212×54, padding 8/10/8/6, gap 8, 8px corners. Tool icons are 12px, not 14px.
  - **Agents:** padding 14/12/12. Each row is a 28px / 1fr / auto grid with 6px × 10px gaps and 8px padding.
  - **Avatars and chips:** avatars are 28px with 7px corners and 15px icons. Chips are 24px tall with a 5px gap and 6px corners. Badges are 20px tall with 5px corners and 7px padding.
  - **Empty queue rows:** an empty queue still takes its grid row, so a free agent's row is 58px like the original.
- **Icons:** single-colour brand marks (Notion, GitHub, OpenAI) are drawn in full white/black. Ops uses the Simple Icons Gemini star in `#1c6eff` instead of the multi-colour logo. To support that, avatars now accept `{ icon, color }` like tools.
- **Spinner:** a 10px ring with a ~100° arc and a faint track, turning in 900ms. It used to be an 11px bordered circle turning in 1.1s.
- **Motion:**
  - The FLIP glide is translate-only, over 480ms with `cubic-bezier(0.32, 0.72, 0.24, 1)`. Ours also scaled. A task that changes container starts at 40% opacity. The glide divides out CSS zoom.
  - Changed values ("in queues", Busy until, Free, the preview cost and badge) fade up 2px over 260ms.
  - The agent highlight transitions over 180ms, and the marked card's background now changes instantly, like the original.
  - The switch track transitions over 220ms and the knob over 240ms.
  - Auto hands out a task every 900ms (was 1000ms).
- **Demo:**
  - **Sequence:** it follows the original's timeline: suggestion at 0.8s, then hand-off 1.1s later, three times (release notes → Writer, flaky test → Coder, Stripe → Ops). Auto turns on 0.9s later and hands out the rest. The board resets 6.3s after Auto turned on, and the next suggestion follows 1.2s later.
  - **Takeover:** ours used one fixed 1.5s step for the whole sequence. A click or key press still stops the loop.

## Open points

- **Sub-pixel position:** the docs page places the board at a fractional x (about .59 px), so text and 0.5px rings render soft. That accounts for about a third of the remaining diff. Fixing the centring in `app/pages/[collection]/[slug].vue` would bring the average to about 1.05.
- **Header icon:** our own drawing, a close match to the original's star and dot, not its exact path.
- **Spinner arc:** drawn with a conic gradient, so its ends are square; the original's arc has round caps.
- **Not compared frame by frame:** the drag ghost (lift, tilt, shadow), the keyboard number hints and the +N chip with its tooltip do not appear in the demo loop.
- **Light mode:** checked only as a still. The switch's on colour in light mode is the light accent, read from the live page.
- **Unused file:** `AgentMark.vue` in this folder is not used by the board; it could be removed.
