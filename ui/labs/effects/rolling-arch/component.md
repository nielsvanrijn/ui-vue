# Rolling arch

A ball of two halves rolls over an arch. It climbs fast, lingers at the top and drops away on the other side. With every round the arch and the ball change material.

```vue
<RollingArch :size="360" />
<RollingArch :looks="[LOOKS.glass]" :speed="0.6" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `looks` | glass, wood and slate | Materials; with several, every round takes the next |
| `size` | `520` | Width in px, at most the room there is; the height follows |
| `speed` | `1` | 1 is one round in about two seconds |
| `paused` | `false` | |
| `label` | | Name for screen readers; without it the arch is decoration |

A look of your own:

```ts
const look: Look = {
  arch: 'glass', // or 'wood', 'stone'
  colour: '#d8f0ff',
  ball: [
    { finish: 'metal', colour: '#f08a5d' }, // or 'stone', 'wood', 'gloss'
    { finish: 'stone', colour: '#eeeeee' },
  ],
}
```

## Notes

- Put it on the bottom edge of its box: the legs run off the picture there.
- Everything is drawn live by one shader: the glass bends the light through every wall, and the grain, the cracks and the blur of movement are worked out per pixel. There are no images or 3D models.
- The empty arch is drawn once per material and gets finer over its first 64 frames; after that only the part round the ball is drawn again.
- The background is see-through. Glass shows by its light edges on a dark page and by dark edges on a light one.
- It rests out of view. Slow devices get fewer pixels; compare with `?speed=low`.
- With `prefers-reduced-motion: reduce` it is a still with the ball at the top. Without WebGL 2 nothing is drawn.
- Made after our own Blender animation.
