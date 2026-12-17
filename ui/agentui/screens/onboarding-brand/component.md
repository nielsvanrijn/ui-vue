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

Dark and light at 1440 × 900 after the auto-type demo ("Northwind Co."): mean grey difference 0.77 and 0.76. Same window offset (−138px), card, chips and hint.

## Open points

- While a short form is typed it already shows as a tag on the card; whether the original does this mid-typing wasn't verified.
- Same frame open points as Onboarding / Website (logo, approximated entrance motion).
