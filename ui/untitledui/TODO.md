# TODO: untitledui

Planned items from the open-source Untitled UI React repo (https://github.com/untitleduico/react, MIT), checked 2026-12-26. Read by `app/utils/progress.ts` for the collection's progress; keep the table columns.

**Scope**: only the distinctive pieces, ported where Nuxt UI has no close component. **Done**: ✅ a folder `ui/untitledui/<category>/<slug>/` with `meta.ts`, `demo.vue` and `component.md` · 🟡 partial · ⬜ not started · ❌ not planned. **Order**: by section, small first. Source paths are under `components/` in the repo.

**Not planned** (Nuxt UI already covers them, so a restyle adds little): button, button utility/close, social buttons, button group, badge, avatar, checkbox, radio, toggle, slider, textarea, tooltip, input (+ date, number, file, tags), pin input, select/combobox/multi-select, dropdowns, progress bar, file upload trigger, form, modal, slideout menu, tabs, pagination (page variants), table, date picker, carousel, empty state, header/sidebar navigation, line/area/bar/donut charts (UChart), rating stars (UInputRating), dot icon, section divider, hooks. Also skipped for trademarks: Untitled logos and the payment/social/integration icon sets (use `i-logos-*`/`i-simple-icons-*`).

## Foundations

Priority **high**: shared pieces that later items and demos use.

| Done | Priority | Name | Tier | Group | Difficulty | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| ✅ | high | Background pattern | free | Foundations | S | `background-pattern`: circle, grid, grid-check, square (sm–lg); generate the SVG in code (`shared-assets/background-patterns`) |
| ✅ | high | Loading indicator | free | Feedback | S | `loading-indicator`: line-simple, line-spinner, dot-circle (`application/loading-indicator`) |
| ✅ | high | Play button | free | Foundations | S | `play-button`: video play icon (`foundations/play-button-icon.tsx`) |
| ✅ | high | Illustration | free | Foundations | M | `illustration`: box, cloud, credit card, documents (sm/md/lg) (`shared-assets/illustrations`) |
| ✅ | high | Featured icon | free | Foundations | S | `featured-icon` (`foundations/featured-icon`) |

## Components

Priority **high**: distinctive components without a close Nuxt UI match.

| Done | Priority | Name | Tier | Group | Difficulty | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| ✅ | high | Badge group | free | Data display | S | `badge-group`: pill with inner badge, leading/trailing (`base/badges/badge-groups.tsx`) |
| ✅ | high | Tags | free | Data display | S | `tags`: tag group with close, count, checkbox; own roving focus (`base/tags`) |
| ✅ | high | Payment input | free | Inputs | S | `payment-input`: card-number format + brand icon, on UInput (`base/input/input-payment.tsx`) |
| ✅ | high | Progress circle | free | Data display | S | `progress-circle` + half circle, SVG (`base/progress-indicators`) |
| ✅ | high | Rating badge | free | Data display | S | `rating-badge`: wreath badge (`foundations/rating-badge.tsx`) |
| ✅ | high | Pagination dots | free | Navigation | S | `pagination-dots`: dot and line indicators (`application/pagination`) |
| ✅ | high | Radar chart | free | Charts | M | `radar-chart`, SVG (`application/charts`) |
| ✅ | high | Activity gauge | free | Charts | M | `activity-gauge`: concentric radial bars, SVG (`application/charts`) |
| ✅ | high | File upload item | free | Inputs | M | `file-upload-item`: list item with progress bar / fill, for UFileUpload's list (`application/file-upload`) |

## Assets

Priority **low**: optional mockups and brand-adjacent pieces.

| Done | Priority | Name | Tier | Group | Difficulty | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| ✅ | low | Credit card | free | Data display | S | `credit-card`: 13 visual types (`shared-assets/credit-card`) |
| ✅ | low | iPhone mockup | free | Foundations | S | `iphone-mockup` (`shared-assets/iphone-mockup`) |
| ❌ | low | QR code | free | Data display | S | `qr-code`; not planned: needs an extra QR library (`shared-assets/qr-code`) |
| ❌ | low | App store buttons | free | Buttons | S | `app-store-buttons`; not planned: the store badges are trademarks (`base/buttons/app-store-buttons.tsx`) |
