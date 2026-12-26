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
  - Opacity takes 160ms ease; transform takes 280ms in and 240ms out with `cubic-bezier(0.22, 1, 0.36, 1)` (read from the original's running transitions).
- **Decisions:** the removed side collapses its font size, padding and margin over 460ms `cubic-bezier(0.22, 1, 0.36, 1)` and fades over 300ms ease. The highlight tint goes to 22% and fades over 360ms ease.
- **Footer:**
  - The row that hides fades and blurs (2px) over 260ms ease and drops 4px over 420ms. The row that appears waits 80ms, then fades and unblurs over 320ms and rises over 460ms. The check draws over 420ms after 220ms. Bar buttons fade to 40% over 160ms.
  - The server render shows the tools row (every change counts as pending before mount), so "All changes reviewed" no longer flashes on load.
  - Buttons in the hidden tools row, and Undo with nothing to undo, are disabled and shown at 40% opacity.
- **Icons:**
  - Chevrons are now 18px lucide icons, so the glyph matches the original's larger, lighter chevrons.
  - The popover's check is 12.75px and its x is 14px, both centred in a 16px slot.
  - The sparkle's large star is redrawn larger (8.5px) and moved down to match.
- **Demo timing:** each change is shown for 1.2s and the next comes 450ms after a decision. The finished state holds 3.26s, then the text resets and the first change returns 0.9s later. One loop takes about 10.3s, the same as the original.
- **Numbers and tokens:** words split at punctuation as the original does, so "$4.2M" → "$4.3M" marks only "2M" → "3M", and "stayed flat at 2.1%" → "fell to 1.8%" marks "stayed flat at 2." → "fell to ", keeps the "1" and inserts ".8". The diff is walked back from the end and a tie takes the insertion; spaces move out of a change only when both sides share them. Checked against the original's Agent Run draft (all nine changes, same text in each mark) and the stand-alone preview (same four changes).
- **Narrow cards:** below a 400px card the count's word is visually hidden; below 360px the chevrons go and the body and bar padding drop to 14px (bottom 16px), as on the original.
- **Focus ring:** a change shows a 2px ring 2px out in the original's blue (#4d8dff at 80% in dark, #0060e2 at 70% in light).

Narrow widths (390, 600, 640, 700, 768 and 1024px viewports) compared with the original: up to 860px (the stage's tablet tier; the original's ends at 760px) the preview is 500px tall with the card 70px below its padding; a scan found no content running past the preview.

Screens can set `--idf-text-size`, `--idf-text-leading`, `--idf-action-size` and `--idf-button-height` (13px, 22px, 13px, 28px) on the component: Agent Run uses 12.5px / 21px / 12.5px / 26px, as the original's run panel does. Decisions in the Agent Run draft were compared with paused frames (0–800 ms after Y, dark and light): the collapse and reflow match; while the text reflows, the popover can sit one frame ahead of the original's. The stand-alone original is 13px, checked at 390 and 1440.

## Open points

- The Lucide chevrons, check and x can be a hair heavier than the original's, and the left chevron sits about 1 px to the right.
- Owner decision: the original may move to the next change on its own after a decision (~446 ms); ours leaves that to the demo.
- Not compared with the original: hover and focus-visible styles, touch sizing, reduced motion and the undo flow by hand.
