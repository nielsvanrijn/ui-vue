# iPhone mockup

Comparison with the original, an MIT port of `components/shared-assets/iphone-mockup.tsx` from the Untitled UI React repo.
Method: the original has no free preview page, so the port was checked against its source and by screenshots of ours at 1440 and 390 in dark and light.

## Comparison report

- **Frame:** the frame, buttons, island, camera, status bar (time, signal, wifi, battery) and home indicator keep the original's paths and colours. They were converted from the source by script.
- **Screen:** the original stretches a 750 × 1624 image through an SVG `pattern`. Here an `image` fills the same rect with `preserveAspectRatio="none"`, which looks the same with less markup. `imageDark` replaces `image` in dark mode, as in the original.
- **Theme:** with `theme` unset, the status-bar ink and screen fill follow the colour mode (black on white, white on black). `light` and `dark` fix them.
- **React → Vue:** `image`, `imageDark` and `theme` props. The clip id comes from `useId`, which also fixes the original's shared `status-bar-box` id.
- **Demo:** a placeholder app screen built as an inline SVG, with a light and a dark version. The original's screenshots are not shipped.

## Open points

- No live reference to diff against.
