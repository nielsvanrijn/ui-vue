# Time Picker

This is a comparison with the original. Our version is a port of the MIT clean source.
The demo doesn't animate on its own, so a 15 s screencast has no frames. Instead, a script drives both pages through the same 18 states in dark and in light mode, and screenshots each one. The states are: closed, hover, opening, open, the highlight gliding, arrow keys, picking, opening the second field, typing "5p", Enter, and blur. Diffs are the mean grey difference on a 0–255 scale, over the stage area.

## Comparison report

Time Picker now looks frame-identical to the original. Over the 18 states, the average diff is **0.05** in dark mode (max 0.82) and **0.06** in light mode. Every settled state is at 0.00–0.04. The only higher diff is the frame taken 60 ms into the opening animation, where the two screenshots caught slightly different moments. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Form spacing:** the gap between the two fields was 20px. It is now 18px, so the card is 250px tall, like the original.
- **Hint text:** the original's first hint always says "(Europe/Vienna)", whatever the visitor's time zone, so the demo now uses that fixed text instead of reading the browser's zone.
- **Second field:** in the original, "Don't start after" gets the first field's time as `min`. Its list starts at the chosen run time, so after picking 10:45 AM it shows 10:45, 11:15 and so on. Ours listed every half hour from midnight. The demo now passes `:min="runAt"`.
- **Opening motion (component bug):** when the list opened, our `active` watcher measured the rows while the popover was still hidden. It read offset 0, so the highlight slid in from the top of the list. `follow()` now waits until the rows have a layout, so the highlight appears straight on the chosen time, as in the original.
- **Caret:** after a click on the toggle or the field's padding, our caret sat before the text, because the server-rendered value leaves the selection at 0. It now goes after the text, but only when the field wasn't focused already.
- **Unused `name` props:** I removed them from the demo, because the original renders no hidden inputs there.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- The motion was compared at sampled moments only (opening, highlight glide, settled).
- Not compared (the demo doesn't show them): error, disabled, sm/lg sizes, the list opening upward and touch sizes.
