# Memoji avatar

A 3D Memoji as the face of an AI agent, drawn with three.js. Each state has its own animation and they blend into each other.

```vue
<MemojiAvatar src="/builder.glb" state="working" :size="96" label="Builder" />
```

## The models are not in this repo

They are taken from Apple's AvatarKit, so they are not ours to publish. Git ignores `models/`, and the docs site leaves this item out when that folder is empty. The demo looks for `default.glb`, `builder.glb` and `researcher.glb` there.

Any GLB works that has a `memoji` root, a `head_JNT` node that turns the head, `L_eye_pivot` and `R_eye_pivot`, and morph targets with ARKit blend shape names. The head is about 0.24 wide and 0.28 high with its chin at y 0. Meshopt compression is supported.

## States

- `idle`: looks around, blinks and sways a little.
- `thinking`: looks up with one brow raised at a thought cloud with rippling dots, now and then staring off to the other side.
- `working`: task cards pop up around the head; it looks at each one and ticks it off with a nod.
- `working-hard`: gears turn, the pressure builds up and steam blows out of the ears. For long or heavy tasks.
- `sleeping`: eyes closed, breathing slowly, with Z's floating up.

## Props

| Prop | Default | |
| --- | --- | --- |
| `src` | – | URL of the GLB model |
| `state` | `idle` | `idle`, `thinking`, `working`, `working-hard` or `sleeping` |
| `size` | `64` | Width and height, in px or as a CSS length |
| `speed` | `1` | Pace of the animation; give avatars side by side their own, so they don't move in step |
| `paused` | `false` | Shows the state as a still |
| `label` | `Avatar` | What screen readers call it; the state is added |

## Events and slots

- `load`: the model is loaded and shows. `error(error)`: it could not be loaded or drawn.
- `fallback` slot: shown instead when the avatar cannot be drawn; a bot icon by default.

## Notes

- Needs the `three` package. It is only loaded once an avatar mounts.
- All avatars share one WebGL context and are copied to their own 2D canvas. Avatars with the same `src` share its geometry and textures.
- They rest out of view. `idle`, `thinking` and `sleeping` draw 30 times a second, the working states 60.
- With `prefers-reduced-motion: reduce` each state is a still.

## Lighter version

On a slow device (see `ui/device.ts`) everything draws 30 times a second, at no more than 1.5 px per CSS px. Without WebGL 2 the `fallback` slot shows.
