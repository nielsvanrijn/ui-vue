# Guardrail Funnel

This compares our version with the original, which we built from the public docs and the live demo.
Method: I recorded both versions for 15 s in dark mode, split the recordings into frames and matched them, then took one screenshot of each in light mode. Diffs are the mean grey difference on a 0–255 scale.

## Comparison report

In dark mode our Guardrail Funnel now looks frame-identical to the original. The light-mode screenshots match too. Over 150 matched frames the average diff is **0.31** (max 0.48). The light-mode screenshot diff is 0.30. What is left comes from three things: the stage icons, the live counters (which tick at random) and the sheen phase. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/guardrail-funnel/`):

- **Colours:**
  - The orange, yellow and green tones in dark mode now match the original's `#f2a15c`, `#e6c24d` and `#7dcf9f`.
  - The agent mark is `rgb(77 141 255 / .85)` in dark mode.
  - The agent tag background is a 4 % black in both modes, like the original. It used to be a white tint in dark mode.
  - The band ends are 16 % tone in both modes. They were 14 % in light and 22 % in dark.
  - The picked row is 7 % white in dark mode. The panel divider is 8 %.
- **Highlights in examples:** the background is 14 % tone. In dark mode the text is 55 % tone mixed with white. They now have 1px vertical padding, so they are 15px tall like the original. I also renamed the class to `gdf-hit`, because `gdf-mark` was already used by the agent mark.
- **Cards and buttons:**
  - In dark mode, cards are 3 % white with the same shadow as the funnel card.
  - The "Allow once" button uses the card background and that shared shadow, with 9px side padding.
  - In dark mode the logo tile has a stronger inset ring (20 %).
  - In light mode the shadow's last layer is `0 1px 2px` instead of `0 2px 4px`.
- **Layout:**
  - Row content is now centred vertically. Before, it had 4px of top padding, which put it half a pixel too low.
  - The range buttons have 7px side padding.
  - The panel's top padding is 12px instead of 13px, so the card is 513px tall like the original.
- **Funnel:**
  - The tapers between bands now curve (cubic) instead of being straight.
  - The sheen is 35 % of the band's width and sweeps in the first 40 % of a 5.4 s loop. It starts at 800 ms, and each row starts 180 ms after the one above.
  - The bands grow in over 800 ms with a 70 ms stagger, using the original's easing curve.
- **Motion:** when you switch stage, the cards come in with a 240 ms rise and fade.
- **Demo:**
  - The live counter ticks every 900 ms and adds 0–2 requests each time, which is closer to the original's pace.
  - The database call uses the original's Hugeicons glyph, `i-hugeicons-database-01`.
  - Gmail uses `i-logos-google-gmail-2020`, the same multi-colour logo as the original.

## Open points

- **Stage icons:** they are now the original's Hugeicons (`inbox-download`, `security-check`, `view-off-slash`, `wrench-01`, `comment-block-01`, `checkmark-circle-02`), and the resolved tick is `tick-02`. The original draws them at stroke 1.6 against the glyphs' 1.5, too small a difference to see at 14 px. Its wrench and Output-check bubble are close to, but not exactly, the free-set glyphs (likely a newer Hugeicons version).
- **Half-pixel position:** the original's docs stage puts the card at a half-pixel y position. For the recordings I moved ours by the same half pixel, using a relative `top` offset in the recording script, so text snaps to the same rows. The component itself is unchanged.
- **Live counts:** both versions increase the counts at random, so the digits are never the same frame to frame. The pace is matched by eye from about 6 s of sampling.
- **Not checked:** I didn't compare hover, focus and keyboard states, the narrow (<420px) container layout, switching ranges, or the parts view (Requests/Delivered) frame by frame.
