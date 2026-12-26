# Onboarding / Brand

Second step of the assistant setup: the company's name (suggested from the website, northwind.com → Northwind) and the short forms customers use, as chips. The dashboard glides to the assistant's card, which fills in as you type. Our own build from the public docs and the rendered live page; frame, field and dashboard come from `../onboarding-website`.

## Props

| Prop | Default | |
| --- | --- | --- |
| `domain` | `'northwind.com'` | Website from the step before; suggests the first name and fills the Knowledge row |
| `defaultNames` | | Replaces the suggestion; the first name is the one the assistant uses |
| `email`, `product`, `layout`, `autoFocus`, `autoType` | | As in Onboarding / Website |
| `step` / `steps` | `2` / `4` | |
| `onBack` | | Shows Back in the top bar |

Emits `continue(names)` and `logout`. Slot `logo`.

## Keyboard and accessibility

Enter or a comma adds a name; Enter on the empty field continues. Backspace in the empty field takes the last chip back. The number of names is announced in a polite live line. The dashboard is `aria-hidden`.

## Comparison with the original

Dark and light at 1440 × 900 after the auto-type demo ("Northwind Co."): mean grey difference 0.77 and 0.76. Same window offset (−138px), card, chips and hint. The auto-type demo was compared as a frame sequence in dark and light: a short form shows on the card only once it is a chip, the chips beside it glide aside, and the hint appears with the second name.

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view through the shared frame in onboarding-website. At 1024 the preview's brightness matches the original in dark and light (mean grey 26.0 vs 26.1 full screen, 19.4 vs 19.4 in the docs preview); the dimmer look in the first narrow round came from the preview sidebar not yet folding to its rail below 1280px.

## Open points

- The frame's open points (letter-tile logo, light glow strength) are listed under Onboarding / Website.
