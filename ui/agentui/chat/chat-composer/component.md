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
  - **Space check:** menus now measure their room against clipping ancestors as well as the viewport.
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

## Open points

- On the original the preview panel clips the plus menu to about three rows. Our docs page doesn't clip, so ours shows all nine rows. The component already respects clipping ancestors, so this is a docs-page difference.
- The original's hand and folder menu icons are thinner filled glyphs. Ours use the lucide icons through `UIcon` at stroke 2, which reads slightly bolder.
- I didn't measure these states: the hover colours of the send button when ready, the light-mode trace colour (guessed `#0060e2`) and the light-mode menu heading colour of the folder and apps menus.
- The original strokes the send arrow at 1.8 and the ticks at 2; the Hugeicons glyphs are 1.5, so ours read a little thinner.
- The recording trace is random on both sides, so only its look was compared, not exact frames.
- Gmail and ClickUp marks come from `i-logos-*` and differ by a few anti-aliased pixels from the original's own drawings.
- A hydration warning on first load was reported for this page and Revenue Chat. I could not reproduce it: fresh headless Chrome and Chrome for Testing loads, dark and light, with and without a stored colour mode, at 1440 and 390 wide and at 2× showed no hydration warnings (a forced text mismatch did show one, so the check works). Nothing was changed for it.
