# DNS resolution

After [DNS resolution](https://uiarc.dev/components/dns-resolution) of Arc by Elia Kuratli, an item of Arc Pro: written from scratch from the public page and its docs, none of the source. A browser asks for a domain, the query hops from the resolver to the root server, the TLD server and the nameserver, and the answer comes back. The resolver keeps it while its TTL ring drains, so the second lookup takes one short hop.

```vue
<DnsResolution
  domain="app.example.com"
  address="192.0.2.24"
  :nodes="{ resolver: { meta: '192.0.2.53', icon: 'i-lucide-shield-check' } }"
/>
```

The lookup is a simulation and takes no live data. Use reserved names and addresses, such as example.com and 192.0.2.0/24.

## Props

| Prop | Default | |
| --- | --- | --- |
| `domain` | `'app.example.com'` | The TLD server (.com) and the nameserver (ns1.example.com) follow from it |
| `address` | `'192.0.2.24'` | On the answer packets, the nameserver and the cached record |
| `ttl` | `300` | Seconds the answer stays in the cache |
| `lookupMs` | `84` | Milliseconds of the full lookup |
| `cachedMs` | `1` | Milliseconds of the lookup from the cache |
| `nodes` | – | Per `browser`, `resolver`, `root`, `tld` and `authoritative`: `label`, `meta`, `detail` (on hover), `icon` and `color`. The nameserver's `meta` is also the host the TLD server refers to |
| `speed` | `1` | One cycle takes 16 seconds at 1; 0 holds still |
| `v-model:paused` | `false` | Eases to rest. Paused from the start it shows the cached state |
| `accent` | the theme's | Any CSS colour |
| `controls` | `true` | The steps with a pause button |
| `caption` | `true` | Title and one line about the current step |
| `label` | a sentence | Describes the drawing to screen readers |

`icon` is an Iconify name, Simple Icons path data or an image URL. The slot `icon` (`{ node }`) draws your own mark.

## Keyboard

Every step is a button in the tab order. Left and Right, Home and End move between the steps and jump there; Space or Enter on the pause button holds or resumes.

## Differences from the original

- `paused` is a `v-model`; a ReactNode as `icon` is the slot `icon`; `className` and `style` are plain attributes.
- The default domain and addresses are reserved ones, and the resolver and the root server have no real address or host.
- The trail always follows the packet, and the TTL ring shows the same share as the seconds. In the original both drift with the scale of the drawing.
- The name and record of the resolver stay centred under it. On a phone the original's record runs into the nameserver's name.
- While paused, a step opens just after its start, when its caption has come in. In the original the caption stays blank then.
- On a phone the line on hover is at most 176px wide, a tap shows it until the next tap, and a long record chip stays inside the drawing.

## Limits

- The zone is the last two labels of the domain: for a name under .co.uk set the nameserver's `meta` and the `detail` yourself.
- Very long domains make the chips overlap on a phone.
- With server rendering the wide layout comes first; a phone switches on mount.
