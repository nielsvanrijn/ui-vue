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
| `sound` | `false` | A short synthesised crackle (Web Audio), only after the user has interacted with the page |
| `disabled` | `false` | Ignore triggers |

## Events and methods

- `start` / `end`: the burst began / finished drawing.
- `trigger(origin?)` (exposed): fire a burst. `origin` is `{ x, y }` in client coordinates; without it the burst starts under the last press if there was one in the past 800 ms, otherwise all along the edge.

## Notes

- The canvas is sized to the device pixel ratio only while a burst runs and released afterwards; the animation loop runs only while something is visible and stops on unmount.
- With `prefers-reduced-motion: reduce` there are no sparks, arcs or flicker, just a brief glow of the outline.
- The canvas extends `spread` px past the wrapper: an ancestor with `overflow: hidden` will clip it.
- `useSparks(canvas, target, options)` is the composable behind it, for drawing on a canvas of your own.
