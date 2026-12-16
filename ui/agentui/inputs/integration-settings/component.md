# Integration Settings

Comparison with the original, our own build from the public docs and the live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched, plus a screenshot pair of each interaction state (typing, invalid address, new key, time zone picker, search, switch off) in dark and light mode. Diffs are the mean grey difference on a 0–255 scale, measured over the card.

## Comparison report

Integration Settings now looks frame-identical to the original in dark mode, and the light-mode pairs match too.

- **Recording:** the original's demo is static, so all 131 matched frames show the same state. The average diff is **1.46** (max 1.46).
- **Where that diff comes from:** almost all of it is a sub-pixel vertical offset. The docs page places the original's card at y ≈ .58 px and ours on a whole pixel. Shifting ours by the same .58 px brings the card diff down to **0.33**, which is antialiasing only.
- **Interaction states (card only):**
  - Typing / invalid address: 0.06 / 0.18 in dark, 0.08 / 0.2 in light
  - New key: about 1.0
  - Picker, search and switch-off: about 1.2–1.6, mostly from the page centring the card differently (see Open points)
- `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/inputs/integration-settings/`):

- **Scale and frame:**
  - The original renders a 500px card at zoom 1.12. The card is now 500px wide, and the demo passes the same zoom.
  - Card corners went from 12 to 10px.
  - The ring is now a 0.5px hairline with a small drop shadow. The tile, fields and buttons use the same raised shadow.
- **Colours:** ours used solid greys. The original uses translucent white or black over `#1c1c1e` / `#fff`:
  - text: .9 / .88
  - muted: .62
  - hint: .46
  - `https://` and placeholders: .3
  - icons: .5
  - dividers: .08 / .06

  I rebuilt the palette as component-scoped variables with light and dark values. I also matched these colours:
  - switch blue: `#4fb0fe` in dark, `rgb(0 96 226 / .765)` in light
  - success green: `#5fc88a` / `#1e8a4f`
  - error red: `#ff6b5f` / `#f04438`
  - Save button
  - picker surface: `#232326`
- **Header:**
  - Padding went from 18 to 16px.
  - The logo tile is 40px with 8px corners, filled with the card colour.
  - The count chip has 5px corners.
  - The switch is now 28×16 with a 12px thumb and the original's 220/280ms timing.
  - The logo is `i-simple-icons-shopify` in Shopify green, not the two-tone `i-logos-shopify`.
- **Sections:**
  - Padding is now 14px 16px 16px.
  - Labels have a 6px gap below them.
  - Fields are 32px tall with 0 8px 0 10px padding.
  - The address field keeps a 2px gap after `https://`.
  - Hints sit 6px below their field.
  - The "Generate" button has a faint fill with a 0.5px inset line.
  - Focus now lightens the field's hairline instead of drawing a blue glow.
- **Icons:** the original draws its own 1.2px icons on a 16px grid. Ours use Lucide in SVG mode with a stroke of 1.8, which gives the same width.
  - The key is the original's solid shape: a filled `i-lucide-key-round` with its hole punched out.
  - The icons in the key row are scaled to 80%.
  - The copy icon is mirrored so the front sheet sits on the left, like the original.
- **New key:**
  - The row is 36px tall with a green tint.
  - The key is 12px monospace.
  - Eye and copy buttons are 28px.
  - Regenerate uses the raised button style.
  - Without `onGenerateKey`, the demo key now appears at once, like the original, with no 600ms "Generating…" step.
- **Invalid address:** the field gets a red tint with a 0.5px red inset line.
- **Save row:**
  - The row's divider now stays visible as a 1px bottom line while the row is closed, like the original.
  - Padding is 10px 12px 10px 16px.
  - The buttons are 28px tall with 10px padding and a 6px gap.
  - Save has a 56px minimum width.
  - The fold takes 360ms.
- **Body fold:** switching off now fades while it folds (420ms rows, 260ms opacity). It used to only fold in 320ms.
- **Time zone picker:**
  - The picker is now full field width, 6px below the field, with 4px padding and 10px corners.
  - The search row is 32px tall with a divider under it.
  - The list is 200px tall, with 32px options that have 6px corners and a 1px gap.
  - A blue check marks the selected zone.
  - Like the original, there is no highlight until the pointer or arrow keys move it.
  - The zone list now matches the original's: Amsterdam and Warsaw are added, and Sydney is +10:00.

## Open points

- **Vertical position:** the original's stage centres the card vertically in a fixed-height box. When the card grows or shrinks (new key, switch off), it moves up or down, and the picker is clipped by the stage edge. Ours stays top-aligned and the picker overflows freely. Both are docs-page behaviour outside this folder.
- **Sub-pixel offset:** the docs page snaps our card to whole pixels, while the original sits at ≈ .58 px. That offset is most of the remaining static diff.
- **Eye-off icon:** Lucide's eye-off has more detail than the original's plain ellipse with a slash. The copy icon is close but not exact.
- **Not checked frame by frame:**
  - hover states of the buttons, Generate and icon buttons (the hover colours are guesses)
  - the focus ring of the time zone button when reached by keyboard
  - the copied tick
  - an async `onGenerateKey` ("Generating…") state
- **Fold motion:** compared only on a coarse screenshot loop (about 30 fps), not frame by frame.
