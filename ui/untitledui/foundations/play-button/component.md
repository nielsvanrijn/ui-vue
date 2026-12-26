# Play button

Comparison with the original, an MIT port of `components/foundations/play-button-icon.tsx` from the Untitled UI React repo.
Method: computed styles of the button on untitledui.com/react/components/video-players (dark and light) against ours, and screenshots of both at 1440 and 390.

## Comparison report

The tint, blur and glyph match: `rgb(12 14 18 / .3)` in dark, white / .3 in light, `blur(8px)`, and a 20px glyph in white.

- **Tint:** their `alpha-white` turns near-black in dark mode, so the ring is light on light pages and dark on dark ones. It goes to 50% on hover of the button or of a `.group` ancestor, as in the original.
- **React → Vue:** `isPlaying` is the `playing` prop. The play and pause glyphs are the original's own paths (they are part of the MIT component, not the icon package).
- **Demo:** a button that toggles play/pause over a stand-in video frame. The original shows a stock photo, which is not shipped here.

## Open points

- The live video-player preview uses a variant of this button (64px, 40% on hover). This port follows the open-source component, which is 80px and goes to 50% on hover.
- Like the original, it is a plain `div`: wrap it in a `button` with a label (as the demo does) when it should be focusable.
