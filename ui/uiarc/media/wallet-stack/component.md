# Wallet stack

Own build after the public page and docs of Arc's [Wallet stack](https://uiarc.dev/components/wallet-stack) by Elia Kuratli; it holds none of the Arc Pro source.
Method: positions, sizes, lean and light of every card in the public preview during keys, clicks, hover, drags, flicks and pulls, next to ours; screenshots side by side (dark and light at 1440, dark at 390).

```vue
<WalletStack label="Noor's cards" currency="EUR" locale="nl-NL" :cards="cards" @selected-change="card => (open = card)" />
```

## Props

| Prop | Type | Default |
| --- | --- | --- |
| `cards` | `WalletCardData[]` | required |
| `label` | `string` | `'Wallet'` |
| `currency` | `string` | `'USD'` |
| `locale` | `string` | `'en-US'` |

A card has `id`, `issuer`, `product`, `lastFour`, `holder`, `balance`, `balanceLabel` and `transactions`, and optionally `expires`, `image` (a picture that covers the card; the `variant` then sets the colour of the text on it), `variant` (`'metal'`, `'black'`, `'glass'`, `'color'`), `tint` (the colour of a `color` card) and `network` (an Iconify name; `null` leaves the mark out).
A transaction has `id`, `merchant`, `detail`, `amount` (negative is spent) and an `icon` (Iconify name) or `avatar` (URL).

Event: `selectedChange` with the open card, or `null` when it goes back.
Slots: `network` (`{ card }`) and `transaction` (`{ transaction, card }`, the round picture of a row).

## Pointer and keyboard

- Hover fans the stack out and leans the card under the pointer. Drag down for the next card, up for the previous one; click to open, pull an open card down to put it back.
- Down and right select the next card, up and left the previous one, also while a card lies open. Home and End go to the first and last.
- Enter or space opens the front card and puts an open one back. Escape puts it back too.

## Differences from the original

- **React → Vue:** `onSelectedChange` is the event `selectedChange`; `network`, `icon` and `avatar` are names and URLs with slots to override; `className` is Vue's `class`. The old field `finish` is left out: use `variant` and `image`.
- **Docs and preview differ:** the docs say that a hovered card rises and that the balance counts up. The live preview does neither, and ours follows the preview.
- **Card face:** chip, engraved rings, grain and the network's mark are drawn anew. The issuer is set in the app's font instead of Geist.
- **Demo:** holder, banks, figures and the network "oriel" are made up.

## Limits

- On phones the light follows the tilt of the device where the browser shares it without asking. iOS asks first, and the component does not prompt.
- A glass card uses `backdrop-filter`; without it the cards behind show through sharply.
- From the sixth card on the stack gets no deeper: the rest lie right behind the last one.
