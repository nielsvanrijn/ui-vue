# Comments Panel

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode capture of both demos, split into frames and matched (the original is static, so a screenshot loop was used), plus screenshot pairs of every interaction state in dark and light mode. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Comments Panel now matches the original frame for frame in dark mode. The light-mode static pair matches too. Final average diff over 75 matched dark frames is **0.50**, and the light pair is also 0.50. Almost all of that comes from the avatar photos: with the four avatar spots masked out, the dark diff is **0.02**. Across 21 interaction states (hover, Run edit → Running → Edit applied, sort menu, Edits and Questions filters, typing and sending), the average is 0.55 and the maximum 0.58. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/chat/comments-panel/`):

- **Colours:** ours used the zinc tokens. The original uses its own alpha greys, so the panel now has component-scoped CSS variables with light and dark values. In dark mode they are:
  - card `#1c1c1e`
  - text at 90% white, names and title white
  - filter tabs at 62%, icons at 50%, `/Edit` and Undo at 46%
  - times and placeholder at 30%
  - hairlines and the selected-tab fill at 8%, hover fill at 4%
  - green `rgb(95 200 138)` for applied and resolved
  - blue accent for the spinner, the sort check and the caret

  Light mode uses the original's black alphas and greens.
- **Card:** the corner radius went from 16px to 10px. The 1px zinc ring is now a 0.5px ring plus a soft drop shadow, as in the original.
- **Header:**
  - It is split into a 40px title row and a filter row with its own padding (10/12/12/16) and bottom hairline, which makes it 2px shorter.
  - The close and sort buttons line up 12px from the right edge.
- **Tabs:** corners are now 6px and the outline is an inset 0.5px ring. The selected tab gets a fill, and hover gets a light fill.
- **Edits count:**
  - 16px badge with 5px corners that sits 4px into the tab's padding.
  - On the selected tab it takes the card colour with a ring.
  - It pops in (fade + scale from 0.8) when the count changes.
- **Comment rows:**
  - Padding is now 12/16/14.
  - Hairlines sit on top of each row instead of below it.
  - Times use tabular figures, so "11min ago" is as wide as in the original.
  - The comment text no longer has right padding.
  - The resolve button sits 4px from the edge (was 6px).
- **Avatars:** local portraits from `ui/agentui/portraits/` with a 0.5px ring, instead of tinted initials. Initials remain the fallback when no avatar is given.
- **Run edit:**
  - 6px corners and padding 0 10 0 8.
  - The play icon is a 16px filled, rounded triangle. The old one looked hollow because its alpha stroke overlapped its alpha fill.
  - Hover lightens the button.
- **Running state:**
  - A 12px ring spinner (1.5px border, blue arc, 0.7s per turn) replaces the lucide loader.
  - The label is dimmed and has the original's light sweep (1.3s).
  - The cursor shows progress.
- **Edit applied:**
  - Now a green tinted pill with a filled check circle, sliding in from 3px below.
  - Undo sits 10px to its right.
  - The demo's edit takes 1.1s, like the original.
- **Resolved:** the row fades to 50% and the comment text is struck through in a faint colour. The resolve button turns green on a green tint.
- **List height:** ours was a fixed 396px card. The original's list is at most 260px and eases to the content height over 380ms, so a filtered list shrinks the card, which stays centred. Ours does the same now (ResizeObserver plus a `maxListHeight` prop, default 260).
- **Sort menu:**
  - 10px corners, a #232326 background, the original's shadow, and 28px items with 2px gaps.
  - A blue check marks the current option.
  - The open animation is a 160ms keyframe, so it starts on the first frame.
  - Opening the menu with the mouse no longer highlights the focused item: only keyboard focus does.
- **Composer:**
  - 45px tall with padding 8/8/8/16.
  - The send button is near-white with dark text in dark mode, at 30% opacity while the input is empty.
  - The placeholder and caret colours now match.
- **New comment:** enters from 3px below over 360ms (was from 4px above).
- **Icons:** close, check and resolve are 14px and the sort icon 13px, so the lucide strokes come close to the original's thinner glyphs.
- **Demo:**
  - The stage is 430px tall like the original's.
  - Close is a no-op, as in the original's demo. It used to hide the panel behind a "Show comments" button.

## Open points

- The avatar photos differ: the original serves its own `/avatars/*.jpg`, and ours are local portraits from `ui/agentui/portraits/`. They account for nearly all of the remaining diff.
- Lucide icons have slightly different strokes from the original's custom 16px glyphs: the sort lines and the send arrow are about 0.2px off. Matching them exactly would need custom SVGs instead of `i-lucide-*`.
- Not checked:
  - What the sort menu does on close (ours fades out over 100ms).
  - The Undo → Run edit transition.
  - Keyboard focus rings, compared with the original's.
  - The empty-list texts ("No edits" and the like), since the original's demo never shows them.
- The list height reacts to any content resize, including the viewport resizing during capture. That's correct behaviour, but screenshot tools that briefly resize the page catch it mid-ease.
