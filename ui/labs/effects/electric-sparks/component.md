# Electric sparks

An original effect, inspired by the general idea of spark feedback on toggles: a short burst of sparks that arc and fall, a few arcs that crawl along the element's outline from where it was pressed, and a stepped flicker of that outline. Everything is drawn on one canvas overlay; the wrapped element is untouched.

```vue
<ElectricSparks :trigger-on="on" target="button">
  <USwitch v-model="on" />
</ElectricSparks>
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires a burst whenever this value changes; pass the value bound to the child's `v-model` |
| `color` | `var(--ui-primary)` | Any CSS colour. Dark backgrounds blend additively with a near-white core; light ones draw the colour solid |
| `intensity` | `1` | Number of sparks and arcs, 0–2 |
| `spread` | `56` | Room in px around the element for the canvas |
| `target` | first element | Selector inside the slot whose outline (and border radius) carries the effect |
| `disabled` | `false` | Ignore triggers |

## Events and methods

- `start` / `end`: the burst began / finished drawing.
- `trigger(origin?, burst?)` (exposed): fire a burst. `origin` is `{ x, y }` in client coordinates; without it the burst starts under the last press if there was one in the past 800 ms, otherwise all along the edge. `burst` is `{ preset?, color?, target?, intensity? }`: `preset` is `'burst'` (default), `'trace'` (jagged lightning along the whole outline with shards), `'zap'` (one or two short arcs, for idle repeats), `'tick'` (a fan of sparks and a flash from the origin point itself) or `'jolt'` (a shake with an edge flicker, arcs and falling sparks) or `'fizzle'` (a fading outline glow and a few dying sparks); `color` and `intensity` apply to that burst only; `target` draws around another element under the same canvas.

## Notes

- The canvas is sized to the device pixel ratio only while a burst runs and released afterwards; the animation loop runs only while something is visible and stops on unmount.
- With `prefers-reduced-motion: reduce` there are no sparks, arcs, flicker or shake, just a brief glow of the outline (or of the origin point for a tick).
- The canvas extends `spread` px past the wrapper: an ancestor with `overflow: hidden` will clip it.
- `useSparks(canvas, target, options)` is the composable behind it, for drawing on a canvas of your own. Besides `trigger` it returns `setCharge(level, { color?, target? })`: a continuous charge on the outline (0 ends it, 1 is the most intense) whose arcs and sparks get denser, longer and brighter with the level; call it as the level changes. With reduced motion it keeps only the outline glow. `setProgress(level, { color?, target? })` draws a calm progress outline instead: it grows from the top centre down both sides and closes at the bottom at 1, with bright tips that throw the odd tiny spark (none with reduced motion); 0 removes it.
