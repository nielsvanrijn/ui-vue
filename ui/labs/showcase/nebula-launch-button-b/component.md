# Launch button · B

Slide to launch, for the one action that should take a deliberate move. A nebula clings to the handle and grows along the part that has been slid, which opens onto deep space. At the end the track falls in on itself, goes supernova and leaves a "Launched" pill. Letting go early slides the handle back.

```vue
<NebulaLaunchButtonB label="Slide to launch" @launch="publish" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `label` / `launchedLabel` | `Slide to launch` / `Launched` | |
| `icon` / `launchedIcon` | rocket / check | The handle's icon is turned 45°, so the rocket points along the track |
| `resetAfter` | `4000` | Back to the start after this many ms; `0` keeps the launched state until `reset()` |
| `color` | violet, rose, teal, gold | Any CSS colour for the gas |
| `intensity` | `1.3` | Brightness of the gas, 0–2 |
| `ambient` | `0.35` | Nebula round the handle at rest, 0–1; `0` stops the drawing while idle |
| `spread` | `170` | Room in px round the track for the supernova |
| `disabled` | `false` | |

Emits `launch`, and `cancel` with the progress (0–1) when let go early. Exposes `reset()`.

## Keyboard

The handle is a button. Enter or Space slides it to the end in under a second, and Escape stops it on the way. The result is announced.

## How the effect is used

- `drift` runs on the filled part of the track, which the effect measures every frame, so the gas follows the handle.
- `supernova` starts from the middle of the collapsed track.
- With reduced motion there is no slide back or implosion, and the effect shows its still glow.
