# Agent Team

A prompt types itself into a pill and is sent. A pink-to-violet glow blooms behind it, dashed lines draw down, and three agents pop in one after another with their role and up to two tool logos. Then the scene starts over. It is laid out on a 600 × 400 grid in container units, so it scales with its width.

- **Props:**
  - `prompt` (the typed text)
  - `members` (exactly three `{ role, avatar, tools? }`)
  - `label` (built from the prompt and the roles by default)
- **Tools:** `linkedin`, `hubspot`, `slack`, `gmail` and `salesforce` map to `i-logos-*` / `i-simple-icons-hubspot`. Any other string is used as an Iconify name.
- **Emits / slots:** none.
- **Accessibility:** one `role="img"`; everything inside is hidden.
- **Motion:** timers start in `onMounted` and stop on unmount. A new `prompt` restarts the loop. With `prefers-reduced-motion` it shows the finished team and stays still.

## Check against the original

Ported from the original's MIT source. Compared as a frame sequence through a whole loop in dark and light, plus a log of the phase and typed length over two loops: the timings match to the millisecond. Layout, pills, the dot pop, the dashed lines and the glow match.

## Differences

- The tool marks are the installed Iconify logos, sized to the original's insets, instead of inline SVGs.
- The demo uses the repo's own portraits.

## Open points

None.
