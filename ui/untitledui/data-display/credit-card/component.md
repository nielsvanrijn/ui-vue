# Credit card

Comparison with the original, an MIT port of `components/shared-assets/credit-card/` from the Untitled UI React repo.
Method: dark and light 2x screenshots of the default preview on untitledui.com/react/components/credit-cards (brand-dark) and of ours, cropped to the same box around the card. Diffs are mean RGB difference on a 0–255 scale. Also checked at 390.

## Comparison report

Same size (316 × 190). The mean diff is **0.7** in dark and light. What is left is the contactless and Mastercard marks; gradient, ring, type and spacing match.

- **Types:** all 13 of the original, from transparent (with the gradient diffuser) through brand and gray dark/light to the horizontal and vertical strips, with the original's colours and text colours. They are raw palette steps, so a card looks the same in light and dark mode, as in the original.
- **Ring:** the inset ring fading at 135° is a `::before` with a linear mask in the `ucc` style block.
- **Scaling:** `width` scales the 316 × 190 card, and the wrapper takes the scaled size.
- **React → Vue:** `company`, `cardNumber`, `cardHolder`, `cardExpiration`, `type`, `width` props.

## Open points

- Brand marks come from icon sets, not the original's inline SVGs: Mastercard is `i-selfhst-mastercard` / `-light`. The white version is one shape at 60% opacity, where the original had 50% circles with a solid overlap. Contactless is `i-lucide-nfc` (stroke 2.5), close to the original's three arcs.
- The demo shows the preview's brand-dark card only; the other types were checked by eye, not diffed.
