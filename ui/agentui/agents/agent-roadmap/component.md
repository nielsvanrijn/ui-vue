# Agent Roadmap

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

agent-roadmap now matches the original in dark mode. The final average frame diff is **0.86/255** across 150 frames at 10 fps, and the worst single frame is 0.90. The light-mode static pair also matches, apart from where the pixel-mark animation happens to be. `pnpm typecheck` reports 0 errors.
**What differed and what I changed**
- **Calendar range and header:**
  - The range ran ±1 week around the lanes; it now runs about 13 weeks either side, snapped to Mondays. That gives the same Dec–Nov range at 36px per week.
  - Side padding is 24px instead of 16.
  - Month labels sit at the 1st of the month, uppercase, with the year on January ("Jan 2026"), on the card colour.
  - There is now a week tick every Monday, and day labels no longer have a dimmed state.
  - The "today" pill and line use the original's sizes and positions.
  - Month dividers are a 3-on/4-off dashed gradient running from 18px down.
- **Rows:** a lane's first row now starts at 80px, the bar sits 24px below the name, and the focus button is 54px tall with an 8px radius.
- **Name row:**
  - Icons are now 13px, and names are 12px/20px at 72% white, with tabular numbers.
  - The health badge is a 16px circle in the original's colour per state, light and dark.
  - Lanes that haven't started now also show the badge and pixel mark, as the original does.
- **Pixel mark:**
  - It is now 16px with 3px cells on a 4.5px grid.
  - While working, all cells are lit and fade in a diagonal wave (1.2s).
  - Otherwise it shows a fixed glyph per state (X for "needs you", ⊥ for done, two rows for the rest), replacing the ID-based identicon.
- **Bars:**
  - Progress now runs over the whole lane, late tail included.
  - The plain background runs to the target date, and the late tail starts where progress or the target ends, whichever is later. It has a pink gradient and a dashed outline that is open on the left.
  - The filled part has a −45° hatch with a fade mask, a 1px violet inset ring, and a 2.6s sheen while working.
  - The progress edge is a 2px line: pink with a pulsing 6px halo while working, lavender otherwise.
  - Milestones are 8px rotated squares with a ring in the card colour.
- **Dependency lines:** they now leave from the end of the lane's late tail, have an 8px corner radius, turn 20px before the next lane, and are 1.25px with the original's colours.
- **Card frame:** 14px radius, the original's background and shadows, 48px edge fades on both sides, and the scrollbar is hidden.
- **Entrance motion:** bars reveal with a clip, names fade in, milestones and lines draw in, all with the original's delays (70ms stagger) and easing. The stagger stops growing after the ninth lane (bars at most 660ms, names 760ms, milestones 1260ms late), as the original does on its Agents / Roadmap screen; checked with `getAnimations()` there.
- **Demo:** dates, progress, colours and agents now match what the original shows (Translate and the release notes both belong to Writer). The wrapper is 804px wide with 16px side padding, which makes the card 772px like theirs.

**Small differences left**
- The lucide `activity`, `pause` and `check` badge icons and the lucide lane icons are drawn slightly differently from the original's custom icons. "Pause" in particular is outlined rather than two solid bars.
- The whole component is shifted about 0.4px, because our docs stage puts it at a fractional x position. That is outside my folder.

## Options

All are off by default, so the demo is unchanged.

- `dayWidth`: fixed px per day. The calendar scrolls sideways instead of stretching to the width.
- `header: 'sticky'`: the dates sit on a 64px gray band that stays on top. The roadmap then fills its parent's height and scrolls in both directions itself. In a day view the band also shows a tick per day.
- `frameless`: no radius or shadow. The surface colour (behind labels, fades and milestones) comes from `--rmp-surface`, else `--ui-bg`; set it on a parent.
- `lane.iconColor`: tints a one-colour lane icon, such as a GitHub or HubSpot logo. Without it, icons stay gray.
- Lanes keep their elements when `lanes` changes, so a filtered roadmap glides lanes to their new rows and dependency lines follow. Bars only grow in for lanes that are new.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

Agent Roadmap keeps today at 55% through resizes (in the docs' full-screen view too) until you scroll the calendar yourself; it matches the original's full page at 390, 768 and 1024.

## Open points

- The badge icons are Lucide `activity`, `pause` and `check`, not the original's own glyphs; "Pause" is outlined rather than two solid bars (deliberate).
