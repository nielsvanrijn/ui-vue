# Power switch · A

A card that connects an integration. Flip the switch and two plugs move in and hang in front of each other, sparks jumping the gap, until the service answers. Then they snap together and the current runs along the cables to both logos and keeps flowing. If the service refuses, the plugs are thrown back out and the card jolts.

```vue
<ElectricConnectionA v-model="connected" name="Slack" icon="i-logos-slack-icon" :action="authorize" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `false` | Connected; set from outside it follows without sparks |
| `name` | required | Name of the service |
| `description` | – | Status line while off |
| `icon`, `sourceIcon` | plug, box | Iconify names of the service and your app |
| `connectingText`, `connectedText`, `errorText` | | Status line per state |
| `action` | – | `() => Promise`: the connection itself |
| `duration` | `650` | Shortest time before contact, in ms |
| `color`, `errorColor` | primary, error | Any CSS colour |
| `engine` | `'random'` | Pin one of the electric engines |
| `disabled` | `false` | |

Events: `connect`, `disconnect`, `error(reason)`. Slots: `source`, `service` (the logos).

## The effect

`useElectric` around the pair of plugs: `setCharge` with a stray `tick` in the gap while connecting, `burst` + `tick` on contact, `trace` round both logos once the current arrives, `fizzle` on disconnect, and `burst` plus a `jolt` of the card on failure.

The control is a labelled `USwitch`; the status line is a live region.

## Lighter version

On a slow device the sparks are the lighter version and the current builds up at half the rate.
