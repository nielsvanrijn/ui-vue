# Dropzone

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Dropzone now looks frame-identical to the original in dark mode, and the light-mode pair matches too.

- **Dark mode:** the final average diff over 150 matched frames is **0.14** (max 1.48).
- **Still frames:** the drag state and the end state score 0.02–0.07.
- **Upload frames:** they score about 0.2, because progress values are random and sit a tenth of a MB apart.
- **Light mode:** the static pair scores 0.05 on the card.
- **Outliers:** the only frames above about 0.7 are mid-transition ones: rows growing in, and a finished row's bar collapsing. The two recordings caught these at different moments.

`pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/inputs/dropzone/`):

- **Card:** ours used a ring, `rounded-xl` and Nuxt UI greys. It now has 10px corners and a 0.5px hairline plus a soft drop shadow. The background is the dark card colour in dark mode and white in light mode. The footer and row dividers are 1px at 8% (dark) or 6% (light).
- **Colours:** the original uses translucent whites and blacks, not our zinc tokens. I added component-scoped variables with light and dark values for:
  - text (90% / 88%), the footer summary (62% / 61%), muted text (46% / 45%), icons (50% / 45%) and the "·" separators (30% / 27%)
  - the blue (`#4fb0fe` in dark)
  - red, green and amber
  - the file-type colours (PDF `#f04438`, images `#a651f0`, sheets `#1e8a4f`, video `#e8b000`)
- **Drop area:**
  - **Box:** padding is 24/16/20px with a 4px gap below it. The dashed border is 16% white (26% on hover). The background tints slightly on hover.
  - **While dragging:** the border turns blue, the background gets a 7% blue tint, and the title fades in from 3px below.
  - **Fan illustration:** it was redrawn from measurements:
    - The cards are 30×36 with a folded corner and a tinted PDF/PNG tag, at ±12px and ±10°. While dragging they spread to ±28px and ±16°, over 420ms.
    - The centre tile is 30×36 with 6px corners and the same hairline shadow. It lifts 2px when idle, 4px on hover, and 8px with a 1.05 scale while dragging.
    - While dragging, the upload arrow turns blue and bobs.
- **Rows:**
  - **Layout:** padding is 8px 0 8px 8px with a 10px gap, and 28px icon buttons with 6px corners. Separators sit between rows only.
  - **File icon:** a new 16px glyph: an outlined page with a coloured type stripe.
  - **Done badge:** a solid green circle with a cut-out tick that pops in.
  - **Meta line:** "x of y MB · Ns left", with "starting" for the first quarter second and "almost done" at one second or less. For simulated uploads the time left now uses the known rate, so it reads like the original ("4s left" early on).
  - **Progress bar:** 2px tall with 6px above and 2px below. When a file finishes, the bar collapses after 250ms.
  - **Errors:** the bar turns red and stays at the point where the upload failed. Errors and rejected files shake once.
  - **Icons:** `rotate-cw` and `x` are scaled so their strokes match.
- **Row entry:** rows now grow in one after another, 125ms apart, with the content centred while the row opens, like the original. Ours used to add all four at once, with the content pinned to the top.
- **Footer:**
  - **Uploading:** "Uploading n of m · x of y MB" with a light sweep across the first part.
  - **Finished:** a solid amber "!" circle (or a green tick when every file succeeded) and "n of m uploaded".
  - **Clear button:** now a raised button 28px tall. Ours was an outline `UButton`.
- **Demo:** the "Play again" button is gone, because the original has none. The timeline is now about 0.3s idle, then about 1.15s of dragging, then the sequential drop. The sample rates are set so Hero-Shot finishes first, Budget fails at 62%, and the report finishes last, like the original.

## Open points

- **Mid-transition frames:** these are the only ones that score high (row growth, bar collapse, the footer switching to "2 of 4 uploaded"). That is timing, not appearance.
- **Animation guesses:** the bob height of the upload arrow (3px) and the curve of the tick pop are estimates from a few samples.
- **Not built:** the original has a hidden mobile label ("Tap to choose files"), which ours doesn't have.
- **Fan icon:** the arrow is `i-lucide-upload` at 14px. Its tray is a little wider than the original's glyph, which shows only at 8× zoom.
- **Not checked:** hover, focus-visible and keyboard states were checked only by computed style, not in recordings.
