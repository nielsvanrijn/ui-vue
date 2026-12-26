# Fire and embers

An original effect: flame tongues that lick up along an element's top edge, fade from a white-yellow core through orange and red into smoke, and send up embers that drift on a wavy updraft and cool as they rise. A fuse can also run round the outline and set it alight, and a continuous smoulder keeps the edge glowing. Everything is drawn on one canvas overlay; the wrapped element is untouched.

```vue
<FireEmbers :trigger-on="on" :preset="on ? 'ignite' : 'douse'" target="button">
  <USwitch v-model="on" />
</FireEmbers>
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `'blaze'` | Preset fired by `triggerOn` and by `trigger()` without one |
| `color` | fire palette | Any CSS colour to tint the fire with. Dark backgrounds blend additively with a near-white core; light ones draw the colour solid |
| `intensity` | `1` | Size and density of flames and embers, 0–2 |
| `spread` | `48` | Room in px around the element for the canvas; the top gets 1.75 times as much, for the flames |
| `smoulder` | `0` | A continuous fire on the outline while above 0, up to 1: a glowing edge and the odd ember, and from about 0.35 small flames along the top. It only runs while the element is on screen |
| `target` | first element | Selector inside the slot whose outline (and border radius) carries the effect |
| `disabled` | `false` | Ignore triggers and put out the smoulder |

## Events and methods

- `start` / `end`: the fire began / finished drawing.
- `trigger(origin?, burst?)` (exposed): fire an effect. `origin` is `{ x, y }` in client coordinates; without it the effect starts under the last press if there was one in the past 800 ms, otherwise from the middle of the top edge. `burst` is `{ preset?, color?, target?, intensity? }`: `preset` is `'blaze'` (flame tongues along the whole top edge, spreading from the press, with a shower of embers), `'ignite'` (a fuse runs both ways round the outline from the press and sets it alight), `'flare'` (a quick jet of flame and a fan of embers from one point on the top edge, for buttons) or `'douse'` (the outline cools from orange to dark red under a puff of smoke while a few embers die out); `color` and `intensity` apply to that burst only; `target` burns around another element under the same canvas.

## Notes

- The canvas is sized to the device pixel ratio only while something burns and released afterwards; the animation loop runs only while something is visible and stops on unmount. Particles come from a capped pool, and the flame and ember sprites are rendered once per colour.
- With `prefers-reduced-motion: reduce` there are no flames, embers or smoke, just a brief warm glow of the outline; the smoulder keeps only its glowing edge.
- The canvas extends `spread` px past the wrapper (more above it): an ancestor with `overflow: hidden` will clip it.
- `useFireEmbers(canvas, target, options)` is the composable behind it, for drawing on a canvas of your own. Besides `trigger` it returns `setSmoulder(level, { color?, target? })`, the continuous fire behind the `smoulder` prop (0 puts it out); it follows the element's layout while it burns.
