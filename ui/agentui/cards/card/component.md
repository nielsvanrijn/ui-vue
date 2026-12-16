# Card

Comparison with the original, an MIT port of its clean style.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Card now looks frame-identical to the original in dark mode, and the light-mode static pair matches too. Final average diff over 150 matched frames is **0.02** (max 0.02); the light pair is 0.01. The only visible difference between matched frames is the phase of the pulsing agent mark. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed.** The components (`Card`, `CardHeader`, `CardContent`, `CardFooter`) already matched the original's values. All changes are in `demo.vue`:

- **Stage:** the demo sat at the top with 32px padding. It now fills a 440px-high area with the content centred vertically, like the original's preview. The first card renders as a `section`.
- **Agent mark:** ours was a static SVG of eight dots in Tailwind blue. It is now a 3×3 grid of 3px pixels (1.5px gap, 0.75px corners) with the top-middle and bottom-middle pixels left out. The rest pulse between 0.2 and 1 opacity over 1.2 s, delayed 0.12 s per diagonal step. Colours are `rgba(77,141,255,.85)` in dark and `rgba(0,96,226,.78)` in light, on a 40px tile of white 6% (black 4% in light).
- **Quiet text:** the stat labels and the "more" button used Nuxt UI's `text-muted` (zinc-400). They now use the original's 45% ink, and the values use the card's ink (90%) instead of white.
- **More button:** a 28px button pulled 6px into the padding, so the title column is 282px wide like the original's. The icon is `i-lucide-ellipsis` at 14px, which gives the same dot size and spacing as the original's 16px icon.
- **Open button:** now has 10px side padding (it was 12px), the card's surface (`#26262a` in dark), the card's hairline-and-drop shadow instead of a Nuxt UI ring, and 90% ink. Its hover lifts the shadow.
- **Footer status and the "Replies" caption:** the status is wrapped in its own span. The caption uses the original's muted 62% (61% in light) instead of zinc-400.

## Open points

- Hover colours of the "more" button (white 8% / black 5% fill, ink text) are guesses. Only resting states were measured.
- The original draws its ellipsis 0.33px lower than Lucide's. This is not visible at 1×.
- Focus rings on the two demo buttons use the card's focus colour. They were not compared with the original.
- The stage is 36px wider on our docs page (outside this folder), so the demo sits at a different x inside the stage. The recordings were cropped around the card to compensate.
