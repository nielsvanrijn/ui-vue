# Repo Map

Compared with the original, which we built ourselves from the public docs and the live demo.
Method: a 15 s recording of both versions in dark mode, split into frames and matched frame by frame, plus settled screenshot pairs in dark and light mode. Diffs are the mean grey difference on a 0–255 scale.

## Comparison report

In dark mode the Repo Map now looks frame-identical to the original. The light-mode pair matches too.

- **Video:** the final average diff over 150 matched frames is **0.15** (max 0.49).
- **Settled screenshots:** the pairs diff **0.03–0.04** in dark mode and **0.05** in light mode.
- **Worst frames:** they all fall on the 1.5 s beat changes, while marks are moving and fills are growing. There the two recordings caught different moments.
- **Typecheck:** `pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Demo sequence:**
  - **Loop:** it now matches the original's 8 beats. The agents start by reading (auth and tests), and the UI agent starts editing LoginForm. The map starts with no changes.
  - **Timing:** each beat lasts 1.5 s. The last beat holds for 3.6 s, then everything resets.
  - **Edits:** each beat's edit counts now match the original's numbers, and Header and route get their own counts.
- **Layout:**
  - **Gaps:** the gaps between groups and files are now whole pixels (2 px outer, 1 px group inset, 2 px inner, 21 px group head).
  - **Positioning:** tiles, groups and marks are placed with transforms, and marks snap to whole pixels.
- **Labels:**
  - **Position and clipping:** they sit at a fixed spot with a soft right-edge mask instead of an ellipsis.
  - **Fading:** they fade instead of popping. A new status fades in.
  - **Lines under a mark:** the original hides any label line that an agent's mark would cover, as on route.ts, Header, utils.ts and package.json. Ours does the same now.
- **Header:**
  - **Folder icon:** it has the original's blue at reduced alpha and a 0.5 px side margin.
  - **Branch chip:** the icon is dimmer.
  - **Conflict pill:** it has 7 px padding.
  - **Agent buttons:** the right padding is 5 px. The count badge has 5 px padding and no extra margin, which fixes a 1 px shift.
- **Colours:**
  - **Tint and edge:** there are now separate tint and edge strengths, and dark mode uses the same percentages as light mode.
  - **Text:** muted text is 0.62, and the "N lines" text is 0.6.
  - **Group fill:** it is 2.4 % white.
  - **Warn colours:** they are retuned.
  - **Mark background:** it is `#2a2a2e`, tinted 18 % in dark mode and 12 % in light mode, with a 40 % tone ring.
- **Read state:**
  - **Outline:** the dashed outline is 45 % alpha, inset 2 px.
  - **Outline colour:** on a file that was already changed, the outline takes that file's own tint, not the reader's colour. For example, the Test agent reading LoginForm draws a blue outline.
- **Motion:**
  - **Fill:** it now grows upwards with a clip-path over 0.9 s.
  - **Sheen:** it is narrower and slower (2.8 s).
  - **Conflict:** the tile itself blinks, with its background pulsing in the warn colour.
  - **Marks:** they glide in 0.56 s.
  - **Agent glyph:** only its own squares twinkle (fully on, dipping to 0.2) in a faster diagonal wave.

## Open points

- **Icon stroke:** the folder and branch icons are now the original's Hugeicons (`folder-01`, `git-branch`). The original draws them at 1.8 and its folder is an older version of the glyph, so ours are a little thinner.
- **Beat changes:** the remaining diff is all in these frames. The exact easing of the label fade and of the marks' glide is inferred from sampled frames, not measured.
- **Thresholds:** the rule for hiding a label line under a mark (mark top = tile height − 26 px) is inferred from which tiles the original hid. It fits every case in the demo but is unverified for other sizes.
- **Not checked:** the hover card, keyboard focus, watching one agent (faded tiles) and the narrow container layout were not compared frame by frame.
