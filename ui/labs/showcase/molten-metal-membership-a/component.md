# Membership · A

A club pass with a seal of liquid metal, in the metal of the member's tier. Pressing it checks in and earns points; the visit that reaches the next tier turns copper into silver, or silver into gold.

```vue
<MoltenMetalMembershipA v-model="points" club="Harbour Baths" member="Mila Jansen" number="0482" :tiers="tiers" :check-in="checkIn" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `0` | Points so far; check-ins are added to it |
| `club`, `member`, `number` | required, required, – | Printed on the pass |
| `tiers` | required | `{ name, from, liquid, perk? }` from low to high: points it starts at, metal of the seal, what it brings |
| `checkIn` | required | `() => Promise<number>`: resolves with the points earned; rejecting shows the error and changes nothing |
| `icon` | `i-lucide-waves` | Iconify name of the mark on the seal |
| `color` | `#12312f` | Any dark CSS colour for the pass; its text is white |
| `hint`, `busyText`, `doneText`, `errorText`, `unit` | | Texts |
| `locale` | `en` | For the numbers |
| `disabled` | `false` | For instance while the club is closed |

Events: `checkedIn(earned)`, `promoted(tier)`, `error(reason)`.

## The effect

One `MoltenMetal`, the seal. A press is the `calm` ring; while an answer takes longer than a second a `light` ripple passes now and then. A new tier changes `liquid` and sends one `grand` ring with a sweep of light. The texts and points don't wait for it. The pass sets `--ui-bg` to its own colour, so the rim of the metal mirrors the pass and not the page.

The seal is a button described by the line under it; points and a new tier are announced. With reduced motion the metal stands still and only brightens, and the points don't count up.

In the demo a check-in fails while the browser is offline.
