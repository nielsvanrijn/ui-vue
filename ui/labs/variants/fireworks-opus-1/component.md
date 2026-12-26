# Fireworks · Opus 1: Willow

A willow shell photographed with a long exposure. Every star leaves a thread of light that starts white-hot, cools to the colour and then to its deeper neighbour (blue to violet, green to gold), arches over, hangs and dissolves into glints that fall out of it.

The threads are drawn from a closed-form path, so they are smooth curves at any frame rate, and the light left behind keeps sinking after its star has burnt out. A small bloom pass spreads the light softly.

## Presets

- `rocket`: a comet climbs, goes dark for a beat and opens into one large willow
- `pop`: a spray of long and short threads around the control
- `celebrate`: smaller willows in turn on both sides, then a tall one in the middle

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
