# AI Search / Prompt Explorer

What people ask AI assistants. A soft gradient hero with one field: type a prompt and its relevant searches drop open under it with their monthly volume and change; Analyse shows the prompt (or one per line with Bulk analysis, or the prompts a page answers) with volume, change, twelve months and how often answers mention you. Under it, Popular and Trending keywords (Rising or Falling), each a button that analyses it. Our own build from the public docs and the rendered page of the original.

## API

`PromptExplorerScreen.vue`

- Props:
  - `workspace` (`'Acme'`): the sidebar's workspace and the brand the made-up analysis counts mentions of. `user`.
  - `title`: the heading; by default "Explore what people are / prompting ChatGPT".
  - `prompts`, `popular`, `rising`, `falling`: `PexKeyword[]` (`{ id, text, volume, change, trend? }`, trend is twelve months for the sparkline). Each has demo data in `explorer.ts`.
  - `analyse(prompts, mode)`: returns `PexResult[]` (`{ text, volume, change, trend, share }`, share 0–1) or a promise of them. Left out, the screen makes up steady numbers per prompt.
  - `loading`: grey rows in place of the keywords; the field still works. `empty`: both lists say "No keywords yet".
- Emits: `navigate(label)`.

## Behaviour, keyboard and accessibility

- The two mode groups have a fill that slides between their buttons (380 ms) and a small dark tooltip on hover or focus.
- The field is a `combobox` with its searches as a `listbox` (`aria-activedescendant`). ↓/↑ move through them, Enter picks the highlighted one or analyses what was typed, Esc closes the list. The typed part is bright in each suggestion.
- Bulk analysis (a `switch`): Enter starts a new line, ⌘/Ctrl+Enter analyses every line; a counter shows the number of prompts. The page mode (link icon) turns bulk off and changes the placeholder.
- The two mode buttons and Rising / Falling are radio groups with ←/→/Home/End.
- Keywords are buttons named with volume and change. The field never shows a focus ring; its card gets a firmer edge instead.
- The hero's light drifts: three layers on 9, 11 and 13 s loops. The list opens under the field at once, joined to it as one card; results rise in above the keywords (320 ms). With reduced motion the light holds still and nothing slides.
- Below 760px of page width the keyword lists stack and the result rows drop the year and the share.

## Check against the original

Motion was compared in dark and light: the hero's drift loops, the field's focus edge, the list, the results and the switches. Compared at 1440 × 900 in dark and light with the original's full-screen page, plus typing with the list open, a single and a bulk analysis, the Loading and Empty states. Mean grey diff over the page panel: 2.4 (dark) and 1.9 (light); the hero drifts, so part of that is timing. Layout, sizes, colours and type match.

- The original's hero has a photographic light layer (diagonal beams). Ours is CSS gradients only, with the same colours and drift loops, so the beams are softer.
- Sample data uses "acme" where the original names its own brand; sparklines and made-up analysis numbers are our own.

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view; the hero no longer overflows, and below a 560px shell the padding, title and keyword rows tighten as on the original.

## Open points

- What a real page analysis returns is up to `analyse`; the made-up one picks four sample prompts.
