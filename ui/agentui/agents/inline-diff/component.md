# Inline Diff

Comparison with the original, our own build from the public docs and the live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched (ours at 30 fps so transitions have candidates), plus a light-mode recording pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Inline Diff now looks frame-identical to the original in dark mode, and the light-mode pair matches too. The final average diff over 150 matched frames is **0.29** (max 3.3). Static frames score 0.13–0.2. The only frames above ~1 are caught mid-transition: a change collapsing after a decision, or the text growing back on reset, where the two recordings caught different moments. The light-mode average is 0.39. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/inline-diff/`):

- **Scale:** the original is a 452px card shown at 115% zoom, so it fills 520px. Ours was a 520px card built with the sizes already multiplied up, so the text wrapped differently.
  - The component now uses the original's base sizes: 16px body padding (18 at the bottom), an 8/8/8/16 bar, 28px buttons, 16px icons, a 20px count chip and 16px key hints.
  - The demo shows the card at `zoom: 1.15`, 96px from the top of a 350px stage.
- **Popover placement:** placement now divides client rects by the card's zoom factor, so it stays correct under CSS zoom or scale. The popover sits 6px above the change, or 6px below when it would come within 8px of the card top. It is positioned with left/top, and the transform is kept for the animation.
- **Popover motion:**
  - It no longer jumps straight to the next change on a decision. It hides, and the demo highlights the next change 450ms later.
  - Hidden, it is scaled to 0.96 and offset 4px. The offset is upward when it sits below the change and downward when above, and it keeps the last placement's offset, as the original does.
  - Opacity takes 140ms ease-out and transform 230ms with a quart ease-out.
- **Decisions:** the removed side now collapses its font size over 330ms with a cubic ease-out. The highlight tint goes to 22% (it was 21%) and fades over 350ms ease.
- **Footer:**
  - The tools row and the "All changes reviewed" row both drop 4px when hidden and cross-fade over 210ms ease-out. The row that appears waits 100ms.
  - Buttons in the hidden tools row, and Undo with nothing to undo, are disabled and shown at 40% opacity.
- **Icons:**
  - Chevrons are now 18px lucide icons, so the glyph matches the original's larger, lighter chevrons.
  - The popover's check is 12.75px and its x is 14px, both centred in a 16px slot.
  - The sparkle's large star is redrawn larger (8.5px) and moved down to match.
- **Demo timing:** each change is shown for 1.2s and the next comes 450ms after a decision. The finished state holds 3.26s, then the text resets and the first change returns 0.9s later. One loop takes about 10.3s, the same as the original.

## Open points

- Lucide icons render as CSS masks with a fixed stroke width. The chevrons, check and x match the original's size, but their strokes can be a hair heavier. The left chevron lands about 1 screen px to the right of the original's.
- Easing curves are fitted from sampled computed styles, not known values, so mid-transition frames differ slightly. The worst case is a collapsing change, where the original's box stays wider while its text has already faded.
- The original may move to the next change by itself after a decision (the gap was a constant ~446ms). Ours leaves that to the demo. With keyboard focus, ours still moves focus to the next change.
- Not checked: hover and focus-visible styles, touch (coarse pointer) sizing, the reduced-motion path, and the undo flow driven by hand.
- On the docs page the stage is 882px wide against the original's 804px. The card is centred, so only empty stage differs.
