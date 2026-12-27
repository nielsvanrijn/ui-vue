# Fire & embers

An original effect: living flame around an element. The fire is simulated instead of drawn. A small gas simulation (advection, buoyancy, vorticity confinement, pressure projection) runs on a coarse grid over the canvas, and the outline feeds heat and momentum into it. The element is a solid obstacle, so flames from the sides and the underside curl round it. Burning columns pull an updraft along, tongues merge and tear off by themselves, and what cools below a threshold turns to smoke in the same flow. Embers ride the gas velocity. Everything is drawn on one canvas overlay; the wrapped element is untouched.

```vue
<FireEmbers :trigger-on="on" :preset="on ? 'ignite' : 'douse'" target="button">
  <USwitch v-model="on" />
</FireEmbers>
```

## Presets

- `blaze`: the top edge catches from the press outwards; tongues lean towards each other as the updraft builds.
- `ignite`: fire runs both ways round the outline and wraps up over the element.
- `flare`: a pressurised jet from one point with a fan of embers, for buttons.
- `douse`: quenches the gas that still burns; grey smoke rolls off while the outline cools in patches.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `'blaze'` | Preset fired by `triggerOn` and by `trigger()` without one |
| `color` | fire palette | Any CSS colour to tint the fire with |
| `intensity` | `1` | Strength of the fire, 0–2 |
| `spread` | `48` | Room in px around the element for the canvas; the top gets twice as much, for the flames |
| `smoulder` | `0` | A continuous fire on the outline while above 0, up to 1: a glowing edge and embers, then small flames. It only runs while the element is on screen |
| `target` | first element | Selector inside the slot whose outline (and border radius) carries the effect |
| `disabled` | `false` | Ignore triggers and put out the smoulder |

## Events and methods

- `start` / `end`: the fire began / finished drawing.
- `trigger(origin?, burst?)` (exposed): fire an effect. `origin` is `{ x, y }` in client coordinates; without it the effect starts under the last press if there was one in the past 800 ms. `burst` is `{ preset?, color?, target?, intensity? }`; `color` and `intensity` apply to that burst only; `target` burns around another element under the same canvas.

## Notes

- The simulation exists only while something burns or smoulders above about 0.2. Its grid is capped, so larger elements get coarser cells rather than slower frames.
- The gas has one palette at a time: a burst in another colour also recolours the flames still in the air. The outline and embers keep their own.
- The canvas is sized to the device pixel ratio only while something burns and released afterwards; the animation loop stops when nothing is left and on unmount.
- With `prefers-reduced-motion: reduce` only the outline glows and fades.
- The canvas extends `spread` px past the wrapper (twice as much above it): an ancestor with `overflow: hidden` will clip it. What it draws fades out just before that edge.
- `useFireEmbers(canvas, target, options)` is the composable behind it, for drawing on a canvas of your own. Besides `trigger` it returns `setSmoulder(level, { color?, target? })`, the continuous fire behind the `smoulder` prop (0 puts it out).
