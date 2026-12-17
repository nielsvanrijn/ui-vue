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

## Open points

- **Icons:** the clock and chevron are now `i-hugeicons-clock-01` and `arrow-down-01`. The original's chevron has a heavier stroke (1.8 against 1.5). The option tick stays an inline Tick 02 path, because it draws itself in.
- The motion was compared at sampled moments only: 60 ms into opening, during the highlight glide, and after settling. No continuous frame-by-frame recording was made, because the screencast gives no frames on a static stage.
- Not checked: the error state, the disabled state, the sm and lg sizes, the list opening upwards, and touch (`pointer: coarse`) sizes. They use the source's values, but neither demo shows them.
- What the original's second field does with a value below a new `min` (when "Run at" is moved later than "Don't start after") was not tested. Ours keeps the value.
