# Focus timer · A

A deep-work dial. Turn the ring to set the time and press start: all light spirals into the centre and bursts. From then on an aura builds round the dial, stronger the longer you keep going, until time is up and the dial lifts off in a ring of dust.

```vue
<PsychicFocusDialA v-model:minutes="minutes" v-model:running="running" label="Write the proposal" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model:minutes` | `25` | Length of the session |
| `v-model:running` | `false` | Start and pause from outside |
| `label` | `Deep work` | What the session is for |
| `doneLabel` | `Well done` | Shown when time is up |
| `min`, `max`, `step` | `5`, `60`, `5` | Minutes; `max` is a full turn |
| `color` | `#8b5cf6` | Any CSS colour for the force and the dial |
| `speed` | `1` | Seconds that pass per real second, to preview a session |

- Events: `start` (also after a pause), `pause(secondsLeft)`, `complete`, `reset`.
- Exposed: `reset()`.

## The effect

One `PsychicForce` round the dial: `focus` on the start, `aura` that follows the progress (a faint one while paused), a light `pulse` when going on, and `lift` with a `pulse` at the end. The dial is 256 px, 208 px on phones; leave about 84 px of room around it.

## Input and accessibility

- Drag the ring or its knob, or use the arrows, Page Up/Down, Home and End on the slider.
- The end is announced; the running clock is a `timer`, so it isn't read out every second.
- With reduced motion the aura is a still glow and the bursts a brief one.
