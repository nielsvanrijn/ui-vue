# CRM

A company list in the app shell. The path reads Sales / a role view (a dropdown: Head of Sales, Account executive, Partner manager) with a favourite star. Open views are tabs with brand tiles: Company CRM, Deals, Contacts and Renewals. Each view is an editable DataTable in a card that fills the page. Built from the public docs and the rendered page of the original.

## API

`CrmScreen.vue`

- Props:
  - `workspace`, `user`
  - `loading`: grey rows under the real column heads of the open view.
  - `empty`: the open view's own empty state ("No companies yet", "No deals yet" …) with Add company or Add contact.
  - `companies` (`CrmCompany[]`: `id, name, category, domain, owner, value, stage, contact`): all four tables are built from these.
    - `id` picks the logo; unknown ids show the first letter.
    - Deals derive plan and probability from value and stage.
    - Renewals derive plan tier and seats from value.
    - Contacts, close dates, renewal dates and health come from fixed demo lists, cycled.
- Emits: `navigate(label)`, `add(view)` (the empty state's button), `favorite(on)`, `newView()`, `allViews()`.
- Tabs follow the tabs pattern: arrow keys, Home and End. Each view's table is kept alive, so edits, sorting and selection survive a tab switch.

Reuses DataTable, DropdownMenu, Button, EmptyState and Skeleton. The DataTable runs without its title row (`header: false`), with 15px column icons (`columnIconSize`) and start-aligned numbers (`align: 'start'`), as in the original; its card frame gives way to the panel.

## Check against the original

- Company CRM: mean grey diff about 1.1 in dark and 1.0 in light, full frame.
- Contacts, the view menu, loading and empty states were compared side by side in dark.
- Motion was compared as frame sequences in dark and light: the tab pill slides (380 ms) and each view's table rises in (380 ms); the star shows "Added to favorites" / "Removed from favorites" as a 2.2 s toast.
- The demo has the Data / Loading / Empty switch under the shell, as on the original's page.

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view; tabs clip instead of wrapping and the header clears the sidebar button. The table scrolls sideways below 880px while the shell is narrow and lets its columns shrink to 600px when it is wide (DataTable `min-width`), as the original does.

## Open points

- The empty-state icons for Deals (dollar) and Renewals (refresh) are a guess; only Company CRM and Contacts were checked.
- The workspace name and logo come from the shell (deliberate).
