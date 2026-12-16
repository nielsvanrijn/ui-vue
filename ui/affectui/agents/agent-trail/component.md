# Agent Trail

Comparison with the affectUI original (https://www.affectui.com/components/agent-trail), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Trail now looks frame-identical to the original in dark mode, and the light-mode static pair matches too. The final average diff over the card area is **0.61** (it started at about 1.9).
**What differed, and what I changed**
- **Size and spacing:** our card was 380px wide; it is now 360, with 12px corners and the original's padding. Header is 36px tall and step rows 32px. The markers are 16px and sit in an 18px slot, with a 14px gap to the 20px logo disc and 6px to the title. Sub-steps start at 46px, with 5px dots at 26.5px.
- **Colours:** text uses the original's four opacity levels (0.9 / 0.62 / 0.46 / 0.3 in dark, 0.88 / 0.61 / 0.45 / 0.27 in light). Lines, badge, card and logo shadows, and the orange approval colours now match. The blue is the original's own `#4fb0fe` / `#0190fe`, not our theme's primary blue. Other components already do this, and it can be overridden with `--atr-accent`. The Linear logo is tinted `#5e6ad2` through a new optional `tool.color` prop.
- **Step markers:** a done step is a pale blue disc with a check. A running step has a pale ring with a spinning arc. A pending step is a ring, a step needing approval is a dashed orange ring, and a waiting step is an orange disc with pause bars.
- **Rail and branch:** the rail is drawn in two halves per row, and each half turns blue when the step above it is done. The branch to the sub-steps has the original's 14px bends, and turns blue once its step is done.
- **Motion:** the light running down the branch is now a 28px fading tail on a 2.4s cycle, using the measured offsets and easing. The ring around the running sub-step now matches. "Editing" now has a dark band sweeping across it (1.3s), not a white shine. Expand/collapse takes 0.42s.
- **Smaller fixes:** the "Needs you" pill got its chevron, sized to the exact pixel. A collapsed sub-step list was still taking 4px of height, which pushed later rows down. Done sub-step dots could not fade between colours.
- **Demo sequence:** I rebuilt it from the measured 39.25s cycle:
  - Editing, then Testing with "Running the test suite", then "All tests pass".
  - The patch step finishes at 52s and "Write the release note" starts.
  - "Added a 2.4.1 entry" appears, then "Linked issue #318".
  - The release note finishes at 11s and "Needs you" shows, then the cycle restarts.
  - The approval text now has the original's "Fix crash on empty cart" title.

**Where frames still differ**
- The highest diffs (up to 4.2) are the two collapse moments. Our frames came in at about 8 per second against their 19, so we have no frame at the same point mid-animation. Both sides do animate the collapse.
- Chrome's screen recording froze on affectui.com after about 17 seconds. So both sides were captured as a 40-second loop of screenshots instead, which covers the whole demo cycle.
- One early recording of ours caught a single page reload around 22s. It didn't happen on the re-record.

The waiting pair was made before the last pill tweak; the pill now measures identical to theirs (89.4×20px at the same position).

## Open points

- The collapse moments score highest (up to 4.2) because our capture ran at about 8 fps against their 19; worth re-recording at a higher frame rate.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
