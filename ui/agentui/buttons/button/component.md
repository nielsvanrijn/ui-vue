# Button

Comparison with the original, an MIT port of its clean style.
Method: the original's demo is static, so instead of a 15 s recording both versions were captured as same-size dark-mode screenshots at rest, on hover and at fixed moments after clicking Copy link, the icon copy button and Upload file. Plus a light-mode pair. Diffs are mean RGB difference on a 0–255 scale.

## Comparison report

In dark mode, Button now matches the original in every state that was checked, and in light mode too. Layout matches to 0.05 px: every button, icon and label box was measured against the original.

The raw average diff at rest is **2.35** in dark mode and **2.74** in light mode. All of that comes from a 0.45 px vertical sub-pixel offset: the original centres its demo at a fractional y, while our docs stage snaps it to a whole pixel. With that offset compensated, the diff is **0.20** at rest, 0.17 for Copied, 0.16 for the icon copy, 0.20–0.39 for the hover states, and 0.20 in light mode. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Scale:** the original demo shows its buttons at `zoom: 1.15`. That gives heights of 32.2, 27.6 and 36.8 px, and 16 px icons render at 18.4 px. The demo now does the same.
  - This also reproduces the original's width morph under zoom: Copy link first jumps to about 129 px before gliding to 97 px.
- **Row slots:** in the original, each button sits in a flex slot that keeps the widest width its button has reached. When Copy link turns into Copied, the row keeps its layout and the button shrinks in place. The demo now does this with a ResizeObserver.
- **Headings:**
  - They are now `h4` elements at 13px / 1.4286, colour `#8f8f8f` in dark mode and `#737373` in light mode. Before, they were zinc `text-muted`.
  - The gap between sections went from 20 to 22 px.
- **Status line:** the original has an `aria-live` line under the last row. It is 18.2 px high with a 4 px top margin, and reads "Uploading…" and then "Upload complete". I added it.
- **Upload:** the label now stays "Upload file". Before, it switched to "Uploading…".
  - The button loads for 1.8 s. Then the icon becomes a check, which stays, like the original.
- **Ellipsis button:**
  - It is now md size (28 px). Before, it was sm.
  - Its aria-label is now "More options".
  - Its dots are smaller and closer together, as in the original. The demo's CSS adjusts the radius and position of the Lucide circles.
- **Icon copy button:** its aria-label now switches between "Copy" and "Copied".
- **Icons:**
  - `Button.vue` now renders the Iconify icon as inline SVG (`mode="svg"`), so CSS can set its stroke width.
  - The demo sets the stroke to 1.6, like the original's icons. Lucide's default is 2.

## Open points

- **Sub-pixel offset:** the 0.45 px vertical offset comes from where the docs page places the demo, outside this folder. It accounts for nearly all of the remaining diff. The original also shifts by a fraction of a pixel when the status text appears.
- **Icons:**
  - The original uses its own icons for copy, check, upload, trash, plus and arrow. Ours are the closest Lucide icons (`copy`, `check`, `upload`, `trash-2`, `plus`, `arrow-right`).
  - Copy has slightly squarer corners. Check and trash differ slightly in shape.
- **Not checked pixel by pixel:**
  - The shimmer and spinner phase while loading. Their timing differs between captures, but their look matches.
  - The press scale and the focus ring.
  - Touch (coarse pointer) sizes.
