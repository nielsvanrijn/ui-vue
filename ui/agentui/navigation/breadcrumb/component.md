# Breadcrumb

Comparison with the original, an MIT port of its clean source.
Method: a 15 s dark-mode screenshot loop of both versions (the screencast froze), split into frames and matched on the card region; light-mode and open-menu screenshot pairs. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Breadcrumb now looks frame-identical to the original. The original's demo is static, so all 151 frames match one of ours. Average diff over the card region: **0.040** in dark mode, 0.034 in light mode, and 0.036 with the … menu open. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/navigation/breadcrumb/`):

- **Demo layout:** ours showed two cards: the run card and a second folder-trail card with "Open …" buttons. The original shows only the run card, so I removed the second card.
- **Card size:** the card is now 460px wide and 184px tall.
- **Card colours:** the background is `#141416` in dark and white in light. The ring and drop shadow use the original's light and dark values.
- **Card header:** 48px tall with 16px side padding and a 0.5px inset rule instead of a 1px border.
- **Card body:** 6px padding around a 10px-padded row with a 10px gap, and a minimum height of 136px.
- **Grid overflow:** the card grid now uses `minmax(0, 1fr)`. Without it, the header grew to the breadcrumb's full width, so the current crumb never shortened.
- **Trail:** the second crumb is "Research bot", as in the original's … menu, instead of "Support triage".
- **Meta line:** "Finished 4 min ago · 23 tool calls" now uses tabular digits, as the original does.
- **Icons:**
  - The workspace crumb uses `i-lucide-layout-grid-circles`, which has four circles like the original. It replaces `layout-grid`, which has squares.
  - The run icon is `i-lucide-circle-play`.
  - Both icons now render in svg mode with stroke width 1.5, matching the original's thinner Hugeicons line. The component's crumb and menu icons render in svg mode too, so this stroke override works there as well.

The Breadcrumb component's own styles, sizes and colours already matched the clean source. Only the icon render mode changed.

## Open points

- **Icon shapes:** the Lucide icons differ slightly from the original's Hugeicons.
  - The four circles sit a little further apart and are slightly smaller.
  - The play triangle is a different, larger rounded shape.
  - These differences account for most of the leftover diff.
- **Animation:** the menu's open animation and the current crumb's slide-in were only checked as end states, not frame by frame.
- **Not compared:** hover and focus states, and the menu opening upwards near the bottom of the window.
