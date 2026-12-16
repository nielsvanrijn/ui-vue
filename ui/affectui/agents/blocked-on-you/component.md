# Blocked on You

Comparison with the affectUI original (https://www.affectui.com/components/blocked-on-you), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Blocked on You now looks frame-identical to the affectUI original in dark mode. The final average frame difference is **0.63** (mean absolute grayscale difference, 0–255) over 150 matched frames, max 0.77. It started at 1.20. What's left is the Now pill landing a few pixels apart in some frames (the two recordings sample the slide at different moments) and the page background outside the card, which the brief said to ignore. The light-mode screenshot pair also matches.
**What differed and what I changed:**
- **Layout:** the old version had a 30 px axis with a bottom border, 10 px column gaps and different padding. It now uses their exact grid: name / timeline / waited columns of 150, 520 and 58 px with no gaps, a 24 px axis, and the same header and spacing. Each lane has a top border, the last one also a bottom border.
- **Agent marks:** they now sit in a 16 px box with an 8 px gap to the name, and the squares have smaller rounded corners.
- **Colours:** I switched to affectUI's values in both modes:
  - Pink for waits: #f472b6 / #f9a8d4 in dark, #dd0674 / #b8055f in light.
  - Agent colours: blue at 78 % opacity, #8b5cf6, #14a39a and #f08c2e.
  - Work bars: 9 % fill with a 0.5 px outline at 32 %.
  - Wait bars: their exact stripe pattern and outline.
  - Text opacities: 45 / 28 / 88 / 90 %.
  - Now line and pill: #c4c1f0 in dark, #2b2552 in light.
  - Card: #1c1c1f in dark, with their shadows.
- **Bars:** they now have 1 px gaps and a 3 px minimum width. A bar too narrow for text drops its padding, which fixed new bars that stuck at 16 px wide. A wait bar shows only its duration (left-aligned in the padding) until both title and duration fit; a work bar shows its title from 30 px wide. The badge and waited numbers use tabular figures, and names and waited values have a 20 px line height.
- **Running bars:**
  - A running work bar has a 60 px shine sweeping across it every 1.5 s and a 28 px coloured glow at its right end that slowly pulses.
  - A wait still running has stripes that move every 0.9 s and a glowing 2 px pink edge at its end.
  - The Now line and the bars slide into place over 0.4 s.
- **Demo sequence:** the clock now moves one minute every 400 ms, from 11:04 to 11:54, then restarts straight away; the timeline ends at 12:00. I corrected several start and end times to match theirs, renamed two bars to "Deploy v2.4" and "Watch error rate", and matched the step where 11:00 or 11:30 hides when the Now pill reaches it.

I didn't check the pop-up card that opens when you click a wait, because it doesn't appear in the recording. The recording of ours is 17 s instead of 15 s, because our page starts a little earlier in the cycle.

- BlockedOnYou.vue
- BlockedOnYouMark.vue
- demo.vue

## Open points

- The pop-up card that opens when you click a wait was not compared (it doesn't appear in the recording).
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
