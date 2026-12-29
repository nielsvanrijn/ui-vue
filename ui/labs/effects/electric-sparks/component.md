# Electric sparks

An original effect, inspired by the general idea of spark feedback on toggles: electricity around an element's outline, from where it was pressed. Four engines draw it, each in its own style, and every trigger picks one at random (never the same one twice in a row), so repeated feedback keeps looking alive. Everything is drawn on canvas overlays; the wrapped element is untouched.

## Engines

- `arcs`: a burst of sparks that arc and fall, a few arcs that crawl along the outline and a stepped flicker of it.
- `forked`: forked lightning grows from the press, then a return stroke follows the same branches and scatters hot sparks.
- `filaments`: pairs of plasma filaments rise from the rim, twist around one another and snap back into showers of sparks.
- `return-stroke`: real lightning in miniature: a dim leader feels its way and forks, the return stroke flashes white, strikes again and cools into beads while burning sparks fall and split.

Each engine draws on its own canvas, stacked in the same box; an idle canvas is 0×0, so only the engine that fired holds pixels. Bursts that overlap can come from different engines.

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
| `spread` | per engine | Room in px around the element for the canvases; without it each engine gets its own (56, `return-stroke` 64) |
| `target` | first element | Selector inside the slot whose outline (and border radius) carries the effect |
| `engine` | `'random'` | `'random'` picks an engine per trigger; `'arcs'`, `'forked'`, `'filaments'` or `'return-stroke'` pins one |
| `disabled` | `false` | Ignore triggers |

## Events and methods

- `start` / `end`: the burst began / finished drawing.
- `trigger(origin?, burst?)` (exposed): fire a burst. `origin` is `{ x, y }` in client coordinates; without it the burst starts under the last press if there was one in the past 800 ms, otherwise all along the edge. `burst` is `{ preset?, color?, target?, intensity? }`: `preset` is, as `arcs` draws it (the other engines play each one in their own style), `'burst'` (default), `'trace'` (jagged lightning along the whole outline with shards), `'zap'` (one or two short arcs, for idle repeats), `'tick'` (a fan of sparks and a flash from the origin point itself) or `'jolt'` (a shake with an edge flicker, arcs and falling sparks) or `'fizzle'` (a fading outline glow and a few dying sparks); `color` and `intensity` apply to that burst only; `target` draws around another element under the same canvas.

## Lighter version

On a slow device (`ui/device.ts`, or `?speed=low` on the site) every engine draws at a lower canvas density and at most 60 pictures a second, a charge gives off about a third fewer arcs and sparks, and lines have one soft stroke less (`return-stroke` leaves out the widest blur of its bloom instead). The level is read per engine when its canvas opens (`pace.ts`). `SPARKS_SUPPORT` in `support.ts` is for the `meta.ts` of whatever uses the effect.

## Notes

- A canvas is sized to the device pixel ratio only while its engine draws and released afterwards; the animation loop runs only while something is visible and stops on unmount.
- With `prefers-reduced-motion: reduce` there are no sparks, arcs, flicker or shake, just a brief glow of the outline (or of the origin point for a tick); every engine keeps to that.
- The canvases extend `spread` px past the wrapper: an ancestor with `overflow: hidden` will clip them. What it draws fades out just before that edge.
- `useElectric(target, options, { engine?, spread? })` is the composable behind it: it runs all engines on the stacked canvases (render one per name in `SPARKS_ENGINES` with `:ref="canvasRef(name)"` and `:style="room(name)"`) and sends `trigger`, `setCharge` and `setProgress` to the current engine; `next()` picks a new one for the next interaction. Hold button and Confirm phrase use it too, keeping one engine per hold or attempt.
- `useSparks(canvas, target, options)` is the `arcs` engine, for drawing on a canvas of your own; the other engines (`useForkedSparks`, `useFilamentSparks`, `useReturnStrokeSparks`) take the same arguments and return the same functions. Besides `trigger` it returns `setCharge(level, { color?, target? })`: a continuous charge on the outline (0 ends it, 1 is the most intense) whose arcs and sparks get denser, longer and brighter with the level; call it as the level changes. With reduced motion it keeps only the outline glow. `setProgress(level, { color?, target? })` draws a calm progress outline instead: it grows from the top centre down both sides and closes at the bottom at 1, with bright tips that throw the odd tiny spark (none with reduced motion); 0 removes it.
