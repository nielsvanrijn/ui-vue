# Client Context

A client workspace: a header with the client's mark, a sync chip and a client switcher; four KPI cards with sparklines; and a card with Context, Reports, Financials and Settings tabs. The Context tab has a composer (with `@` mentions of the client's reports and file attachments), search, a type filter and a timeline of notes, generated reports, files and integrations. Our own build from the original's public docs and its rendered preview (`tier: 'pro'`).

## API

- **Props:** `clients` (`ContextClient[]` – `id`, `name`, `meta`, `mark`, `synced`, `kpis`, `reports`, `context`, `integrations`, `settings`), `me` (author of new context), `client` / `defaultClient` (`v-model:client`).
- **Emits:** `add-context(clientId, text, files)`, `create-client(name)`, `update:client`.
- Context entries: `note` ("@Report name" becomes a mention chip that opens the report), `report`, `files` (pdf · xlsx · csv · doc) and `integration`. Edits (new context, regenerate, settings, connect) live inside the component; the parent gets the events.
- Settings rows reuse `inputs/switch` (`placement="end"`), tinted with the accent colour.

## Keyboard and accessibility

⌘/Ctrl + Enter adds context; `@` suggests reports (arrows, Enter or Tab inserts, Esc closes). The tabs are a tablist with arrow keys; the switcher and filter are listboxes (arrows, Home, End, Esc returns focus). KPI cards and financial rows are toggle buttons, reports are disclosures, search and composer are labelled.

## Motion

KPI cards rise in one after another and their sparklines draw in; a new entry slides in at the top; picking a metric fades the other KPI cards; the tab chip glides with a small spring; reports fold open; menus pop from their button; sync and regenerate icons spin while working. Reduced motion makes everything instant.

## Checked against the original

Load, tabs, KPI pick and menus compared as frame sequences and `getAnimations()` timings in dark and light; the KPI stagger (50ms), card hover lift, chip-button hover and press, and the menu pop now match the original.

Computed styles of all parts and states (tabs, reports open, financials, settings, switcher, filter, mention list, picked KPI) were read from the original preview in light and dark and copied. Screenshots at the original's 900px layout scaled to 0.82 match closely in both modes; the demo scales the block the same way.

Narrow widths (390, 768 and 1024px viewports) compared with the original in dark and light at the same preview width: below a 760px preview both show it at full size; below 680px the header, activity rows and KPI cards wrap like the original's. On a phone ours is about 20px taller.
Below 680px the KPI cards are 8px apart, the panel starts 20px under the tabs and a context entry's time follows its line with no gap, so the block is the original's height at 390 and 768.

## Differences and open points

- Icons are Lucide; the original draws its own thinner glyphs.
- Lumen Labs and Halcyon Health only exist by name in the original's switcher; their numbers, reports and context are our own demo data.
- "New client" turns into an inline name field in the menu; the original's exact flow isn't documented.
- Picking a financial row also fades the other KPI cards (one shared selection); on the original only picking from a KPI card clearly does.
- Below 680px the Gross margin KPI wraps its trend a little differently from the original's.
