# Model Menu

A picture of a model picker: a card with "Best models" and seven rows (maker mark + name), a pink band with a check gliding from row to row. The card's right edge and foot fade into the page. Decorative: hidden from screen readers, takes no clicks. Own build from the original's public docs and its rendered page (tier pro).

## Props

| Name | Type | Default | Notes |
| --- | --- | --- | --- |
| `models` | `MenuModel[]` | DeepSeek, GPT, Claude Opus, Gemini, Mistral Large, Qwen, Llama | `{ name, icon, class? }`, `icon` an Iconify name at 16px |
| `title` | `string \| null` | `'Best models'` | `null` leaves the header out |
| `selected` | `number` | `1` | Where the band starts |
| `playing` | `boolean` | `true` | `false` holds the band on `selected` |
| `hold` | `number` | `2200` | ms from one glide to the next, the 520ms glide included (as on the original) |
| `walk` | `number` | `3` | How many rows from the top the band walks through |

Slot `icon` (`{ model, index }`) replaces a mark. With `prefers-reduced-motion` the band stays on `selected`.

## Checked against the original

Rendered DOM and computed styles of the original preview (sizes, paddings, colours, band gradient and borders, mask, shadows, dark values) plus screenshots in dark and light at 1400px. Card, rows, band and fades match; the demo uses the same 1.25 zoom and left offset. Motion compared as a per-frame timeline of the band's position plus a screenshot sequence, dark and light: the band now moves every `hold` ms like the original (it used to wait `hold` plus the glide).

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; up to 860px (the site's tablet edge; the original switches at 760px) the demo zooms to 0.9 without its offset, like the original; on phones (up to 640px) it stays at zoom 1 so the list is readable, its faded right edge running just past the preview.

## Open points

- Marks are Iconify icons; Gemini and Mistral differ a little from the original's gradient marks (own logos).
