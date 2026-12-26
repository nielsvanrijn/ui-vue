# Fireworks

An original effect: a rocket that rises from where the element was pressed with a faint trail and bursts above it into a shell of stars, which burn white then take on the colour, droop with gravity, glitter, twinkle out and end in a little crackle. Smaller presets pop right at the control or celebrate with several staggered shells. Everything is drawn on one canvas overlay; the wrapped element is untouched.

```vue
<Fireworks ref="fireworks">
  <UButton label="Publish" @click="fireworks?.trigger()" />
</Fireworks>
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `'rocket'` | Preset for `triggerOn` and for `trigger()` calls without one |
| `color` | `var(--ui-primary)` | Any CSS colour. Dark backgrounds blend additively with a near-white core; light ones draw the colour solid |
| `palette` | `color`, warning, success, error | Colours for the shells of `celebrate`, used in turn |
| `intensity` | `1` | Number of stars and size of the shells, 0–2 |
| `spread` | `120` | Room in px around the element for the canvas; shells burst in the room above it and shrink to fit |
| `target` | first element | Selector inside the slot to launch from |
| `disabled` | `false` | Ignore triggers |

## Events and methods

- `start` / `end`: the fireworks began / finished drawing.
- `trigger(origin?, burst?)` (exposed): fire. `origin` is `{ x, y }` in client coordinates; without it the last press counts if there was one in the past 800 ms. `burst` is `{ preset?, color?, target?, intensity? }`: `preset` is `'rocket'` (one rocket from above the press point, or the top centre, bursting into a peony with glitter and crackle), `'pop'` (a small quick burst right at the origin, or the element's centre, e.g. for a checkbox) or `'celebrate'` (four rockets launched in turn along the top edge, bursting into peonies and tilted rings in the palette's colours); `color` and `intensity` apply to that burst only; `target` launches from another element under the same canvas.

## Notes

- The canvas is sized to the device pixel ratio only while something burns and released afterwards; the animation loop runs only while something is visible and stops on unmount. Particles are capped and compacted in place.
- With `prefers-reduced-motion: reduce` there are no rockets or stars, just a soft glow that fades in and out where each shell would burst (or at the origin for a pop).
- The canvas extends `spread` px past the wrapper: an ancestor with `overflow: hidden` will clip it, so leave room above the element.
- `useFireworks(canvas, target, options)` is the composable behind it, for drawing on a canvas of your own; it returns `trigger`, `stop` and `active`.
