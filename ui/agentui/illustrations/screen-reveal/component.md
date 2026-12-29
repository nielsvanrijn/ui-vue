# Screen Reveal

An app screen that plays itself in like a product film: in close on the logo, its menu and cards arriving on cue, then a pull back to the whole screen. Own build from the original's public docs and its rendered page (tier pro).

## API

- Props: `focus`, `zoom` (1.75), `duration` (2800), `trigger` (`view` or `mount`), `replayKey`. Event `done` for `onDone`; the default slot is the screen.
- Mark parts of the screen with `data-reveal`: `rail`, `title`, `rise` or `after`. They are read when the film starts, in document order. With many parts they follow each other closer, so the last one lands before the film ends.
- Everything runs on the Web Animations API and is cancelled at the end, so no transform, filter or clip stays on the screen.
- `view` starts once a third of the frame shows, or a third of the window for a taller frame.
- Reduced motion shows the screen as it is and emits `done` at once, also when it is switched on during the film. Without scripts the screen just shows.
- In RTL, `rail` and `title` come from the right.

## Compared with the original

The original's film was sampled per frame (camera scale, blur and opacity, and every part's offset, blur and clip) and its frames set next to ours at 1280 in light; the end state also in dark and at 390 in dark. Timing, offsets, blur and the rail's overshoot follow those samples.

Differs:

- The original's page plays an extra beat: its screen starts with an open menu that folds halfway, and the camera starts closer (about 2.25). The docs describe one move from `zoom`, which is what we play.
- The original's page moves the whole window. Ours keeps the frame still, as the docs say; the demo's window has room around it inside the frame.
- The demo's screens are our own, made from our components. "Play again" is ours; the original's page has a reload button around the preview.

## Open points

- The docs give no timings per part, so those come from the samples and are approximations.
