# Integration Picker

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; static pairs for the "off" state (Figma picked) and light mode. Diffs are mean grey difference on a 0–255 scale over the card.

## Comparison report

In dark mode Integration Picker now looks frame-identical to the original. The average diff over 151 matched frames is **0.08** (max 0.12); the screencast compression hides some sub-pixel detail. Static full-resolution pairs give 0.22 for dark (mostly the pulse ring in a different phase), 0.04 for the off state and 0.07 for light. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Card:** ours had a 1px `#2e2e30` ring, 12px corners and zinc tokens. It now has 10px corners, a 0.5px white/10% ring with a small drop shadow, and a `#1c1c1e` background. Text colours are alpha whites like the original's (90 / 62 / 46%), set as component-scoped variables with light values (black at 88 / 61 / 45%).
- **Header:** height went from 47 to 48px, with 10px left and 12px right padding and a 6px gap. The back button is 28px with a thinner custom chevron. The chip has 5px corners and a translucent fill. The ⌘/ key has a 0.5px inset ring and 5px padding. The placeholder is now 30% white.
- **List:**
  - The column is 42.5% wide with 0 4px 4px padding.
  - Group labels have 10/8/4px padding.
  - Rows have 6px corners. The `b`/`small` text has the original's colours.
  - The active row is now one highlight that slides between rows (90ms), instead of a background on each row. Hover is a 4% fill.
- **Logos:**
  - Small tiles have 13px glyphs and the original's hairline shadows.
  - Plain tiles are `#2a2a2d` in dark and white in light.
  - Vercel uses a new `inverted` option: a light tile in dark mode and a black tile in light mode.
  - Large tiles have 20px glyphs and a deeper two-step shadow.
- **Connection scene:**
  - **Background:** 8px corners with a 2% fill.
  - **Rings:** three rings (90 / 146 / 202px) as 0.5px inset strokes replace our two SVG circles.
  - **Pulse:** now 2.8s, scaling from 0.9 to 2.6 while fading from 50% opacity.
  - **App mark:** a filled two-square mark (18px) replaces the outlined lucide icon.
  - **Arrows:** a thinner custom ⇄ glyph in a 28px box, with a 16px gap. Turning a connection on turns them 180° (500ms) and makes them blue. Off, they are 30% white.
- **Details:**
  - **Spacing:** 12/16/16px padding. The title and domain line share a 40px block, the description has an 8px top margin and the feature list has 10px above and 16px below.
  - **Feature list:** 2px row gap, with 16px checks drawn at 1px stroke.
  - **Switch:** a 6px-radius track, 14% white when off, with a square-ish 4px-radius thumb on `::after` (260ms).
  - **Badge:** 5px corners in the original's greens.
  - **Explore button:** 6px corners, 0 6px 0 10px padding, 4px gap and a thin chevron.
- **Motion:**
  - When you pick an integration, the large logo comes in over 420ms: blur, a 6px rise and a 0.92 scale.
  - The text block fades up 4px over 360ms.
  - The Connected badge fades in over 260ms.
- **Footer:** 12px gap, a 6px dot, tabular numbers, and keys as text glyphs (↑ ↓ ↵) in 20px boxes with 2px gaps. The labels have the original's 4/8px margins.
- **Demo:** the card is centred in a full-width grid without vertical padding, like the original's stage.

## Open points

- The light-mode hover fill, switch "off" track and arrow colour (3%, 12% and 30% black) are guesses; only their dark values and the light "on" state were measured.
- The hover and pressed states of the back and Explore buttons were not compared.
- The narrow layouts (container queries under 560px and 400px) are our own; the original was only checked at 660px.
- The check, chevron and arrow glyphs are hand-drawn 1px-stroke paths sized to match; at 3× zoom the checks are still marginally larger than the original's.
