# Agent Lanes

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Lanes now matches the original frame for frame in dark mode. Over the 15s recording the average grey diff is **1.81/255** (worst frame 2.93). `pnpm typecheck` passes with 0 errors.
**What differed and what I changed**
- **Scale and size:** the original preview shows the card zoomed to 1.05 at 724px wide. I set the same zoom in our demo. I also rebuilt the sizes to the measured values: 48px lanes, 28px blocks, 24px avatars, 12px tool icons and 14px avatar icons. Other measured values: a 168px name column, body padding 26/16/12, header padding 14/16 and a 10px card radius. Card height is now 292.86 against their 292.9, and the text positions match within 0.3px.
- **Colours:** the original uses its own neutrals and blue, orange and red accents, which differ from our info, warning and error tokens (our warning is yellow, theirs is orange). Neutrals now derive from `--ui-text-highlighted`. The accent colours are component variables, with separate light and dark values.
- **Card and lines:** the card has a 0.5px ring plus a soft shadow. Lane separators run under every lane, including the last one. The tick lines are dashed. Tick labels now read `−25m` with no space, and I tuned the `now` pill's padding.
- **Blocks:**
  - Positions are now in pixels, with a 16px minimum width. Blocks past "now" are clipped, and blocks fade in over the first 40px of the track.
  - Running blocks get a 2px right edge and a white light sweep every 2.2s.
  - The "Needs you" flag sits on the block and pulses.
  - Monochrome tool icons now use the text colour instead of the status colour.
  - Long titles are clipped instead of ending in "…", as in the original.
- **Hand-off curves:** they run exactly from the end of one block to the start of the next, with a 1px dashed line moving at 0.9s. They now sit below the blocks instead of above them.
- **Header:** the original's blue sparkle icon is redrawn from scratch, and the counts use dots, with the "needs you" dot pulsing.
- **Name tags:** "Idle" and "Needs you" fold open and shut instead of appearing at once.
- **Icons:** the Ops avatar was showing the Gemini wordmark; it is now the blue Gemini star. I added the Linear icon to the PR block and coloured the Linear and HubSpot icons.
- **Demo sequence:** the clock runs 30× faster and the loop restarts every 17 demo minutes (about 34s), like the original:
  - At minute 4 the draft finishes, "Review pricing copy" starts with a hand-off curve, and Writer shows Idle.
  - At minute 9 the API keys task is approved and the header shows 3 running.
  - At minute 13 the customer interviews finish.

Light mode matches in the static screenshot pair.

**Remaining differences**
- The shimmer and pulse animations are at a different point in their cycle in each recording.
- Some edges are anti-aliased slightly differently.
- Our dark card background is `#1b1b1b` against their `#1c1c1f`, because I built it from our theme tokens, the same way Agent Board does. Hard-coding `#1c1c1f` would remove that last bit, but the card would no longer follow the theme.

To compare cleanly I had to align the original's card to whole pixels in my recording script. This only affects the recording, not the component.

**Files**
- AgentLanes.vue
- demo.vue

## Server render

Blocks sit at percentages of the track, so they render on the server and are there on the first frame. The track is a size container: the left-edge fade uses `cqw` and the hand-off curves are drawn in a 0–100 viewBox with non-scaling strokes, so neither needs measuring. Without a `now` prop the clock is real time and differs between server and client; the blocks then still wait for mount.

## Options

- `highlight`: an agent's id. Its name and lane stay and the other lanes fade to 30%. Mission Timeline uses it while a curve dot is pointed at.
- `showZeroRunning`: keeps "0 running" in the header instead of hiding it.
- The header now reads "1 needs you" and "2 need you".

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

The names column is 48px under a 520px card, as on the original; `nameWidth` sets the wide one (168px by default).

## Narrow tracks

Deviates from the original on phones and tablets. Below a 500px track (the 1440 previews stay above it and are unchanged):
- Titles that don't fit end in "…", and the block gets the full title as a native tooltip.
- A title that doesn't fit its block moves next to it, in the dim text colour, when the gap before the next block (or the track end) fits the whole title. Waiting blocks keep theirs inside.
- The "Needs you" flag on a waiting block shrinks to its warning icon, and the label stays for screen readers. The block reserves room for the icon, so the title no longer runs under it.
- Under a 360px card the "Last 30m" pill hides, so the header counts don't get clipped.

## Open points

None known.
