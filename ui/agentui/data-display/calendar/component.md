# Calendar

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode screenshot loop of both versions at the same 854 px component width (the original's demo is static), every frame matched to the closest of ours; a light-mode screenshot pair; plus still pairs of the Day, Month and Year views. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The week view now looks frame-identical to the original in dark mode, apart from the avatar photos. Final average diff over 223 matched frames is **0.49** (max 0.49, the demo does not move); the light-mode pair is 0.53. The other views, opened by clicking, are close too: Day 0.31, Month 0.35, Year 0.46. Almost all of what is left sits inside the avatar circles and the meeting-app logos. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/data-display/calendar/`):

- **Neutrals:** ours used the zinc tokens. The original uses white (dark) or black (light) alpha over a `#1c1c1e` / `#fff` card. The calendar now scopes its own values for `--ui-bg`, muted and dimmed text, borders, the weekend tint and the segment background, plus a fainter grey for weekend headers and out-of-month days.
- **Card frame:** corners went from 12 to 14px, and the 1px zinc ring is now the original's 0.5px ring with a small drop shadow.
- **Bar:** the active view segment and the ‹ Today › buttons are card-coloured with the same thin raised shadow. Chevrons are muted instead of white and drawn at 18px so their stroke and size match the original.
- **Time grid:**
  - Ours had 18px of top padding and showed an 08:00 label and line. Both are gone, like in the original.
  - It scrolls so 9:00 sits 16.5px below the header.
  - Hour labels are dimmed and day headers use the original's three greys. Today is no longer bold.
  - The day columns are now an equal grid with the border on the left. Flex with right borders had made every column after Monday 1px off.
- **Meeting cards:**
  - Tones are now a tint laid over the card colour (`rgba(…, 0.28)` in dark), with the original's bar and text colours for violet, teal, red, orange, blue and grey.
  - Bars have 2px corners instead of round ends.
  - Short meetings use the tint at 60% with a dashed outline in the bar colour at 70%, drawn as an outline instead of a border.
  - The selected card in the day view is the tint mixed with 14% of the bar colour.
  - Avatars have a 1.5px ring in the card colour. Initials sit on 16% of the bar colour.
  - The whole calendar uses tabular numbers.
- **Now line:** it is drawn as a 1px border in `#f799c8` (dark) or `#f0529c` (light), and the dot has a ring in the card colour.
- **Month view:** ours was squeezed into the fixed 644px height. It now grows to fit with 120px rows, like the original. Other changes:
  - borders on the left and top
  - 3×11px bars
  - day numbers at 0.9 alpha, today in weight 600
  - out-of-month numbers faint, with their meeting rows at 50%
- **Year view:** it grows to fit. The month names are block-level, which removes a 2px offset, and weekday numbers use the same 0.9 alpha.
- **Demo:**
  - The visible week now has the original's people (Lena Lindqvist, Noah Becker, Jonas Hartmann, Sofia Marin, Theo Laurent, Mara Okafor, Priya Raman). Six of them have photos and Priya shows initials.
  - Google Meet uses `i-logos-google-meet-2020`, the logo the original shows.
  - Zoom is a small blue tile with a white camera, as the original shows.

## Motion

Compared with `getAnimations()` timings on the original's component page and its Schedule screen, in dark and light:

- Meetings in the week and day views rise 4 px over 420 ms `cubic-bezier(0.32, 0.72, 0.24, 1)`, delayed by (day + row) × 30 ms.
- A new date (‹ ›, Today, a picked day) slides only the new range in from 24 px over 380 ms on the same curve, with no leave animation and without replaying the meetings. Its own buttons pick the side by date; a date set from outside keeps the last side.
- A new view on the same date (Week ↔ Day) swaps at once and replays the meetings' entrance. The month view has no entrance, as on the original. The day panel's meeting rises over 320 ms.
- ‹ Today › fade their colour and background over 140 ms (hover adds 4% white or black); the view segments fade over 160 ms; the plain ‹ › of `detailed` fade over 120 ms to a 5% white (3% black) fill.

## Options beyond the original demo

- `detailed`: the week view as the original's Schedule screen draws it. Cards are the day view's (13px regular titles, the time next to a short meeting's title, full join labels such as "Join on Google Meet"), and the day header is 30px with plain 24px ‹ › buttons (when `bar` is off). Left out, the week view is unchanged. Schedule uses it.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

Week view, compared with the original's schedule screen at 390–1440: day columns are at least 124px, the hour gutter is 64px with 11px labels when the calendar is 520px or narrower (80px and 12px above), a short meeting's time wraps out of sight when it doesn't fit next to the title, and a card under 156px shortens its join label to "Join" (the full label stays in its accessible name).

The demo shows the calendar at 85% above a 640px viewport and at full size below, as the original's preview does (checked at 1440, 1024, 768, 641, 640 and 390).

## Open points


- The avatars are our own portraits from `ui/agentui/portraits/`; most of the remaining diff is there.
- The Zoom tile is a small hand-drawn SVG in the demo, because no installed icon set has it.
- Weeks outside the visible one repeat our own three sample weeks; the original uses other titles in some (month view).
- Not compared: hover and focus of a pickable card (its tint plus 7% bar is a guess).
