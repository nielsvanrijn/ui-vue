# Dropdown Menu

Comparison with the original, an MIT port of `dropdown-menu-clean.tsx`.
Method: a 15 s dark-mode screenshot-loop recording of both versions (the stage box, 846×436), with a scripted close, reopen by click, and hovers over Duplicate, Move to (submenu) and Delete run. Frames were matched to each other, and a light-mode screenshot pair was taken. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Dropdown Menu now looks frame-identical to the original in dark mode, and the light-mode pair matches too. Final average diff over 144 matched frames is **0.08** (max 0.55). The only frames above ~0.2 catch the menu's 220 ms open animation at different moments. `pnpm typecheck` passes with 0 errors.

The menu itself was already pixel-identical in size and colour: panel 186×225, rows 32px, 6px gap to the trigger, the same separators, the same Sort-by panel and the same submenu position. The differences were in the demo card around it, plus the icon stroke weight.

**What differed and what I changed** (all in `ui/agentui/navigation/dropdown-menu/`):

- **Demo layout:** ours had a 560px-tall stage with 56px padding, so the card sat lower. The card now sits at the top of a 436px-tall area with no padding, like the original.
- **Card:** it now has 10px corners, 4px top padding, `#141416` in dark mode and white in light mode. Its edge is a 0.5px ring plus a small drop shadow, replacing Nuxt UI's 1px ring and `bg-default`.
- **Header:** 40px tall (was 48px), with no bottom border.
- **Rows and footer:** rows are a fixed 56px (were 57px with padding). Dividers are 0.5px inset lines at 8% white (6% black in light mode), not 1px borders. The footer is one 40px line.
- **Colours:** the card has its own scoped variables, for light and dark:
  - muted text: 46% white
  - run names: pure white
  - icon tiles: 6% white fill with 60% white glyphs
  - the open "⋯" button: a 7% white fill
- **Type and sizes:**
  - Meta lines use `tabular-nums`, which makes them 7px wider, like the original.
  - "Sort:" is regular weight and the value is medium.
  - The chevron is 13px (the original strokes it at 1.8).
  - The icon tiles have 7px corners and 15px glyphs.
- **Icons:** the original draws Hugeicons, and the demo now uses the same glyphs through normal icon rendering: `clock-01`, `timer-02`, `coins-01`, `sorting-a-z-01` (sort), `repeat`, `copy-01`, `link-01`, `folder-01`, `notification-03`, `delete-02` (menu), `target-02`, `test-tube-01`, `archive-04` (folders), `arrow-down-01` and `more-horizontal`. The inline-SVG stroke override is gone, and the submenu chevron in `DropdownMenuLevel.vue` is `i-hugeicons-arrow-right-01` instead of an inline copy.
- **Demo data:** the "Move to" submenu now lists Evals, Agents, Experiments and Archive (it had Evals, Docs and Archive). Docs sync and Release notes start in Agents. A run's tile icon now follows its folder, as in the original: moving a run to Experiments shows the test tube.

## Options beyond the original demo

- `clickFocus="item"`: a pointer click opens the menu with the focus (and the highlight) on the checked item, or on the first one, as the keys do. Left out, a click focuses the menu itself, as in the original component. The original's screens open their menus this way (checked with the focused element after a click), so Agent Permissions, Settings Members, Settings Notifications, CRM, Kanban, Agent Inbox Board and Brand Regions use it.

## Open points

- The original's plain folder and its Archive glyph (stacked trays) are not in the free Hugeicons set; `folder-01` and `archive-04` are the closest. The trigger chevron and "⋯" are 1.8 strokes in the original, 1.5 in ours.
- The open animation is the same CSS as the original (220 ms scale and fade), but I didn't compare it frame by frame. The recordings start after the first open, so only the reopen was matched.
- Hover colour on the Sort trigger is a guess (the same 7% fill as the open "⋯" button). The original showed no hover state in the recordings.
- I didn't check what Rerun, Duplicate and Delete do in the original. Ours keeps the earlier behaviour: Rerun moves the run to the top as "Just now", Duplicate inserts a copy, and Delete removes the run.
- The docs page is wider than the original (882 vs 846px). The card is centred in both, so the crop is centred too.
