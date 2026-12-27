# Night switch · A

A day and night switch (`role="switch"`) whose thumb is the core of a galaxy. Turning it on slides the sun over into a moon while a spiral galaxy spins up round it. Turning it off pulls gas and stars back into the sun, which swells as the last of it arrives.

```vue
<NebulaNightSwitchA v-model="night" label="Night mode" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `false` | On is night |
| `label` | `Night mode` | Accessible name |
| `size` | `lg` | `md` (32px), `lg` (44px) or `xl` (60px) high |
| `color` | violet, rose, teal, gold | Any CSS colour for the gas |
| `intensity` | `1.7` | Brightness of the galaxy, 0–2 |
| `spread` | `130` | Room in px round the switch for the galaxy |
| `disabled` | `false` | |

Emits `change` with the new value when the user toggles it. Other attributes land on the button.

## How the effect is used

- `Nebula` wraps the button. `galaxy` and `collapse` are triggered on two invisible spots where the thumb comes to rest, so the gas is centred there while the thumb is still on its way.
- The trigger waits a frame after the change, so the gas takes its colours from the theme the app has just applied.
- The thumb sits above the canvas and stays crisp.
- With reduced motion the thumb jumps, and the effect shows its still glow.
