# Starlight

An original effect: starlight as gold dust with weight. It falls like sifted powder, piles up on the top edge of the element, slumps where the pile gets too steep and slides off the corners. After a moment of glittering a breath of wind takes it.

```vue
<Starlight :trigger-on="favourite" preset="twinkle">
  <UButton label="Favourite" @click="favourite = !favourite" />
</Starlight>
```

## Presets

- `wish`: a star is lobbed from the press, lands on the top edge and skips along it, throwing up dust, while its trail comes down as a curtain.
- `twinkle`: a pinch of dust thrown up from the press; some of it settles on the edge.
- `constellation`: a sparkler draws the figure in dust, star by star. Then it crumbles and what falls on the element stays there for a while.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `wish` | Preset for `triggerOn` and for `trigger()` without one |
| `color` | gold | Any CSS colour. Without it: starlight gold `#fcd34d` with pale blue and lilac; with it the accents are its paler neighbours. Colours are deepened on light backgrounds |
| `intensity` | `1` | Amount and brightness of the dust, 0–2 |
| `spread` | `96` | Room in px around the element for the canvas |
| `target` | first element | Selector inside the slot whose outline (and border radius) carries the effect |
| `disabled` | `false` | Ignore triggers |

## Events and methods

- `start` / `end`: the effect began / finished drawing.
- `land(target)`: the star of a `wish` came down on `target`, the element it was aimed at (once per wish, on its first touch). With reduced motion it fires right away. A wish doesn't land when the component unmounts first.
- `trigger(origin?, burst?)` (exposed): `origin` is `{ x, y }` in client coordinates; without it the effect starts under the last press if there was one in the past 800 ms, otherwise at the centre. `burst` is `{ preset?, color?, intensity?, target? }`, for that burst only.
- `clear(target?)` (exposed): blows settled dust away now instead of after its moment of rest, from one element or from everywhere. A star on its way there goes out without landing. Use it when what the dust lies on closes or moves.

## Notes

- Dust that has landed is a height per 1.5 px of the top edge rather than separate grains. Loose grains are capped at 2600.
- `useStarlight(canvas, target, options)` is the composable behind it and returns `trigger`, `sweep` (as `clear`), `stop` and `active`; its options also take `onLand(target)`; `starlight.ts` holds the API types and the canvas plumbing.
- The canvas is sized to the device pixel ratio only while the effect runs and released afterwards; the animation loop stops when nothing is left and on unmount.
- Paths, stars and dust keep to the part of the canvas that no ancestor clips. An ancestor with `overflow: hidden` close to the element leaves them less room.
- With `prefers-reduced-motion: reduce` a `twinkle` is a soft glow at the press and the other presets a glow of the outline; nothing moves.

## Lighter version

On a slow device (see `ui/device.ts`) there is a little over half the dust, in larger grains so the piles stay as high, on a canvas of at most 1.5 px per CSS px that is drawn at most 60 times a second. The choice is made when the dust starts to fly. It draws in 2D, so it needs no WebGL.
