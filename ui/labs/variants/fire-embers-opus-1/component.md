# Fire & embers · Opus 1: living flame

The fire is simulated instead of drawn. A small gas simulation (advection, buoyancy, vorticity confinement, pressure projection) runs on a coarse grid over the canvas; the outline feeds heat and momentum into it. The element is a solid obstacle, so flames from the sides and the underside curl round it. Burning columns pull an updraft along, tongues merge and tear off by themselves, and what cools below a threshold turns to smoke in the same flow. Embers ride the gas velocity.

```vue
<FireEmbersOpus1 :trigger-on="on" :preset="on ? 'ignite' : 'douse'" target="button">
  <USwitch v-model="on" />
</FireEmbersOpus1>
```

## Presets

- `blaze`: the top edge catches from the press outwards; tongues lean towards each other as the updraft builds.
- `ignite`: fire runs both ways round the outline and wraps up over the element.
- `flare`: a pressurised jet from one point with a fan of embers.
- `douse`: quenches the gas that still burns; grey smoke rolls off while the outline cools in patches.

## Props

The same as Fire and embers, so the variants are swappable.

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes |
| `preset` | `'blaze'` | Preset fired by `triggerOn` and by `trigger()` without one |
| `smoulder` | `0` | A continuous fire on the outline while above 0, up to 1; runs only while on screen |
| `color` | fire palette | Any CSS colour to tint the fire with |
| `intensity` | `1` | Strength of the fire, 0–2 |
| `spread` | `48` | Room in px around the element for the canvas; the top gets twice as much |
| `target` | first element | Selector inside the slot whose outline carries the effect |
| `disabled` | `false` | Ignore triggers and put out the smoulder |

Events `start` and `end`; exposed `trigger(origin?, { preset?, color?, intensity?, target? })`.

## Notes

- The simulation exists only while something burns or smoulders above about 0.2. Its grid is capped, so larger elements get coarser cells rather than slower frames.
- The gas has one palette at a time: a burst in another colour also recolours the flames still in the air. The outline and embers keep their own.
- With `prefers-reduced-motion: reduce` only the outline glows and fades.
