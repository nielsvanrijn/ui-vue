# Fireworks · Opus 3: Chain reaction

Comets fly out in a ring and split into crosses one after another. Each split snaps a bolt of lightning to its neighbour and sets it off, so the reaction runs around the ring and leaves a lattice of light; the tips end in a scattered crackle. It is the fireworks sibling of Electric sparks.

## Presets

- `rocket`: a rocket with small discharges on its tail opens into one ring, and the chain runs around it
- `pop`: a tiny chain around the control
- `celebrate`: a fan of comets sweeps along the top edge and splits in turn, then a large ring closes it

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
