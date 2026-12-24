# Cover Flow

Browse covers in 3D. The front cover faces you; the others turn away and stack up on both sides, above a soft reflection. You can drag, flick, scrub with a trackpad, use the arrow keys or click a cover. A spring carries the row and settles on a cover, and the caption rises in from the direction of travel. The motion state lives outside Vue's reactivity and is painted straight onto the covers each frame.

## Props

- `items`: `{ id, title?, subtitle?, image?, alt? }[]`
- `index`: for `v-model:index`
- `defaultIndex`: the middle cover by default
- `itemWidth` / `itemHeight`: 280 / 280
- `angle`: 50
- `reflection`, `caption`, `controls`, `ticks`: all true by default
- `sound`: false
- `ariaLabel`: "Cover flow"
- `onSelect(item, index)`: listen with `@select`. It is a prop because its presence changes the UI: a pointer on the front cover, and Enter/Space select.

## Slots

- `cover` `{ item, index, decorative }`: draw your own cover instead of `image`. The original's `cover` ReactNode field becomes this slot.
- `caption` `{ item, index }`: replaces the title and subtitle.

## Keyboard and accessibility

- **Keyboard:** ←/→, Home/End, and Enter/Space (with `onSelect`).
- **Region:** a carousel region with slide groups. Covers away from the front and the reflections are hidden.
- **Caption:** a polite live region.
- **Controls:** previous/next are real buttons. The ticks are labelled, with `aria-current`, and stay out of the tab order.

## Check against the original

Ported from the original's MIT source. Compared with dark and light screenshots of its preview, using the same 10 gradient covers (240 × 320) as its demo. Covers, sheen, dim, reflection, ticks and buttons match. Keyboard, drag, the end-of-row ticks and the previous button were checked in a headless browser. The spring after an arrow key was sampled every frame in dark and light and matches the original; the server render already shows the fanned-out row, so nothing jumps on hydration.

## Differences

- None known. The stage uses the original's 580px height and `45px 0` padding (boxes measured at 1440 in dark and light).

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; the strip now runs edge to edge without extra margins.
