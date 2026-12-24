# Agent Tree

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Tree now looks frame-identical to the original in dark mode. Final average frame diff is **0.64**, down from 6.29 at the start (max 1.38).Light mode also matches in a static screenshot pair.

**What differed and what I changed**
- **Geometry:** cards are now 216×112 with 10/10/8 padding, 32px indent, 8px column gap, 40px drop and 12px between stacked cards. Every column keeps room for one indent, and the orchestrator sits midway between its outermost children instead of in the centre.
- **Connectors:** a 1.5px line with round caps, `#4fb0fe` in dark and `#83c7fe` in light, with an 8px corner radius. Sub-agent lines start under the avatar's centre (x+21) and come in at y+20 on the child. The joint dots have r=3.25 and are filled with the card colour.
- **Card details:** the avatar tile is 22px with a 13px icon. Tool tiles are 16px with 10px icons and overlap by 4px. Status pills are 18px high, and the running pill uses the original's spinner, turning once every 0.9s. The footer shows "cost · time"; a folded branch shows "+N" with the chevron turned. Costs under half a cent show as "<$0.01".
- **Header:** sizes, 10px gaps, tabular counts and a cost column at least 44px wide. The needs-you and failed buttons no longer push the header to 22px, which had moved the whole tree down 2px.
- **Colours:** text, card, shadow and the four status colours now use the measured values for both light and dark, built on Nuxt UI tokens where they map. The climbing-cost shimmer is now a darker band crossing the text left to right every 1.1s.
- **Demo sequence:** I rebuilt it from the original's visible text as a scripted run at 8× speed that repeats every 18.5s. Agents spawn, finish, ask for approval and fail at the original's times and cost rates. The Researcher branch folds partway through, and a retry Tester ("Fix the coupon test and run all again") appears.
- **Icons:** the Scraper's Gemini mark is now `i-simple-icons-googlegemini` in blue. To allow that, `avatar` also accepts `{ icon, color }`, like `tools` already did.
- **Folding:** collapsed cards now slide down slightly as they fade, and the joint dot fades after them instead of vanishing at once.
- **Demo height:** the demo reserves a 590px minimum height so the page doesn't jump while the tree grows. I removed the old "Opened the log of …" line, which the original doesn't have.

**Remaining differences**
- **Timing:** what's left of the diff is mostly timing. The original's cards glide and fade at a slightly different pace, so frames taken mid-animation don't line up exactly.
- **Loop restart:** when the run starts over, ours cuts straight back to the root card, as the original's text log suggests it does. I couldn't confirm this on video: the original's recording blacked out at that moment.

**Icons (Hugeicons):** the needs-you/failed header chevrons and the fold chevron are `i-hugeicons-arrow-down-01` (they were inline copies), and the done, failed and needs-you status icons are `i-hugeicons-tick-02`, `i-hugeicons-alert-02` and `i-hugeicons-clock-01`, as in the original.

**Icon strokes:** chevrons at 1.8, status icons at 2 (done 2.4), as measured on the original. The original's failed triangle mixes 2, 2.2 and 2.6 inside one glyph; ours uses 2 throughout.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.
