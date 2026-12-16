# Stepper Form

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; static screenshot pairs of every step (workspace, team with and without an invalid chip, plan, review, submitting, success) in dark and light mode; computed styles and transition curves sampled from both live pages. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Stepper Form now looks frame-identical to the original in dark mode. The final average diff over 150 matched frames is **0.03** (max 0.06). The original's demo types "Northwind Studio" once and then holds still, so the recording mostly covers step 1. The static pairs of the other steps, cropped to the card, come out between 0.02 and 0.6 in both modes. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Demo:**
  - **Typing intro:** the original starts with empty fields and types "Northwind Studio" at about 75 ms a character, with the slug following along. Ours started filled in. The demo now types the name once, through `setValues`, which `StepperForm` now exposes. Typing stops as soon as the user edits a field, and "Start over" types the name again.
  - **Copy:** the teammates row reads "1 invite" / "2 invites" instead of "1 person". The success line adds "N invite(s) is/are on the way." when there are invites.
  - **Submit time:** the fake submit now takes 1.1 s instead of 1.2 s.
- **Dark colours:**
  - Fields are filled with the card colour (`#1c1c1e`) instead of a darker tint.
  - The error red is `rgb(255, 107, 95)`.
  - The primary button is white at 90% with `#111113` text.
  - The selected plan, its ring and the "Popular" badge use the original's own blue tint (`rgb(77, 141, 255)` at 9%, 50% and 14%). In light mode the badge background is now 8% blue instead of a colour-mix.
- **Step list:**
  - Step numbers use tabular figures, so "1" sits where the original puts it.
  - The check icon is drawn with the original's path and a 2.4 stroke.
  - The Back chevron has a 1.65 stroke.
- **Plan cards:**
  - **Header:** it is now a wrapping row (title at least 72px, then badge, then radio). With a badge, the radio drops to the second line next to the badge, as in the original. It used to stay centred.
  - **Spacing:** the description has 2px more space above it, so the cards are 118px tall.
- **Email chips:** the remove button is 18px with a 12px X in the icon grey, so chips are 2px wider.
- **Invalid fields:** the red ring is now 0.5px plus a faint red drop shadow, instead of a 1px ring.
- **Review rows:** the Edit buttons sit 1px lower.
- **Footer:** the divider moved onto the collapsing wrapper. The success card is now 1px taller, like the original's, whose folded footer also leaves a 1px line.
- **Submitting:** the primary button fades to 70% while busy. 35% is still used for steps that are not valid yet, as in the original.
- **Focus:** on each step change, the step heading now takes focus, as in the original. Before, the first field or the selected plan did, which showed a focus ring on the plan card.
- **Motion:** the incoming step now slides and fades in on one 350ms ease-out curve, and the outgoing one on a 270ms curve. Before, both used 360ms for the slide and 260ms ease for the fade. The original's leaving pane fades noticeably faster, and its height glide already matched.

## Open points

- **Short recording:** the original's demo only plays the typing intro. Other steps were compared from static pairs and sampled transition values, not from a full recording.
- **Remaining static gaps:** the leftover diffs on steps 2–3 come mostly from the docs page, where the stage behind the card is shorter and darker below it. That is outside this folder.
- **Not checked:** hover states, the touch (coarse pointer) sizes, the narrow container layout (under 420px) and an error thrown from `onComplete`.
- **Spinner:** the "Creating…" spinner is `i-lucide-loader-circle`. The original's spinner looks very close but was not measured exactly.
- **Long plan titles:** with the 72px minimum title width, a long title plus a badge may push the radio to the second line earlier than the original does.
