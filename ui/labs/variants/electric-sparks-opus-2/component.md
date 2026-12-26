# Electric sparks · Opus 2: Plasma

The inside of a plasma globe, wrapped around an element. Four silky filaments braid along the outline, each lit in stretches that come and go, and streamers reach out from it and curl. A discharge runs over the outline from the press, flares up a few times and calms down into a thin glowing line. Ions fly off, brake in the air and drift up.

The plasma is one fragment shader over the distance to the outline: the light is added up first and only then turned into colour, so it goes smoothly from violet haze to a white core.

## Presets

- `burst`: a discharge from the press with long streamers, three flares and ions
- `trace`: a front that runs round the whole outline
- `zap`: a short flare on one stretch of the outline
- `tick`: a tiny plasma globe on the point itself
- `jolt`: a shake with four hard flares
- `fizzle`: two weak flares and slow ions

`setCharge` makes the filaments swing wider and the streamers longer. `setProgress` draws two thin braided threads with bright tips.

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
- All instances share one WebGL 2 context, compiled when the page is idle; its result is copied to the canvas of each instance. Without WebGL 2 the outline glows instead, and the ions stay.
