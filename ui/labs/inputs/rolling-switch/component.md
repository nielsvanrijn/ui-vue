# Rolling switch

A switch of wood, stone and metal. The blocks rise in turn and the ball rolls to the other side.

```vue
<RollingSwitch v-model="on" label="Evening light" :size="320" />
```

## Use

- Click it, drag the ball, or press Space or Enter. Halfway it can still turn back.
- The value changes at once; the ball takes about two seconds to follow.

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `false` | Whether it is on; the ball then lies on the right |
| `label` | required | Name for screen readers |
| `size` | `420` | Width in px, at most the room there is; the height follows |
| `wood` `stone` `metal` | oak, marble, gold | Any CSS colour per material |
| `loop` | `false` | Rolls to one side and back again by itself, with a short rest on each side; the value changes along |
| `disabled` | `false` | |

## Notes

- Everything is drawn live by one shader, including the grain, the veins and the shadows. There are no images or 3D models.
- The background is see-through, so it lies on any surface. The shadow follows light and dark.
- It only draws while something moves. Slow devices get fewer pixels; compare with `?speed=low`.
- With `prefers-reduced-motion: reduce` the ball changes sides without rolling and `loop` rests. Without WebGL 2 it is a plain switch.
- Two blocks always stand level before the ball crosses from one to the other, also while dragging or turning back.
- Made after our own Blender animation.
