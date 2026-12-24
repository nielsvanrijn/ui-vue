# Critical Path

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Critical Path now matches the original frame for frame in dark mode. The average frame diff is **1.28/255** across all 150 frame pairs, and it started at 1.94 after the first rewrite. What's left is font antialiasing and a sub-pixel offset from page centring, both outside the folder. Light mode matches too. `pnpm typecheck` gives 0 errors.
Their preview is static during the 15 s (the grow-in animation finishes before recording starts), so I also compared the state after dragging the end of translate 40 px to the left. That matches as well.

**What differed and what I changed:**
- **Card and header:** the card is now 756 px wide with 14 px corners and their 0.5 px ring shadow. The Reset button sits on the card colour with a ring and is dimmed to 45% until you edit something. Text colours copy their white-on-dark (and black-on-light) transparency levels in both modes.
- **Layout:** the agent column is 168 px plus a 12 px gap, and the timeline has 18 px of right padding. Each row has a top border, and the 0 s gridline is brighter than the others. The end-of-run line has a 5 px dot and runs 4 px above and 6 px below the lanes.
- **Bars:** they now sit on whole pixels with 4 px corners. Bars on the critical path get full tint and a 1 px ring. The others get half tint, a 0.5 px ring and 60% label opacity. Icons are 12 px, and names only show when the bar is wide enough, as on their page.
- **Arrows:** they now use their routing. An arrow leaves a span's end and either drops onto the top of the next span or bends into its start, with 6 px rounded corners. Arrowheads are filled triangles, and arrows off the critical path are dashed. The small rings at span ends with an outgoing arrow are drawn above the bars.
- **Lane marks:** a fixed 3×3 square pattern and colour per agent. I added an optional `pattern` field to `CriticalLane` and `LaneMark` for this.
- **After an edit:** the hint disappears and a green or amber "Run ends … earlier/later" pill appears under the end line. A dashed line marks the old end, and a blue dot marks the changed span. A grip appears on hover. Dragging the end now keeps your grab offset, so the edited result lands on the same pixels as theirs.
- **Demo data:** I read their dependencies off the arrows and their durations off the bar widths. The header now reads "8 spans · 1m 52s of 2m 06s" like theirs. Icons: the release-notes span uses the Notion logo, the Gemini logo is the blue simple-icons one, and the terminal and globe icons were swapped to match.

**Fixed later:** the terminal icon sits on a dark tile, as theirs (a span's optional `logoBg`), and the Planner mark uses their darker blue in light mode.

I changed `CriticalPath.vue`, `critical.ts`, `LaneMark.vue` and `demo.vue`.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

None known.
