# Model Pull

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames at 10 fps and matched; light-mode screenshot pairs in the verifying and ready states. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Model Pull now looks frame-identical to the original in dark mode. Final average diff over 150 matched frames is **0.17** (max 0.51). The two frames above 0.25 fall on the switch from Load to Ready, where the recordings caught the pop-in animations at different moments. The light-mode pairs score 0.33 (verifying) and 0.28 (ready). In both, the only differences are where the sweep band and the check pops were when the screenshot was taken. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/data-display/model-pull/`):

- **Card:**
  - It was built on Nuxt UI tokens: 20px padding, a 1px ring and a `bg-default` fill. It now has 16px padding, 14px corners and a 0.5px ring with a soft shadow.
  - The dark card colour is the docs' `#1c1c1f` mix.
  - Text colours come from component-scoped white/black alpha levels: strong, fg, base, muted, dim.
- **Header:** the logo tile is 30px with 8px corners and the same ring as the card. The title and subtitle use a 16px line height. The badge is 24px tall with 7px corners, a 6px gap and a soft fill, and it turns green with a pop when the model is Ready.
- **Rows:**
  - **Grid:** the old layout grouped icon and name and used fixed rem columns. It is now a five-column grid: kind icon, label, bar, size and mark, with 10px gaps and 32px rows.
  - **Icons:** kind icons are 13.5px with a heavier stroke.
  - **"1 of 3" chip:** it has 5px corners.
  - **Bars:** they are 6px tall with 3px corners. Weights bars are `#0190fe` and the other layers' bars are green.
  - **Sweep:** while a layer downloads, a light band sweeps along its bar. The band is faster and brighter while the layer's digest is checked.
- **Sizes:**
  - **Pulling:** the size text reads "1.4 / 1.6 GB" when both numbers share a unit. It switches to whole numbers across units ("976 MB / 1.5 GB"), as the original does.
  - **Done:** finished layers show only the size, in the muted colour.
- **Marks:**
  - **Spinners:** they are drawn as SVG arcs (a faint ring with a blue arc) instead of bordered circles.
  - **Checks:** they are smaller, with a heavier stroke, and pop in.
  - **During verify:** rows that are not yet checked are dimmed and show no check.
- **Footer:**
  - **Panel:** it is a 42px soft panel with 8px corners.
  - **Steps:** they are 12.5px text with a spinner on the current step and green checks on finished ones.
  - **Right side:** it shows speed and time left, then "Checked n of 6…", then "Into memory" with a 72px bar.
  - **Run button:** the old `UButton` is now a plain button, white in dark mode, black in light mode, 30px tall, with a filled play triangle.
- **Demo:** the loop follows the original's pacing:
  - **Pulling:** the three weight parts join at ticks 1, 4 and 8. They share a speed that drifts around 480 MB/s, and the small files finish right away.
  - **Verifying:** the six digests are checked 300 ms apart.
  - **Loading and Ready:** the model loads into memory, then holds on Ready for about 4.3 s before the loop restarts.

## Open points

- The Load→Ready switch and the check pops can land on different frames, because the two pages run on different timing. Each frame on its own matches.
- Download speed has a little random jitter, so the MB numbers in a given frame differ by a few MB from the original.
- The wide container layout (digests shown at ≥600px) and the narrow one (bar on its own line at ≤440px) are guesses from the docs. They were not compared, because the original's demo only shows the 520px width.
- The failed state with Retry was not compared, because the original's demo never shows it.
