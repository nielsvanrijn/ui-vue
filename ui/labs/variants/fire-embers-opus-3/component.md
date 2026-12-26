# Fire & embers · Opus 3: long-exposure sparks

No flames at all: the fire is made of its sparks, photographed with a slow shutter. Every ember draws a thread of light, near-white at the head and cooling to dark red along the tail. All of them ride the same swirling wind (the curl of a drifting noise field), so sparks that leave together braid into ropes. Some crackle into a small star when they die.

```vue
<FireEmbersOpus3 :trigger-on="on" :preset="on ? 'ignite' : 'douse'" target="button">
  <USwitch v-model="on" />
</FireEmbersOpus3>
```

## Presets

- `blaze`: bunches of threads rise along the top edge, spreading from the press.
- `ignite`: two fuse heads grind round the outline and throw sparks back the way they came.
- `flare`: a fountain of sparks from the press point, with a flash.
- `douse`: the sparks die quickly and soft smoke wisps curl up on the same wind.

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

- Threads come from a capped pool with fixed trail buffers and are drawn in batches per colour. A shrunken copy of the picture is laid over it as bloom on dark backgrounds.
- The picture fades towards the canvas borders; raise `spread` for longer threads.
- With `prefers-reduced-motion: reduce` only the outline glows and fades.
