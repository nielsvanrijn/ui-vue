# Marbled silk

A background of colours that flow through each other like marbled silk, with a sharp crease wherever two streams meet. The pattern is random and does not repeat.

```vue
<MarbledSilk :colors="['#ffd9a0', '#ff8a4c', '#c8321e', '#3a0a12']" class="h-dvh">
  <h1>Your content</h1>
</MarbledSilk>
```

The component takes the size you give it. The slot lies on top of the silk.

## Props

| Prop | Default | |
| --- | --- | --- |
| `colors` | `SILK_COLORS` | Any CSS colours, in the order in which they run into each other; the last runs back into the first |
| `speed` | `1` | Pace of the flow; 0 stands still |
| `scale` | `1` | Size of the shapes; higher is larger |
| `folds` | `1` | How far the streams are drawn out: 0 gives soft waves, 1 sharp creases |
| `bands` | `1` | How often the colours return |
| `seed` | random | The same seed gives the same pattern. Without one it is different on every visit |

## Notes

- New colours flow in, the pattern stays as it is.
- Text straight on the silk is hard to read, because light and dark pass under it. Put it on a surface of its own.
- Each pixel is carried along a flow and takes its colour from where it ends up. Neighbours that end up in different places leave a crease. The flow bends but never turns a full circle, so there are no spirals.
- It rests out of view. Slow devices get half the resolution and 30 frames a second; with `?speed=low` you can see that version.
- With `prefers-reduced-motion: reduce` it is a still. Without WebGL 2 it is a gradient in the same colours.
