# Onboarding / Tone

Third step of the assistant setup: a short form for its name, tone, reply length and handover. The dashboard glides to the test chat, whose reply follows the chosen tone and length (nine fixed replies, as in the original), and whose last line names the handover address. Our own build from the public docs and the rendered live page; frame and dashboard come from `../onboarding-website`.

## Files

- `OnboardingTone.vue`: the step.
- `ToneSegment.vue`: the three-way radio group used for tone and reply length.

## Props

| Prop | Default | |
| --- | --- | --- |
| `domain` | `'northwind.com'` | Knowledge row and the suggested `support@…` address |
| `brand` | from the domain | |
| `aliases` | `['Northwind Co.']` | Tags on the assistant's card |
| `defaultName` | `'<brand> Assistant'` | |
| `defaultTone` / `defaultLength` | `'neutral'` / `'balanced'` | |
| `defaultHandover` / `defaultEmail` | `true` / `support@<domain>` | |
| `email`, `product`, `layout`, `autoFocus` | | As in Onboarding / Website |
| `step` / `steps` | `3` / `4` | |
| `onBack` | | Shows Back in the top bar |

Emits `continue({ name, tone, length, handover, email })` and `logout`.

## Keyboard and accessibility

Labels sit on top of their fields. Tone and reply length are radio groups with one tab stop; arrow keys, Home and End move the choice. The handover switch is labelled by its row; turning it off disables the address field. Enter submits; Continue stays off without a name or, with handover on, without a valid address (`aria-invalid`).

## Comparison with the original

Dark and light at 1440 × 900: mean grey difference 0.17 and 0.15. Tone, length and the handover switch were compared as frame sequences in dark and light: one fill slides under the chosen option (380ms) and the test chat's reply fades in again. The greetings and the nine test-chat replies match the original's text; an empty name falls back to "the <brand> assistant" as in the original.

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view through the shared frame in onboarding-website.

## Open points

- The invalid-address styling (a red hairline) is ours; the original's wasn't seen.
