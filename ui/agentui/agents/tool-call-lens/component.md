# Tool Call Lens

Every tool call as a mark by time and duration. Drag a window over the chart and the card tells what happened inside it, next to what is usual outside it.

Our own build from the public docs and the rendered page; no source was read. `lens.ts` holds the percentiles, the ticks and the sentences.

**Compared with the original** (Clean preview, dark at 1280: at rest, during the intro and with the note written; light and 390 looked at as well): card size and place are the same, and so are the axis, the window with its handles, the label and the tags. The calls in the demo are our own.

**Checked on its own:** dragging a window, moving it, dragging by touch, the three periods, filtering on a tag, the keyboard (Enter, arrows, Shift and arrows, Tab, End, Esc), 334px wide, right to left, reduced motion, no calls, unmounting while it draws.

**Differs**

- Without a matching note or an `explain` function the card writes a plain sentence from the numbers.
- Time always runs left to right, also in a right-to-left page.

## Open points

- Touch was tested with simulated touches, not on a phone.
- Uses `RangeSwitch.vue` and `RollingText.vue` from Cache Flow.
