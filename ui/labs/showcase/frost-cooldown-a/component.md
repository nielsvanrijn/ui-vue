# Cooldown button · A

A button that may only be used once in a while, such as “Resend code”. It freezes from where it was pressed, counts down inside the ice and bursts out when it can be used again. Pressing it early makes the block shiver.

```vue
<FrostCooldownButtonA label="Resend code" :cooldown="30" :action="resend" />
```

| Prop | Default | |
| --- | --- | --- |
| `label`, `waitLabel` | `Resend code`, `Resend in` | Text when usable, text before the time left |
| `icon` | `i-lucide-send` | |
| `cooldown` | `30` | Seconds |
| `action` | – | `() => Promise`, run on press with a spinner. The button freezes once it resolves and stays usable when it rejects |
| `v-model:until` | `0` | When the cooldown ends, in ms since the epoch; store it to survive a reload |
| `ice` | `#7dd3fc` | Any CSS colour for the ice |
| `disabled` | `false` | |

Events: `press`, `ready` when the cooldown is over, `error(reason)` when `action` rejects.

## The effect

One `Frost` round the button: `freeze` from the pointer, renewed every 4 s because a freeze retreats by itself, and `shatter` at zero. The label lies above the effect's canvas, so the time stays sharp in front of the ice.

## Accessibility

While frozen the button is `aria-disabled` and keeps focus. The start and end of the cooldown are announced, not every second. With reduced motion the ice is a still picture and nothing shivers.
