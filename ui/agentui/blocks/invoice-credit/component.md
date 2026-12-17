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

Screenshots of the live page and ours: invoice in dark, credit note and issued state in light. Layout, totals and badges line up; the demo lays it out at 760px and zooms to the preview.

## Open points

- None known.
