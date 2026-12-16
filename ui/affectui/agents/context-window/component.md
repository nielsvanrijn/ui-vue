# Context Window

Comparison with the affectUI original (https://www.affectui.com/components/context-window), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

I couldn't do the frame comparison: the dev server on :3123 went down right after I recorded the original. It stayed down for over 25 minutes, and no nuxt or vite process is running. The brief says not to start it, so I didn't. I rewrote the component from measurements of the live affectUI page and `pnpm typecheck` passes, but none of it has been checked against a recording of ours yet. I have no average diff or pair PNGs.

**What differed and what I changed** (`ui/affectui/agents/context-window/`):
- **Layout and sizes:** the card's vertical spacing now adds up to their 360×361 card, with a 44px footer (ours was 48). The model tag and the % badge are 20px tall with a 5px radius. The cell grid has a 2px gap and 2px corners. Each row value sits in a 52px right-aligned column, and the whole Files row toggles the list. Chevron, ✕ and arrow icons are 16px; the Compact icons are 12px.
- **Colours:** text, value, muted and icon colours are now see-through mixes of the highlighted text colour at the measured strengths, so they still follow the theme. The cell palette, amber warning, green success and the card's hairline ring and shadow are the measured values for dark and light.
- **Cell counts:** cells now follow the running total, which gives exactly their 5/13/50/117/5 split with 26 empty.
- **Motion:**
  - The big number and every row value roll to new values (before, only the big number did).
  - Cells change colour with a 2ms delay per cell over 380ms.
  - While compacting, a white overlay and shrink sweep across the Conversation cells, starting 0.88s in and stepping 14ms per cell. This replaces our brightness pulse.
  - The footer text cross-fades with a blur over 260ms.
- **States:**
  - The footer now always shows something: "X left" above 80%, and "112K free" below it, which we didn't show before.
  - "Saved 78.2K tokens" clears after 3.2s.
  - The green Compacted pill lasts 1.9s.
  - The Compact button turns light while it spins.
  - Compacting takes 1.3s.
  - The screen-reader text now reads "… tokens used, 88 percent".
- **Demo timing:** matches their 11.86s loop: open Files at 3.23s, remove schema.prisma at 4.77s, compact at 6.02s, collapse at 10.22s.

**Not measured:**
- The light card's own shadow. I used the one on their New chat button.
- How the Files list opens and how a removed file leaves. That needs pairs to compare.

## Follow-up run

context-window now matches the original frame for frame in dark mode, apart from playback timing. Final average diff is **0.89** over 150 frame pairs (max 1.86). The light pair also matches, and `pnpm typecheck` finishes with 0 errors.

The highest-diff frames are mid-transition frames that the 10 fps sampling caught at different moments (Files opening, closing or collapsing). I checked them at 30 fps: the in-between states look the same as theirs.

**What differed and what I changed** (all in `ContextWindow.vue`):
- **Remove icon:** theirs is a small 6px ×. Ours was `i-lucide-x` at 16px; it's now 12px (`size-3`), which gives the same glyph size inside the same 24px button.
- **Files list open:** their items fade in near the end of the height animation and fade out quickly on close. Ours appeared instantly. I added an opacity transition to the list (in: 200ms after a 100ms delay; out: 100ms).
- **File removal:** theirs collapses the row's height (220ms) while fading it, and the token totals only start counting down about 230ms later. Ours dropped the row instantly. `remove()` now marks the row as leaving, collapses it, then removes it after 230ms. A wrapper with `overflow-hidden` clips the row while it collapses. When an `onRemoveItem` handler is passed, it is now called after the collapse rather than right away. Pending timers are cleared on unmount.
- **Light card shadow:** no change needed. The card and "New chat" button shadows compute identically to theirs, and the light screenshot pair has a mean diff of 2.6.
- **Not changed:** their Compact icon is a custom SVG (two arrows pointing at a solid line). No lucide icon draws that, so I kept `i-lucide-fold-vertical`, whose middle line is dashed. That's a tiny difference at 12px.

## Open points

- The Compact icon (`i-lucide-fold-vertical`) has a dashed middle line; the original's is solid.
- `onRemoveItem` is now called after the 230 ms collapse instead of immediately.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
