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
| `spots` | – | Several continuous fires under one canvas, instead of `smoulder`: `{ target, smoulder, color?, room? }[]`, where `target` and `room` are functions that return an element |
| `target` | first element | Selector inside the slot whose outline (and border radius) carries the effect |
| `disabled` | `false` | Ignore triggers and put out the smoulder |

## Several fires at once

A row of burning elements shares one `FireEmbers` round the row: one canvas and one loop instead of one each. Give every element a spot, and fire bursts on one of them with `target`:

```vue
<FireEmbers ref="fire" :spots="torches.map(t => ({ target: () => els.get(t.id), room: () => els.get(t.id), smoulder: t.heat, color: t.color }))">
```

A spot with a `room` has a gas of its own in that element's box plus the canvas's `spread`, so its flames keep their colour and don't lean towards their neighbours. Without one the fire shares the gas of the canvas.

## Events and methods

- `start` / `end`: the fire began / finished drawing.
- `trigger(origin?, burst?)` (exposed): fire an effect. `origin` is `{ x, y }` in client coordinates; without it the effect starts under the last press if there was one in the past 800 ms. `burst` is `{ preset?, color?, target?, intensity? }`; `color` and `intensity` apply to that burst only; `target` burns around another element under the same canvas.

## Notes

- The simulation exists only while something burns or smoulders above about 0.2. It takes at most about 60 steps a second; faster screens get a blend of the last two, so the movement stays smooth.
- The grid is divided into tiles. Only tiles near heat or smoke are worked out and uploaded; a burst moves all the air round it.
- The layout is read at every step during a burst and while something moves, otherwise a few times a second and after a resize or scroll.
- The grid is capped, so larger elements get coarser cells rather than slower frames.
- A gas has one palette at a time: a burst in another colour also recolours the flames still in the air. The outline and embers keep their own.
- The canvas is sized to the device pixel ratio only while something burns and released afterwards; the animation loop stops when nothing is left and on unmount.
- With `prefers-reduced-motion: reduce` only the outline glows and fades.
- The canvas extends `spread` px past the wrapper (twice as much above it): an ancestor with `overflow: hidden` will clip it. What it draws fades out just before that edge.
- `useFireEmbers(canvas, target, options)` is the composable behind it, for drawing on a canvas of your own. Besides `trigger` it returns `setSmoulder(level, { color?, target? })`, the continuous fire behind the `smoulder` prop (0 puts it out), and `setSmoulders(list)`, the same for `spots`.

## Lighter version

On a slow device (see `ui/device.ts`) the same simulation runs on coarser cells with fewer passes of the pressure solver, on a canvas of at most 1.5 px per CSS px. It draws one picture per step: up to 60 a second during a burst, about 30 while the fire only smoulders. Fewer and slightly larger embers fly off, and the outline glows with fewer strokes. A smouldering fire changes over at once and keeps its flames; during a burst the grid and canvas wait until it is over. It draws in 2D, so it needs no WebGL.
