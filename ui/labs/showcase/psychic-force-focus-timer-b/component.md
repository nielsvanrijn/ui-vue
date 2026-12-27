# Focus timer · B

A do-not-disturb control with a real force field. While it is on, notifications fly in, hit the field with a pulse at that very spot and bounce off; the control counts what it holds back. Switched off, everything drops through into the list.

```vue
<PsychicShieldB v-model="quiet" until="14:30" :notifications="notifications" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `false` | The shield is up |
| `notifications` | `[]` | `{ id, from, text, icon? }[]`, newest last. One that is added while the shield is up bounces off |
| `label` | `Do not disturb` | |
| `offText` | `Notifications come through` | Second line while off |
| `until` | – | End of the quiet time, shown while on |
| `limit` | `3` | Most notifications in the list |
| `strength` | `0.5` | Aura while on, 0–1 |
| `color` | `#8b5cf6` | Any CSS colour for the force |

Events: `deflect(notification)` for each one held back, `release(notifications)` when the shield goes down.

## The effect

One `PsychicForce` round the control: `aura` while on, `pulse` from the switch when it goes up or down, and `pulse` with the point of impact as `origin` for every notification, so the dust and the control itself recoil from there. The notifications' flight is the component's own; leave about 150 px above it.

## Accessibility

- A labelled switch, described by the second line with the number held back. Flying notifications are hidden from assistive tech.
- With reduced motion nothing flies: the count goes up and the aura is a still glow.
