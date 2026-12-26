# Electric sparks · Opus 1: Return stroke

Lightning the way it really happens, in miniature. A dim leader feels its way through the air and forks as it goes. When it lands, the return stroke flashes white through the whole channel and lights up the outline around it. The main channel strikes again once or twice, then cools to a deeper colour and breaks up into beads. Sparks burn off in curved streaks, and some split into a small star at the end.

Channels are made by midpoint displacement and keep their shape between strokes, so they flicker in brightness and do not wobble. A small bloom pass spreads the light and lets it linger.

## Presets

- `burst`: leaps along the outline and trees into the air around the press, with sparks
- `trace`: leaders run round the outline in sections and light up as one loop
- `zap`: one short leap with a few sparks
- `tick`: a few tiny branches and sparks up from the point
- `jolt`: a shake, a stuttering outline and leaps one after the other
- `fizzle`: a stuttering outline, one weak leap and falling sparks

`setCharge` sends out leaps and, from about half way, trees, faster and longer with the level. `setProgress` draws a line whose two tips feel around for the next step.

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
