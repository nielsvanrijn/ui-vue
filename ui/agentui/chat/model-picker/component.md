# Model Picker

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched at 10 fps and 30 fps; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Model Picker now looks frame-identical to the original in dark mode, and the light-mode static pair matches too.

- **Dark mode:** the final average diff is **0.14** over 150 matched frames at 10 fps (max 1.17). At 30 fps over the component column it is 0.32.
- **Light mode:** the static pair differs by **0.13**.
- **Above about 0.6:** only single in-between frames, where the menu is opening or closing or extended thinking is expanding, and the two recordings caught different moments.

`pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/chat/model-picker/`):

- **Colours:** the original uses translucent white/black text and lines, not our zinc tokens. I added component-scoped variables with light and dark values:
  - text: 0.9 / 0.88
  - names: #fff / #000
  - descriptions: 0.62 / 0.61
  - labels: 0.46 / 0.45
  - lines: 0.08 / 0.06
  - blue accent: `#4fb0fe` (light `rgb(0 96 226 / .765)`)
  - bar segments: 0.08 off and 0.24 on (0.06 and 0.2 in light)
  - menu surface: `#1c1c1e` / white
- **Trigger:** now 28px tall with 6px padding and corners, a 4% tint and an 18px glyph.
  - The lightbulb used to have a fixed width. It now unfolds through a collapsing grid column.
  - The chevron is 14px at 50% opacity and turns 180° when the menu is open.
- **Menu:**
  - It is 320px wide, sits 6px below the trigger, and has 10px corners, a 0.5px ring and a soft drop shadow.
  - The inner padding is 4px, the header row is 28px with column labels centred, and rows are 48px with 6px × 8px padding and a 10px gap.
  - The bar columns are 3 × 40px with 5 segments of 6.4 × 4px.
  - "Varies" is centred.
- **Hover:** the hovered row gets an 8% tint and the other rows drop to 55% opacity, where they used to switch text colour. The check mark is 12px in a 16px box.
- **Settings:**
  - Each setting is now one full-width 32px button with role `switch`.
  - The switch is 26 × 16px with 5px corners and a 12px knob with 3.5px corners. It used to be a pill.
  - The icon brightens when its setting is on.
  - The effort row is indented 38px and has a highlight that slides under the chosen option, with 0.5px rings on the options.
- **Footer:** now 36px with 6 / 8 / 6 / 12px padding.
  - The tilde and the " · " separator (fainter) are styled like the original.
  - Prices show as whole dollars, also while they roll.
  - The key hints are 20px tall with 0.5px rings and a 2px gap.
- **Motion:**
  - The menu fades and scales from 0.96 with a 4px drop: opacity over 200ms, transform over 320ms.
  - It now stays mounted and is hidden with `visibility`. Re-mounting it used to restart the bar animation on every open.
  - When a row lights up, its blue segments pulse (scaleY to 1.6 and back), staggered by 70ms per column and 45ms per segment.
  - The trigger name crossfades with a 2px blur.
  - The hovered row stays lit while the menu closes and falls back to the chosen model once it has faded out.
  - Effort unfolds over 420ms, and its opacity fades in from 100ms on.
- **Demo:**
  - The composer card is now 360px with the original's padding, surface, ring, "Ask anything…" hint and a 28px send button.
  - The tour follows the original's loop of about 13.9s: open, point at Opus, then Haiku, then Opus, thinking on, High, Opus picked, reset, open again. The step times are measured from the original.
  - The Auto glyph is a filled sparkle through the icon slot.
- **Bug fix:** arrow-key navigation in the list was not wired up. It now is.

## Open points

- The original's own icons are drawn on a 14-unit grid. We use Lucide (lightbulb, globe, check, arrow-up, sparkle), so the lightbulb's base and the stroke weights differ slightly when zoomed in.
- The Auto glyph is filled by rewriting the Lucide SVG in the demo (`customize`). Other icons passed as `icon` keep their outline.
- The pulse curve is a keyframe fitted to sampled transforms. The original's exact easing is a guess.
- Trigger hover, row-hover and setting-hover tints were not visible in the demo, so they are guesses (8% / 6%).
- Touch sizes (`pointer: coarse`) and the narrow-screen layout were not compared.
