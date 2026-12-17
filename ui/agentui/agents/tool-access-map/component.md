# Tool Access Map

I compared this component with the original, which we rebuilt ourselves from its public docs and live demo.
Method: I recorded both versions in dark mode, split the recordings into frames and matched each original frame to the closest of ours. I also compared static screenshots in dark and light mode, including the "Done" end state. Diffs are the mean grey difference on a 0–255 scale, measured over the component box.

## Comparison report

In dark mode the frames now look the same as the original's. The average diff over 150 matched frames is **0.14** (max 0.17), down from 0.43 after the first pass. Most of what is left is video-compression noise and the phase of the spinners and the glint. The light-mode static pair matches too, and `pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Demo sequence:** ours ran three one-off timers. The demo now loops the original's 23.9 s Coder run:
  - Terminal is rerun: it starts at 1.4 s and finishes at 5.0 s.
  - GitHub runs from 6.8 to 8.6 s.
  - Stripe runs from 12.2 to 14.0 s.
  - GitHub runs again from 17.6 to 20.3 s, and then the agent turns "Done".
  - Everything resets at 23.9 s.

  The loop stops for good as soon as someone clicks or types in the demo, so replay keeps working.
- **"N running" badge:** it now always stays in the header. At zero it fades to opacity 0 and scale 0.96 over 200 ms and keeps showing its last number. Before, it was removed, which moved the counts sideways. The number and the word are separate items with a 4px gap, and the badge padding is 0 6 0 4. The tools and calls counts now sit together with no gap between them.
- **Spinner:** the CSS border ring is now a 10px SVG with a quarter arc. It has a 3/24 stroke on a 25% track and turns every 0.9 s, the same in the header badge, the agent badge and the calls list.
- **Lines:**
  - **No-access lines:** dashes are now proportional to the path length (`0.012 0.024` on `pathLength=1`) with butt caps, and the lines fade in.
  - **Used lines:** they have round caps and grow with the original's easing, staggered 45 ms per card down each side.
  - **Failed tools:** their line stays blue; ours was mixed with red.
  - **Glint:** it now starts after the line has grown (460 ms delay).
  - **Ports:** they fade in.
- **Tool cards:**
  - Padding is now 0 10 0 8 with the content centred vertically.
  - The status line uses tabular numbers, so "520ms" now has the original's width.
  - The small badges have 5px side padding.
  - No-access tiles are greyscaled. This is why Slack and HubSpot show grey while keeping their brand icons.
  - Transitions now last 320 ms.
- **Agent card:** it is now placed at the vertical middle with `translateY(-50%)`, like the original. That puts it on the same half-pixel and gives the same soft edges, and it animates in.
- **Header glyph:** a short vertical stroke with round caps has been added behind the centre square.
- **Colours:**
  - Failed badge: dark `#ff8a7a` on `rgba(255,53,35,.17)`, light `rgba(215,36,0,.855)` on `rgba(245,43,0,.094)`.
  - Done badge: dark `#5fc88a` on `rgba(0,240,74,.12)`, light `rgba(0,125,46,.88)` on `rgba(0,164,51,.098)`.
  - Web-search tint: `#4fb0fe`.
- **Icons:**
  - Gemini is now `i-simple-icons-googlegemini` with the original's blue-to-violet gradient running from bottom-left to top-right. The `avatar` slot now also gets a `size` prop so the demo can set the icon's size.
  - The terminal icon is stretched to 10.5×9.5 to get closer to the original's wide box.

## Open points

- Database, Search, the back chevron and the done tick are now the original's Hugeicons, but the original draws them at a 2–2.4 stroke, so ours are thinner. The terminal (the original's own wider box) and Stripe still differ by about a pixel. The failed and replay icons in the calls list were not seen on the original and stay Lucide.
- The OpenAI and Claude marks differ by a few anti-aliased pixels.
- The spinner and glint phases differ between the two recordings, because timing isn't synced.
- In the original, I didn't check the entry animation when switching agents (`scale(0.97)` + fade is a guess) or the calls view. Neither shows in the demo.
- Light-mode off-lines show faint diffs along the dotted segments. These look like anti-aliasing, not colour (the stroke is `#d9d9dc` in both).
