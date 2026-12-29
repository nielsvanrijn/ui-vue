# Ticket · A

An event ticket whose poster is a film of oil. The moving colour shows at a glance that the ticket is live and not a picture of one. At the door it is held for a second while the colour runs out under the thumb; a used ticket stays bare.

```vue
<LiquidTicketA
  v-model:used="used"
  title="The long night"
  subtitle="Ida Maren, piano"
  place="Old Pump House, Hall 2"
  :details="[{ label: 'Seat', value: 'Row F, 12' }]"
  :admit="admit"
/>
```

| Prop | Default | |
| --- | --- | --- |
| `v-model:used` | – | `Date` of entry; empty while the ticket is valid |
| `title` | required | |
| `subtitle`, `place` | – | Above the title, and under the film |
| `details` | `[]` | `{ label, value }`, in two columns |
| `admit` | – | `() => Promise`: registers the entry; rejecting leaves the ticket valid and shows the error |
| `liquid` | `petrol` | One of the effect's liquids |
| `hint`, `holdText`, `busyText`, `usedText`, `errorText` | | Texts |
| `locale` | `en-GB` | For the time of entry |
| `disabled` | `false` | For instance before the doors open; the film then stands still |

Events: `admitted(at)`, `error(reason)`.

## The effect

One `LiquidPool` with `filled`, and `drift` at 3 so the motion shows from an arm's length. It drains towards the thumb during the hold. Letting go early makes it well up again from that place, and so does an answer that fails. The hold runs on its own timer and does not wait for the metal.

## Accessibility

The film is a button, which is held with a finger, Space or Enter; a click from a screen reader admits at once, as it cannot hold. Entry and failure are announced. With reduced motion the film stands still, so a running clock on the ticket shows that it is live.

In the demo the door does not answer while the browser is offline.
