# Running out · A

A limited offer with a countdown. In its last stretch sand runs out of the card onto a pile, faster towards the end; at zero the card crumbles and leaves a short message. Claiming in time stops the sand and blows the dust off. A later `endsAt` rebuilds an expired card.

```vue
<SandOfferA v-model:claimed="claimed" :ends-at="offer.endsAt" title="Studio plan" price="€18" old-price="€30" @claim="checkout" />
```

## How the sand is used

- `pour` follows the time that is left within `pourFrom`.
- `dissolve` at zero, `restore` when `endsAt` moves to the future again, `gust` from the press on claim.
- The component keeps 84 px free below the card for the pile.

## Props

| Prop | Default | |
| --- | --- | --- |
| `endsAt` | – | `Date`, timestamp or ISO string; the countdown shows dashes until mounted |
| `v-model:claimed` | `false` | Stops the countdown |
| `pourFrom` | `60` | Last seconds in which sand runs; 0 leaves the pour out |
| `title`, `description`, `badge`, `price`, `oldPrice`, `unit` | | Content of the card |
| `claimLabel`, `claimedLabel` | `Claim offer`, `Claimed` | |
| `expiredTitle`, `expiredText` | | What is left after the card is gone |
| `color` | own colours | Any CSS colour for the sand |
| `intensity` | `1` | Amount of sand and strength of the wind, 0–2 |

Events: `claim`, `expire`. Slots: default (replaces text and price), `expired` (below the message).

With reduced motion the card gets a glow instead of the pour, and fades at zero.
