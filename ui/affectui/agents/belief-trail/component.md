# Belief Trail

Comparison with the affectUI original (https://www.affectui.com/components/belief-trail), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The dark-mode frames now nearly match the original: average diff is 0.63 (median 0.67, max 0.90), down from 0.85 on our first recording of the new code. The run before my last two fixes is the final one. I couldn't re-record after those fixes or do the light-mode check: the dev server at :3123 went down mid-job and stayed down for over 20 minutes. Nothing is listening on the port and I didn't restart it.

**What differed and what I changed** (`BeliefTrail.vue`, `BeliefTrailMark.vue`, `demo.vue`):
- **Layout:** the header is now 24px tall with 12/16 padding, the body has 12/16 padding, and the No/Yes labels are 11/18. Rows are 36px with a −6px inset. Chips are 22px tall with 5/7 padding and 12.5px text. The shift numbers are right-aligned in a fixed 2.4em column. Badges are 20px tall with 7px padding at 12px/500, in both the header and the "concluded" row.
- **Trail:** the scale now has 9px padding, so prior 50 sits at x=56. The curve shape now matches theirs. Dots are r=3 with a 1.5px ring in the card colour. Line colour is the yes/no colour blended into the card colour, at 62% in dark and 55% in light.
- **Colours:** I changed them to the measured values. Yes/no are #4d8dff/#f45fab in dark and #1f7fe8/#ee3e9e in light; the agent colour is separate in light (#0070d6). Text, chips, axis and rungs are set per mode at the measured opacities. The card is now #1c1c1f, using the colour mix from CLAUDE.md, and the 1px ring is replaced by their shadow.
- **Marks:** 3px squares with a 1.5px gap inside a 16px box, corner radius 0.5px. The colour is the agent colour at 85%. The busy mark no longer fades to 60%.
- **Pending rows:** 7px bars with fixed widths per slot and a sliding shine. The verdict slot's bar stays still.
- **Status icon:** a progress circle that animates over 400ms.
- **Motion:** I matched the timings I measured on the live page.
  - Rows enter with a 4px blur, a fade and a 4px rise over 240ms.
  - The row being read gets a sweeping mask.
  - The dashed lead line is revealed top-down and its dashes move; its head pops in and pulses.
  - When a source is read, the segment draws in 420ms with a 10-step comet running along it, then the dot pops in after 336ms.
  - Rungs grow out from the dot.
  - The verdict line draws in 260ms and the header badge fades in.
  - Removed: our extra glow, the light band, the fade on the shift numbers, and the re-mount when a reading row becomes read (it now changes in place).
- **Demo:** sources start reading at 0.8s + 1.6s × i and finish 0.8s later; the cycle is 14.4s. The tabs are restyled (6%/12% fills, 2px gap) with a 20px gap to the card.
- **After the final recording:** Google Drive and Jira icons now use `i-simple-icons-googledrive` (#1fa463) and `i-simple-icons-jira` (#0052cc). The status in the header sat 1px high and is now centred.

`pnpm typecheck` passes with 0 errors.

The remaining difference in those pairs is mostly the Drive/Jira icons, which are already fixed.

**Still to do once :3123 is back:**
2. Do the light-mode screenshot pair. I measured the light values from the live page and built them in, but haven't checked them visually.

## Follow-up run

belief-trail now matches the original in both themes. I made no further code changes in this run: the Drive/Jira icon and header-status fixes from the earlier run hold up, and the light pair showed nothing new to fix.

**Dark (recording):** average diff 0.59 across 150 of their frames, worst frame 0.85. The previous best was 0.63. My first re-record came out at 1.36, but that was the headless screencast freezing at step 4/6 under high machine load, not the demo. A console and innerText probe showed the demo running through to "Yes · 88%" with no errors, and a second recording was clean. All six rows match: logos, ± deltas, trail curve and dot positions, the "concluded" pill and the header status. The worst frames are the blur fade on the row being read, which is a timing difference only.

**Light (static, concluded state):** the two screenshots look the same in layout, colours, logos, pills and the trail. The full-resolution mean grey diff is 2.31. It comes almost entirely from text edges: our card sits at x=515.59 against their 514, a sub-pixel offset from the docs page layout outside my folder, so the text is anti-aliased slightly differently.

`pnpm typecheck` passes with 0 errors.

## Open points

- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
