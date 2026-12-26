# Invoice & Credit Note

An invoice and its credit note as two stacked sheets: switch between them, pick lines to credit with amounts, and issue the note. A pro item, built from the original's public docs and its live demo.

## API

| Prop | Type | Notes |
| --- | --- | --- |
| `seller` / `buyer` | `InvoiceParty` | Name, address lines, email, tax id |
| `invoiceNo` / `creditNo` | `string` | `INV-2041` / `CN-0117` |
| `invoiceDate`, `dueDate`, `period` | `string` | Shown as given |
| `lines` | `InvoiceLine[]` | Name, qty, rate, optional group |
| `currency` | `string` | A symbol or an ISO code (formatted with `Intl`) |
| `payUrl` | `string` | Target of Pay online |

Emits `issue(credits, total)` and `pdf(sheet)`. The sheet switch is a tablist (one tab stop, arrows, Home, End). The back sheet is inert. Credit lines are checkboxes with an amount field: edits commit on blur or Enter, Escape reverts, amounts clamp to the line total. Issue and Edit hand focus to each other. Container query at 560px.

## Checked against the original

Switching, checking lines and issuing compared as frame sequences and `getAnimations()` timings in dark and light: sheets slide in 620ms, the chip in 380ms, the front sheet fades out in 200ms and in after 200ms, checkmarks draw and undraw in 260ms, buttons fade in when they appear, lift on hover and shrink on press. The preview starts at its full-width zoom, so nothing jumps after hydration.

Screenshots of the live page and ours: invoice in dark, credit note and issued state in light. Layout, totals and badges line up; the demo lays it out at 760px and zooms to the preview.

Size: the column headers (32px), the group row (40px) and the due line (20px) follow the original, the line table sizes its columns automatically and the credit rows share their width 5:4 between name and amount, so both sheets and the stage (725px at 1440, zoom 0.82) match in dark and light.

Narrow widths (390, 768 and 1024px viewports) compared with the original in dark and light at the same preview width: below a 760px preview both show it at full size; below 560px the PDF button hides, the header stacks and the body padding narrows like the original's.
Under a 560px card the brand loses its top padding and the gaps above From, To, Terms and the lines are 16–24px, so the block is the original's height at 390 and 768.

## Open points

- None known.
