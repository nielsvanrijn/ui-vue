# Fireworks · Opus 2: Colour wave

A deep sphere of stars around a smaller one, in two colours that swap places. A wave sweeps through the turning shell: stars dim ahead of it, flare as it passes and carry on in the second colour. A second wave puts them out the same way.

The light reaches its surroundings: drifting smoke is lit by the burst, and the side of the element that faces the shell catches its glow and changes colour with it. With one colour the second is a richer neighbour of it; `celebrate` pairs the palette.

## Presets

- `rocket`: a comet lights the edge it leaves from and opens into one large two-colour shell
- `pop`: a small quick sphere around the control, with the same wave
- `celebrate`: a pair of shells, a large one in the middle, and a second pair

## Props

Same as Fireworks, so the variants can be swapped.

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `'rocket'` | Preset for `triggerOn` and for `trigger()` calls without one |
| `color` | `var(--ui-primary)` | Any CSS colour. Light adds up on dark backgrounds; light ones get the solid colour |
| `palette` | `color`, warning, success, error | Colours for the shells of `celebrate`, used in turn |
| `intensity` | `1` | Number of stars and size of the shells, 0–2 |
| `spread` | `160` | Room in px around the element for the canvas; shells open in the room above it and shrink to fit |
| `target` | first element | Selector inside the slot to launch from |
| `disabled` | `false` | Ignore triggers |

Events `start` and `end`; exposed `trigger(origin?, { preset?, color?, intensity?, target? })`, with `origin` in client coordinates.

## Notes

- With `prefers-reduced-motion: reduce` each shell is one soft glow that swells and fades.
- The canvas is sized while something burns and released afterwards; the loop stops with the last light and on unmount.
- The canvas extends `spread` px past the wrapper, so an ancestor with `overflow: hidden` clips it.
