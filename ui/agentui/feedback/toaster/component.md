# Toaster

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode screenshot loop (10 fps) of both versions, each started on a fresh load so the demo sequence is caught from the start, split into frames and matched; per-frame logs of computed transforms, opacities and stroke values to compare motion curves; a light-mode screenshot pair (hovered, expanded stack). Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The Toaster demo now looks frame-identical to the original in dark mode, and the light-mode pair matches too. Final average diff over 147 matched frames is **0.10**. The 3 page-load frames are left out because the original page shifts while loading. Steady frames come out at 0.06 to 0.17. The only frames above about 0.5 are mid-transition ones (a toast sliding in, the success morph), where the 10 fps recordings caught different moments. The logged curves match there to within one animation frame. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Scale:** the original lays its demo out at 1× and shows it with `zoom: 1.1`. Ours had hand-enlarged sizes but 13px text, so all text was about 10% too small.
  - The demo is now built at the original's native sizes: a 324px column, a 32px file tile, 28px buttons, 13/20 and 12/16 text, a 16px kbd and a 232px toaster area.
  - That column is wrapped in `zoom: 1.1`.
- **Demo colours:** icons are now white at 46% alpha, secondary text 45% and the key label 90%, instead of zinc `text-muted`. Light-mode values are black at the same alphas.
- **Demo icons:** 14px Lucide glyphs in 16px slots, to match the size and stroke weight of the original's own icons.
- **Demo spacing:** the header gap is 10px with 12px below it. The buttons have 6/10px padding and a 6px icon gap. The hint is centred with 10px above it, and there is 12px before the toasts.
- **Demo timing:** the toasts now fire 800ms apart (800, 1600 and 2400ms), as in the original.
- **Stack:**
  - A back toast now moves 10px per step instead of 14.5px, and shrinks 0.05 per step instead of 0.048.
  - Toasts at the top scale from their bottom edge, so each back card peeks 10px below the one in front. Bottom positions mirror this.
  - The toaster in the demo is 324px wide, set through `--tst-w`.
- **Toast:**
  - Padding is now 12/14/12/12px, with a 16×20px icon slot and a 20px line height.
  - The Undo button is 28px tall with 10px side padding and a −2px end margin.
  - The hairline insets are 12px.
  - The close button is 20px at −7/−7px and scales up from 0.8 when it appears.
  - The success green is `rgb(95 200 138)` and the dim grey is 46% white.
- **Status icon:**
  - Now drawn in a 24 viewBox with a 1.6 stroke and an r = 9.25 ring that uses `pathLength="1"`.
  - Loading is a 28% arc spinning at 760ms per turn. Ours was 800ms.
  - A settled ring has stroke opacity 0.24. Ours was 0.35, and its strokes were thicker.
- **Motion:** all curves were measured from the original and encoded as CSS `linear()` easings.
  - Stack moves and height changes use a soft 430ms curve.
  - A new toast enters from −100% of its height, not −90%. Its opacity follows the square of the same curve.
  - A toast's content fades out over 240ms when it moves back.
  - A new toast no longer grows in from height 0. It keeps its content height until it has been measured, because the height transition was eating the enter offset.
- **Promise morph:**
  - The arc now grows into the full ring over 540ms from wherever the spinner stopped. The spin pauses instead of resetting.
  - The colour fades to green over 300ms while the ring dims to 0.24.
  - The icon pops (0.8 → 1.105 → 0.993 → 1 over 500ms), and the check draws in 350ms after a 150ms delay.
  - The text crossfades: the new text arrives from +4px with a 3px blur, and the old text leaves to −4px with a 3px blur, both over 250ms. Before, there was only an opacity fade-in.

## Open points

- The original draws its file, save, trash, upload and refresh icons itself. Ours are Lucide at 14px, which is very close in size but not in shape: the small glyph diffs that remain in every frame come from these.
- The original holds a new toast at its start position for about one frame before it moves. Ours starts moving on the next frame. Not visible at normal speed.
- When an older toast drops out of the visible three, the exit timing and the swipe and Escape dismiss animations were not compared. The 15 s demo never removes a toast.
- The error and info icons, and the hover and pressed states of the action buttons, were not compared. The error and info marks are scaled from our earlier paths.
- The default toaster width (356px) and the default offset outside the demo were not measured. The original's demo uses 324px and 0.
- Light mode was checked only with a static hovered screenshot, not with a recording.
