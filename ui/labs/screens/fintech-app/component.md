# Fintech app

A payments app for an invented bank, Damson, in the iPhone mockup. Beside it lies the phone of whoever you last paid, where the notifications come in. An app screen to see the Fireworks and Starlight effects at work in a product.

```vue
<FintechAppScreen />
```

## Which effect fires when

- **Fireworks, on a completed payment.** Slide to pay (Noor's request, or Send): the track folds into a spinner, then the page turns to night from the tick outwards. A `pop` goes off round the tick, then two `celebrate` shows leave from the button's full width. The night is there in light mode too, so the stars always glow.
- **Starlight, on reaching the savings goal.** Adding the last amount under Savings lobs a `wish` from the button onto the goal card. Only when the star lands does night fall in the picture and the light in the cabin go on; a small `twinkle` follows. Smaller top-ups just fill the bar.

Declining, requesting money and the rest of the app have no effect.

## What works

Home (hide balance, pay or decline with undo, latest), Send and Request (person, keypad or keyboard, note, balance check), review, Activity with a filter, Savings, and Start over next to the phone. All state is local; the data is in `data.ts`.

## Props

None. `FintechPhone` (`scale`, `ink`, `indicator`, default slot) puts live content in the untitledui iPhone mockup, whose own `image` prop only takes pictures.

## Effects

- Fireworks: the canvas is the phone's screen (`spread` 0) and the shells launch from the button.
- Starlight: `FintechSavings` uses `useStarlight` with its own canvas over the phone's screen, so the star can cross the whole page.

## Accessibility

- The slider is a button: Enter, Space or a screen reader's press pays. A tap nudges the knob instead.
- Pages over the tabs are dialogs: the page below is inert, Esc goes back, and focus returns to the button that opened them.
- Payments, requests and the reached goal are announced. The second phone's notifications are not, as they repeat them.
- With reduced motion pages fade, and the effects show their soft glows.
