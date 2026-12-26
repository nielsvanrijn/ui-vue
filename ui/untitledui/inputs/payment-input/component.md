# Payment input

Comparison with the original, an MIT port of `components/base/input/input-payment.tsx` (with the label, hint and InputBase styling it uses) from the Untitled UI React repo.
Method: dark and light 2x screenshots of the "Payment input" example on untitledui.com/react/components/inputs and of ours, cropped to the same 800 × 696 band around the stage's centre, at 1440 and 390. Typing checked with Playwright. Diffs are mean RGB difference on a 0–255 scale.

## Comparison report

The example (`md`, required, label, hint, tooltip, empty) matches: mean diff is **0.02** in light and **0.04** in dark; what is left is the help glyph and antialiasing in the Mastercard circles.

- **Behaviour:** digits are grouped in fours as you type (`maxlength` 19 by default); the brand is detected with the original's patterns (Visa, Mastercard, Amex, Discover, UnionPay, otherwise the Mastercard mark as in the original). Checked: `4242…` → Visa, `5555…` → Mastercard, `3782…` (15 digits, grouped 4-4-4-3) → Amex, `6011…` → Discover.
- **Built on UInput** (`variant="none"`), restyled through `:ui`: the field's 1px ring, 2px brand ring on focus, error rings, `opacity-50` when disabled, and the original's paddings per size (`sm`/`md`/`lg`).
- **React → Vue:** `value`/`onChange` are `v-model` (digits only) with `defaultValue`; `isRequired`, `isDisabled`, `isInvalid` are `required`, `disabled`, `invalid`. The tooltip is a UTooltip on a help button; `invalid` swaps it for the info icon and turns the hint red. `formatCardNumber`, `detectCardType` and `cardTypes` are exported.

## Open points

- Brand marks are `i-logos-*` icons in a white card frame (Untitled's payment-icon set is not used, for trademark reasons). The Mastercard mark is clipped to its circles to hide the wordmark; Visa, Amex, Discover and UnionPay are the Iconify logos as they are, so they look a little different from Untitled's drawings.
- Icons are Lucide (`circle-help`, `info`) instead of HelpCircle and InfoCircle.
- The caret jumps to the end when a space is inserted mid-number, as in the original.
- Only `md` was diffed; `sm` and `lg` follow the original's classes.
