# Onboarding / Website

First step of an assistant setup flow: the company's website, docs and help center as chips. Beside the step a decorative dashboard glides to its Knowledge table, where each domain lands as a row (Queued while typed, Learning once added). Our own build from the public docs and the rendered live page.

This folder also holds the pieces the other onboarding steps import (`../onboarding-website/…`):

- `OnboardingFrame.vue`: the full-page frame (logo, Back, account and Log out on top; step dashes, title, subtitle and a slot in the left half; the dashboard on the right; footer). It defines the `--ob-*` colours for light and dark.
- `OnboardingDashboard.vue`: the decorative app picture (`aria-hidden`). Takes a `DashboardState`: `focus` (`top`, `agent`, `table`, `chat`), `brand`, `name`, `greeting`, `aliases`, `sources`, `reply`, `handoverTo`, `live`; anything left out stays a skeleton.
- `ChipField.vue`: the glowing field with chips, used by Website and Brand.
- `AgentMark.vue`: the 3 × 3 dot mark.
- `onboarding.ts`: types, domain clean-up and validation, brand from domain, greetings and the test chat's replies per tone and length.

## Props

| Prop | Default | |
| --- | --- | --- |
| `defaultDomains` | `[]` | Domains already known; cleaned (no `https://`, `www.`, paths) |
| `email` | `'alex@northwind.com'` | Signed-in account, top right |
| `product` | `'Lumen'` | Logo label (its first letter is the tile; slot `logo` replaces it) and footer |
| `layout` | | `'inset'` or `'flat'` dashboard body |
| `autoFocus` | `false` | Focus the field on open |
| `step` / `steps` | `1` / `4` | Dashes under the top |
| `autoType` | | Types this once on load, then adds it; stops when someone types |
| `onBack` | | Shows Back in the top bar |

Emits `continue(domains)` and `logout`.

## Keyboard and accessibility

One form. Enter, comma or space adds the text as a chip; Enter on the empty field continues (with no chip it explains why). Backspace in the empty field takes the last chip back into the field. Invalid or duplicate domains set `aria-invalid` and are explained in a polite live hint. Each chip has a remove button. The dashboard is `aria-hidden`; motion stops with `prefers-reduced-motion`.

## Comparison with the original

Checked at 1440 × 900 in dark and light against the original's full-screen page after its auto-type demo: mean grey difference 0.76 (dark) and 0.71 (light) on 0–255. The window lands at the same offset (−692px), with the same mask, card sizes, table, chat and glow. Interactions checked: typing shows a Queued row, Enter/comma add, invalid input and Backspace behave as in the original. Motion was compared as frame sequences in dark and light: the glide starts 0.7s after load, typing 1s after load at 70–120ms a key and adds the chip 0.7s after the last key, the sheen sweeps every 3.2s, and text fades in with the original's blur, offset and scale. Before a name exists the card's mark shows the pattern's gaps, its bubble is empty and the chat's mark pulses.

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view; at 900px and below the dashboard preview is hidden and Log out moves to the right, and up to 1280px the preview's sidebar folds to an icon rail.

## Open points

- The logo is a letter tile; the original shows its own mark (deliberate).
- The light glow strength is a guess.
