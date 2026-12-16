# Taint Flow

This compares our build with the original. We built ours from the public docs and the live demo.

**Method:** I recorded both versions for 15 s in dark mode at the same crop, split the recordings into frames at 10 fps and matched each frame to the closest one in the other recording. I also took one light-mode screenshot of each, with the run finished. Diffs are the mean grey difference on a 0–255 scale.

## Comparison report

In dark mode, Taint Flow now looks frame-identical to the original.

- **Average diff:** 0.21 over 160 matched frames.
- **Worst frame:** 0.83. This is the one frame caught mid fade-out at the end of the loop.
- **Light mode:** the still pair differs by 0.22.
- **Typecheck:** `pnpm typecheck` passes with 0 errors.

At the start the average was 1.82. Most of that came from the demo loop and from a 2px horizontal offset.

**What differed and what I changed** (all in `ui/agentui/agents/taint-flow/`):

- **Column layout:** the left gutter is now 28px instead of 26px. This puts the columns at 94.8px + n × 133.7px, the same as the original. Before, every chip, lifeline, bar, arrow and tag was 1–2px off.
- **First palette colour:** the original draws its blue (`#0060e2`) at 78% alpha in both modes. That affects the pixel mark, the bars, the arrows and the tag fill and text. Palette entry 0 is now `var(--tnf-blue)`, so the colour follows the theme.
- **Neutral alphas:** the alpha values for person ("ink") and tool messages now match the original's computed values, per theme:
  - the arrow line
  - the tag text
  - the tool bar fill and its edge
- **Agent mark:**
  - **While working:** an agent with an open bar during a running flow shows all nine cells. They twinkle between opacity 1 and 0.2 in a diagonal wave: 1.2s ease-in-out, with 120ms more delay per diagonal step.
  - **When idle:** the mark shows its own pattern again.
  - **Pattern:** the seeded pattern now uses the same hash as the other agent components. That hash reproduces the original's Assistant pattern.
  - **Override:** participants accept a `mark` (nine 0/1 values), which the demo uses for the Researcher.
- **Message motion:**
  - **Travelling tip:** it now takes 0.58s, has a 1.5px blur and 2px corners, and fades in and out on the original's curve. On a blocked call it runs all the way to the receiver's lifeline.
  - **Arrival ripple:** it is a 14px circle that scales from 0.4 to 2.6 and fades from 0.7 to 0. It runs for 0.62s with `cubic-bezier(0.2, 0.7, 0.3, 1)`, after a 0.4s delay.
  - **Bar growth:** the receiver's bar starts growing after 0.44s.
  - **Shield:** it pops from scale 0.6 to 1.18 and settles at 1, over 0.52s after a 0.44s delay.
- **Blocked arrow:** the line now ends 24px before the receiver, and the shield sits 15px before it. Before, these were 23px and 14px.
- **Demo sequence:** the pauses between steps now match the original: 600, 800, 800, 900, 900, 1000, 800, 1100, 1400, 800 and 800 ms. The finished run holds for 5.2s and then fades out over 0.4s with `ease`. After that the diagram remounts with a 0.5s fade from a 4px blur. Before, our demo used even 800ms steps, held for 6s and jumped straight back to empty.

## Open points

- **Remaining diff:** the only frames above about 0.3 are mid-transition ones, where the two recordings caught different moments. These include the loop's fade-out, the ripples and the bar growth. Text and hairlines match apart from video-compression noise.
- **Light-mode alphas:** they are copied from the original's computed values, such as 74.7% or 60.5%. The original probably derives them from one formula that I haven't worked out. Custom colours other than blue don't get any theme-specific alpha.
- **Mark patterns:** the original's hash for the Researcher pattern is unknown, so the demo pins it with `mark`. Other ids may get patterns that differ from what the original would draw.
- **"Busy" definition:** a guess, namely an open bar while `running`. It matches the recorded run, but I didn't check edge cases such as two open calls to the same agent, or calls to itself.
- **Not compared:** the message card popover (opened by clicking a row), hover and focus rings, the horizontal-scroll fades at narrow widths, and reduced motion.
- **Docs-page stage:** on the original the stage has a 700px minimum height, and ours grows with the demo. That is outside this folder. For the recordings I injected a matching minimum height.
