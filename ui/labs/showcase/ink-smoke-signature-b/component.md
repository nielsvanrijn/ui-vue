# Signature · B

A contract with its terms and parties, signed with one click: a drop of ink falls on the signature line, unfolds over the paper and leaves the signature behind.

```vue
<ContractSignB v-model:signed="signed" title="Design services agreement" :signer="signer" :parties="parties" :terms="terms" @sign="submit">
  Half of the fee is due on signing.
</ContractSignB>
```

## How the ink is used

A single `drop` at the click (or where a pen would start, for keyboards). A round mask opens from the same spot and shows the signature as the ink clears; the status changes once it can be read.

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model:signed` | `false` | |
| `title` | required | |
| `reference` | – | Small line above the title |
| `signer` | required | `{ name, detail?, signedAt? }`, the person signing here |
| `parties` | `[]` | The others; with `signedAt` their signature shows |
| `terms` | `[]` | `{ label, value }` rows |
| `color` | highlighted text | Any CSS colour for the ink |
| `intensity` | `1.6` | Amount of ink, 0–2 |
| `locale` | `en` | For the time of signing |
| `signLabel`, `pendingLabel`, `doneLabel` | | Texts |

Events: `sign(at)`. Slot: `default`, the body of the contract.

Signatures use the font Mrs Saint Delafield when the app loads it, otherwise a script font of the system, and shrink to fit the line. With reduced motion the signature appears at once with a soft halo.
