# Electric sparks · Opus 3: Lichtenberg

The branching figures that high voltage leaves in glass or wood. Fern-like branches grow out of the outline with white-hot tips, keep out of each other's way and flash when they are complete. Currents then race through them from root to tip, until the twigs go out from the tips down and let go of a few falling glints.

Every figure is grown once, when it fires, and the thickness and heat of each piece follow the number of tips behind it. A small bloom pass spreads the light and lets it linger.

## Presets

- `burst`: a figure that is tallest under the press, with two currents
- `trace`: a figure round the whole outline
- `zap`: one small fern
- `tick`: a tiny fern up from the point
- `jolt`: a shake with three short figures one after the other
- `fizzle`: a stuttering outline and sparse twigs that crumble

`setCharge` pushes one figure further out with the level and sends currents through it, faster and faster; it shrinks back when the level drops. `setProgress` draws a line with a fringe of frost behind its tips.

## Props

Same as Electric sparks, so the variants can be swapped.

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires a burst whenever this value changes; pass the value bound to the child's `v-model` |
| `color` | `var(--ui-primary)` | Any CSS colour. It is spread over a few temperatures, from the core to the afterglow. Light adds up on dark backgrounds; light ones get solid, darker lines |
| `intensity` | `1` | Amount of light, 0–2 |
| `spread` | `64` | Room in px around the element for the canvas |
| `target` | first element | Selector inside the slot whose outline (and border radius) carries the effect |
| `disabled` | `false` | Ignore triggers |

Events `start` and `end`. Exposed: `trigger(origin?, { preset?, color?, intensity?, target? })`, with `origin` in client coordinates, and `setCharge(level, { color?, target? })` and `setProgress(level, { color?, target? })` with a level of 0–1, where 0 ends it. The composable returns the same three for a canvas of your own.

## Notes

- With `prefers-reduced-motion: reduce` there is only a soft glow of the outline (or of the point, for `tick`); `zap` does nothing.
- The canvas is sized while something is alive and released afterwards; the loop stops with the last light and on unmount.
- The canvas extends `spread` px past the wrapper, so an ancestor with `overflow: hidden` clips it.
