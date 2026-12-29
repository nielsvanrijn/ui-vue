# Merge Queue

Branches that merge into one target one by one: a drawn graph on top, the queue as a list below. A conflict stops the queue and offers a Resolve button (only when `onResolve` is given).

Our own build from the public docs and the rendered page; no source was read. Props, statuses, keyboard and accessibility follow the docs.

**Compared with the original** (Clean preview, dark at 1280, still and while merging; light and 390 looked at as well): card size and place in the stage are the same, and so are the lanes, the order of the drawing and the status texts. The demo has our own branch names and its own timing.

**Checked on its own:** the whole demo loop, 4 and 10 branches, a conflict in a longer queue, 260px wide, right to left, unmounting while a branch is being drawn.

**Differs**

- The graph shows at most four branches at a time and moves along with the queue; the list shows all of them and scrolls after eight.
- A branch draws at most five commits, whatever its number says.

## Open points

- Not compared frame by frame in light mode.
