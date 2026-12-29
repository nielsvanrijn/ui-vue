# Lights · B

The lights of a house as tiles. Press one and warm light wells up from your finger until it fills the tile; press again and it draws back. Drag up or down for the brightness. “All off” draws the light out of every room towards that button, and “Back on” brings the same rooms back.

```vue
<LiquidRoomLightsB v-model="levels" title="At home" :rooms="rooms" :send="setLamp" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `{}` | Brightness per room id, 0–100 |
| `rooms` | required | `{ id, name, icon, colors? }`, `colors` being two CSS colours for the light, e.g. a cooler one for a desk |
| `send` | – | `(room, level) => Promise`; rejecting puts the tile back and shows the error in it |
| `colors` | `['#fff3d0', '#ff9f45']` | Light of rooms without their own colours |
| `liquid` | – | One of the effect's liquids instead, for all rooms |
| `title`, `offLabel`, `onLabel`, `errorText` | `Lights`, `All off`, `Back on`, `No answer` | |
| `disabled` | `false` | |

Events: `change(room, level)` once the lamps took it, `error(room, reason)`.

`send` is called once per press, and at the end of a drag; with the arrow keys after a short pause. A room that is switched on again returns to its last brightness.

## The effect

One `LiquidPool` per room. Off and fully on it uses `filled`, so the light wells up from the press; in between and during a drag it uses `level`, a tank that sloshes.

## Accessibility

Every tile holds a native slider: arrow keys, Page Up and Down, Home and End set the brightness, Enter and Space switch the light. On touch a drag starts after a short hold, so the page still scrolls over the tiles. With reduced motion the light is there at once.
