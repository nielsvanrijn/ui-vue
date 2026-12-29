# Fireworks

An original effect: a rocket that rises from where the element was pressed with a faint trail and bursts above it into a shell of stars, which burn white then take on the colour, droop with gravity, glitter, twinkle out and end in a little crackle. Smaller presets pop right at the control or celebrate with several staggered shells. Four engines draw it, each with its own kind of shell, and every trigger picks one at random (never the same one twice in a row). Everything is drawn on canvas overlays; the wrapped element is untouched.

## Engines

- `peony`: a rocket with a faint trail bursts into a shell of stars that burn white, take on the colour, droop, glitter and crackle out.
- `chrysanthemum`: opens in two pulses, long coloured rays around a smaller burst of champagne sparks.
- `willow`: a long-exposure willow: every star draws a thread of light that cools from white to the colour and its deeper neighbour, arches over, hangs and dissolves into glitter.
- `colour-wave`: a deep sphere of stars around a smaller one in two colours; a wave sweeps through the turning shell and recolours it, and the smoke and the side of the element facing the shell catch its light.

Each engine draws on its own canvas, stacked in the same box; an idle canvas is 0×0, so only the engine that fired holds pixels.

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
| `spread` | per engine | Room in px around the element for the canvases; shells burst in the room above it and shrink to fit. Without it each engine gets its own: 120 for `peony` and `chrysanthemum`, 160 for `willow` and `colour-wave` |
| `target` | first element | Selector inside the slot to launch from |
| `outline` | element's box | Selector of an SVG `<path>` inside the slot that is the element's real shape: the light `colour-wave` throws then follows it. `false` keeps the element unlit |
| `engine` | `'random'` | `'random'` picks an engine per trigger; `'peony'`, `'chrysanthemum'`, `'willow'` or `'colour-wave'` pins one |
| `disabled` | `false` | Ignore triggers |

## Events and methods

- `start` / `end`: the fireworks began / finished drawing.
- `trigger(origin?, burst?)` (exposed): fire. `origin` is `{ x, y }` in client coordinates; without it the last press counts if there was one in the past 800 ms. `burst` is `{ preset?, color?, target?, intensity?, outline? }` (`outline` is the path itself, or `false`): `preset` is, as `peony` draws it (the other engines play each one in their own style), `'rocket'` (one rocket from above the press point, or the top centre, bursting into a peony with glitter and crackle), `'pop'` (a small quick burst right at the origin, or the element's centre, e.g. for a checkbox) or `'celebrate'` (four rockets launched in turn along the top edge, bursting into peonies and tilted rings in the palette's colours); `color` and `intensity` apply to that burst only; `target` launches from another element under the same canvas.

## Notes

- A canvas is sized to the device pixel ratio only while its engine draws and released afterwards; the animation loop runs only while something is visible and stops on unmount. Particles are capped and compacted in place.
- With `prefers-reduced-motion: reduce` there are no rockets or stars, just a soft glow that fades in and out where each shell would burst (or at the origin for a pop).
- The canvases extend `spread` px past the wrapper: an ancestor with `overflow: hidden` will clip them, so leave room above the element. Shells stay between its sides and stars fade out just before its edge.
- `useFireworks(canvas, target, options)` is the `peony` engine, for drawing on a canvas of your own; it returns `trigger`, `stop` and `active`. `useChrysanthemumFireworks`, `useWillowFireworks` and `useColourWaveFireworks` take the same arguments and return the same.

## Lighter version

On a slow device (see `ui/device.ts`) every engine draws on a canvas of at most 1.5 px per CSS px, at most 60 times a second, with about three quarters of the stars, each a bit larger, and less glitter. The threads of `willow` have fewer pieces, `colour-wave` has half the smoke, and both spread their light with one soft layer instead of two; `chrysanthemum` leaves out the halo round its larger stars. A show that has begun finishes as it started. It draws in 2D, so it needs no WebGL.
