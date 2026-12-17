# Flow Builder

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions at the same 804 × 550 box, split into frames at 10 fps and matched; a light-mode screenshot pair (idle and finished). Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Flow Builder now matches the original frame for frame in dark mode. The light-mode pairs match as well: 0.94 idle and 1.16 finished, where most of the gap is the run times (0.6 s against 0.7 s). Final average diff over 149 matched frames is **0.65**, with a median of 0.29. All still frames sit at 0.3–0.4. The 14 frames above 1.5 all fall in the first ~200 ms after a step starts: the light flash and the fast canvas scroll change a lot within one 100 ms frame, so the two recordings catch different moments. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/flow-builder/`):

- **Layout:**
  - The path labels sat 1px high, and the first link in a path was 40px tall instead of 36px. Every step below the fork ended up 3px low.
  - While a test runs, the open ends now shrink to just their dot (16px, no line), as in the original. Before, the canvas was 24px taller during the run, so the last scroll went 12px too far.
- **Canvas follow:** ours centred every running step. The original only scrolls once a step reaches the faded edge, and then brings it to rest 56px above the bottom. I copied that rule, including the native smooth scroll, which now has the same profile frame for frame.
- **Run start:** ours had a persistent blue floor gradient that breathed. The original flashes instead:
  - A bright, pale-blue light sits at the top of the card for about 300ms, then fades out over about 650ms while stretching downward (to 1.08 × 2).
  - I rebuilt it from three blurred radial gradients (broad light, white core, dark pocket) with the measured opacity curve.
- **Agent mark:**
  - While working, all nine squares now light up and a diagonal wave runs across them (1 → 0.2, period 1.2s, 125ms per diagonal). Before, only the lit squares dimmed.
  - The colour is now 85% alpha.
  - A new `mark` field on a step sets its pattern; the demo gives Research the original's `111010101`.
- **Status tag:**
  - It now pops in over 350ms: opacity 0→1, scale 0.85→1, blur 1px→0. Before, it used an overshoot bounce.
  - The spinner is a 10px ring with one bright quarter (0.7s per turn) instead of a dashed SVG circle.
  - The check is thinner, at 11px.
- **Icons:**
  - Step icons are the original's Hugeicons: `note-01` (signup form), `git-branch`, `slack`, `database`, `mail-01`, `clock-01`, `globe-02` (HTTP request). The run button, plus buttons and the passed tick use `play`, `plus-sign` and `tick-02`, no longer inline copies, and the 1.5 stroke override is gone.
  - Menu icons the original never showed (webhook, schedule, message, user, task, flash) use matching Hugeicons too.
  - The Stop square is drawn at the original's size.
- **Skipped path:** ours faded the whole lane to 60%. The original:
  - fades only what sits below the connector, to 50%;
  - keeps the fork's connector at full strength;
  - draws skipped steps and their icon tiles as outlines, with no fill and a 1px inner ring.
- **Header and footer:**
  - The Run test / Stop button now fades its background over 160ms, while its text colour switches at once.
  - The footer line fades in over 240ms whenever it changes, instead of popping its pill.
  - The + buttons now show and hide instantly, so they briefly appear between steps as in the original.
- **Tokens:** muted text is now 46% white and the meter track 7% white, matching the original's dark values.
- **Demo sequence:** step times are now 620 / 1700 / 620 / 620 / 1000 / 620 ms, with a 120ms pause between one step passing and the next starting, as measured on the original. It runs once and stays on "Passed".

## Open points

- The flash is a lookalike built from blurred gradients, not the original's shape. Mid-flash frames are close but still differ in where the bright and dark patches sit, most visibly around 0.3s in.
- The original's step note line is 16.3px tall, which puts the meter 0.3px higher. Ours uses 16px. This sub-pixel offset accounts for part of the ~0.3 diff on still frames.
- The light-mode flash colours are a guess: the light pair only covers the idle and finished states.
- The original shows a delete button on hover and an Undo button after a change (Hugeicons `delete-02`, `undo-02`); ours only removes and undoes from the keyboard.
- The webhook, schedule, message, user, task and flash icons were not seen on the original.
- Not checked: the + menu, keyboard reordering, the empty state and its Add a trigger menu, the narrow layout below 480px, or the entrance animation on first load (our recording starts after it).
