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
- **Icons:** the original draws Hugeicons throughout. The demo uses `dashboard-square-01` for the workspace and `play-circle` for the run. The component's own chevron separator, … button and menu nest arrow are `arrow-right-01`, `more-horizontal` and `corner-down-right` through UIcon, instead of inline SVG copies. All icons render the normal way again (no svg mode or stroke override).

The Breadcrumb component's own styles, sizes and colours already matched the clean source.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- Not compared frame by frame: the menu's open animation and the current crumb's slide-in (end states match). Hover, focus and the upward menu were not compared.
