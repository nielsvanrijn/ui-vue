# Night switch · B

A theme setting as a small landscape. The whole card is a `role="switch"`: tap it, press Space or Enter, or drag sideways to move the sun below the hills. The sky, the hills and the clock follow the drag, and letting go settles on day or night. A third of the way is enough to switch.

```vue
<NebulaNightSwitchB v-model="dark" label="Appearance" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `false` | On is night |
| `label` | `Appearance` | Shown on the card and used as the accessible name |
| `dayLabel` / `nightLabel` | `Light` / `Dark` | Name of the current state |
| `hours` | `[13, 23.5]` | Clock by day and by night, in hours |
| `hideClock` | `false` | |
| `color` | violet, rose, teal, gold | Any CSS colour for the gas |
| `intensity` | `1.2` | Brightness of the gas, 0–2 |
| `drift` | `0.7` | How much nebula stays round the moon at night, 0–1 |
| `disabled` | `false` | |

Emits `change` with the new value when the user switches. The default slot replaces the text at the bottom left and gets `{ on, progress }`.

## How the effect is used

- `Nebula` fills the sky and is clipped by the card, so nothing spills into the page. It sits in a `dark` scope: the gas glows on a light page too.
- The drift follows the moon as it rises. Once the moon is in place, a `galaxy` spins up round it, and the drift stays on through the night.
- Back to day fires `collapse`. Dawn takes about as long, so the sun arrives with its flash.
- With reduced motion the sky switches at once.
