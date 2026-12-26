# Chat Composer

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode capture of both versions (screenshot loop, cropped to the same stage box), split into frames and matched; a light-mode screenshot pair; open menus and the recording state compared as screenshot pairs with measured sizes and colours. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The idle composer now looks frame-identical to the original in dark and light mode. The original's demo is static, so all 138 matched frames show the same state. Final average diff is **0.06** at match scale (402×216). At full resolution it is **0.08** in dark and **0.08** in light. The leftover pixels are anti-aliasing on the folder icon, the logos and the mic. The menus match in size, position, colours and hover fill. `pnpm typecheck` passes.

**What differed and what I changed** (all in `ui/agentui/chat/chat-composer/`):

- **Layer colours:** ours used zinc tokens (card `#27272a`, tray `#18181b`) with 1px rings. The original uses its own greys:
  - dark: card `#1c1c1e`, tray `#161618`, half-pixel white rings and a soft drop shadow
  - light: card `#fff`, tray `#f5f5f5`

  Both layers now have 16px corners (was 12px). All colours live in component-scoped CSS variables with light and dark values.
- **Text and icon colours:** these are now alpha whites in dark and alpha blacks in light, as measured:
  - icons: .5 / .447
  - approval and tray labels: .46 / .45
  - model name: .9 / .88
  - placeholder: .36
  - typed text: pure white / black, with a blue caret
- **Send button:** idle, it now has the faint fill (.08 / .06) and a .3 / .27 arrow. It was invisible on the card before. Ready, it is .92 white with dark ink in dark mode, and .88 black in light mode.
- **Spacing:** the gap under the message field went from 4 to 14px, which makes the card 106px tall like the original. Other changes:
  - approval button padding: 0 10 0 8
  - chevron: in a 16px box
  - mic to send gap: 6px
  - tray buttons: padding 0 8 0 7, gaps 7 and 10px
  - app marks: 13px
- **Icons:** the chevron, mic, send arrow, recording x and ticks, and the Auto sparkle are the original's Hugeicons through `UIcon` (`arrow-down-01`, `mic-01`, `arrow-up-02`, `multiplication-sign`, `tick-02`, `sparkles`). I redrew the tray folder icon in the original's two blues (`#00a1ff` / `#3cc7ff`) with a rounded front.
- **Hover and open states:** the fill is now a light .04 (tray .05) wash, and text brightens to .9. Transitions take 160ms.
- **Menus:**
  - **Panels:** the plus menu now uses the composer's own surface: card colour, 16px corners and the shell shadow. The other menus are card-coloured with 10px corners and the original's deep shadow.
  - **Rows:** padding is 6px 8px, and descriptions are 12/16px at .36. Labels are .9, and the picked option is full white.
  - **Headings:** 12/16px. The approval heading uses the dimmer .36.
  - **Hover fill:** .08 / .06 with 6px corners. It only shows under the pointer or after keyboard use, so a menu opened by click starts without a highlight.
  - **Placement:** measured on the original by moving the composer through a tall stage (and scrolling the page). Every menu opens upwards when it fits above or that side has at least as much room, otherwise downwards. The plus sheet only needs 160px above, sits 6px above the composer (8px below it when it flips) and is capped at 340px; the button menus touch their button above and sit 8px below. Each keeps 8px from the edge of the viewport or the nearest clipping ancestor and scrolls inside. On the docs stage the plus sheet opens upwards with about three rows showing, and in the screens it opens upwards from the bottom composer with the same gap and height as the original (checked in dark and light).
- **Models:** added "GPT-5 mini", the original's seventh entry.
- **Recording:**
  - The plus and approval buttons no longer fade while recording.
  - The trace uses 16 square-ish 2px bars, which rest as dots more often.
  - Words arrive every 300ms.
  - The red for "Full access" is now `#ff8a7a` in dark and `#c4320a` in light.
- **Demo:** the frame is 430px tall like the original's stage (was 144px padding top and bottom).

## Options beyond the original

Added for the screens that reuse the composer; left out, the composer looks and works as above.

- `appsLoading`: the tray's "Connect apps" becomes a status (`aria-busy`, "Loading apps") with three 13px Skeleton circles in place of the marks, and its menu doesn't open. AI Chat / Start uses it while loading, as the original's screen does.
- `busy` and the `stop` event: Stop (a small square) takes the send button's place, Esc in the field stops too, and Enter doesn't send. AI Chat / Start uses it while an answer thinks or types.
- `models: []` leaves the model picker out.
- `onDictate`: the mic calls it instead of recording inside the composer, so a page can run its own dictation.
- In a container under 400px the approval button shows only its hand icon and is a 28px square, as in the original's pane composers (AI Chat / Agents, AI Chat / Connection).
- `v-model` binds the text, and `focus()` is exposed. Agent / Thread uses both for queued drafts, dictation and its / shortcut.
- `plusMenu: 'full'`: the longer plus menu of the original's screens. Every row has its hint (Goal, Plan mode, Record a skill, Draw), a "Connect apps · n connected" row replaces "Work in a folder" when the tray is off, and Documents and PDF sit under a Plugins heading. It reaches the 340px cap, as on the original (checked in dark and light). AI Chat / Start and Agent / Thread use it.
- Without the tray, the folder and apps menus opened from the plus menu hang off the plus button (left-aligned, touching it), as the original's Connect apps menu does.
- Menu room is measured up to the nearest fixed ancestor, so a screen in the docs' full-screen view isn't cut down by the stage it left.

The approval button drops its label at a composer width of 400px or less, as the original's does (checked by resizing both).

## Open points

- AI Chat / Connection and Workflow share the agents pane, so they also get the full plus menu; not compared with their originals.
- The original fades the bottom edge of the plus sheet when it scrolls; ours doesn't. Its Goal, Record and PDF glyphs are its own; ours are the closest Hugeicons, Lucide and Simple Icons.
- Icon strokes follow the original (1.6 for the composer's icons, 1.8 on the send arrow, 2 on the ticks). The plus and the approval hand are Lucide glyphs at 1.6; the original draws its own (filled plus, custom hand), so their shapes differ slightly.
- Gmail and ClickUp marks come from `i-logos-*` (deliberate).
- Not measured: the ready send button's hover colours, the light-mode trace colour (`#0060e2` is a guess) and the light folder/apps menu heading colour.
