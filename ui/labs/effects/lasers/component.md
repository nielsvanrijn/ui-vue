# Lasers

A thin laser through any element. Click it and the light comes in from the side you clicked, runs through that point towards the centre and bends at the surface as if the element were glass. Inside it glitters on tiny specks; faint reflections split off, and past the critical angle the light stays inside and bounces on.

```vue
<Lasers color="#2f8cff">
  <button type="button" class="rounded-2xl p-6">…</button>
</Lasers>
```

A click on the element fires by itself; controls inside it answer for themselves. With `trigger-on` only a change of that value fires.

## Presets

- `refract` (default): a beam runs through the element and out on the other side. With `hold` it stays lit until `release()`.
- `hit`: two short pulses strike at the point. The rest of their light runs on through the centre, and the element gives a little.

## Point and angle

The point decides the direction: inside the element the light runs from it towards the centre. Where glass can't bend light that far, close to the corners of a wide element, it runs as near to the centre as it can, still through the point. An origin outside the element sends the light from there to the centre.

`angle` takes over within 7% of the element's size from the centre, for a click from the keyboard and for `trigger()` without an origin. An `angle` given to `trigger()` always wins.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `'refract'` | Preset for a click, for `triggerOn` and for `trigger()` without one |
| `color` | `#ffb84e` | Any CSS colour. The core stays near white; the halo carries the colour |
| `intensity` | `1` | Brightness, 0–2 |
| `angle` | `-12` | Direction without a point to aim at, in degrees: 0 is to the right, negative rises |
| `hold` | `false` | A `refract` beam stays lit until `release()`, or until this turns false |
| `target` | first element | Selector inside the slot whose outline (and border radius) is the glass |
| `disabled` | `false` | Ignore clicks and triggers; a held beam fades |

Events `start` / `end`; exposed `trigger(origin?, { preset, color, intensity, target, angle })`, with `origin` in client coordinates (default: the last press within 800 ms), `aim(origin)`, which moves a held beam so it passes through a new point (for a beam that sweeps, e.g. an engraver), and `release()`.

## Notes

- `optics.ts` aims and traces, `light.ts` draws, `colour.ts` derives the tones, `useLasers.ts` holds the canvas, loop and timing.
- On dark pages very deep colours are lifted so they glow. On light pages pale ones are made deeper and more saturated so the beam stays readable, and yellow leans to orange.
- The canvas covers the room around the element as far as nothing clips it, fades out along its sides and never widens the page. It is 0×0 while idle.
- A held beam is redrawn at a fraction of the frame rate, only for its glitter, and pauses out of sight.
- With `prefers-reduced-motion: reduce` the lit path fades in and out as a still picture: no travelling light, glitter or movement of the element.

## Lighter version

On a slow device (see `ui/device.ts`) the canvas has about a quarter of the pixels, it is drawn at most 60 times a second, and half as much dust, in larger specks, glitters in the light. The beams, reflections and strikes are the same. The choice is made when the light goes on. Glass with a `backdrop-filter` under the light has to be blurred again for every picture, so the demo and showcases leave that out. It draws in 2D, so it needs no WebGL.
