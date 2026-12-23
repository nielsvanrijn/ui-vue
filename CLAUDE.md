# ui-vue

A collection of Vue components on Nuxt UI v4, with a Nuxt docs site in `app/`. See README.md for the layout.

## Rules for components in `ui/`

- They must run in plain Vue too: import everything from `vue` explicitly, never rely on Nuxt auto-imports or Nuxt-only APIs (`useFetch`, `NuxtLink`, `useState`, …). Nuxt UI components (`UButton`, `UIcon`, …) are fine: they resolve in both.
- Style with Tailwind and Nuxt UI's semantic tokens (`text-muted`, `bg-elevated`, `border-default`, `text-error`, …) so light/dark and the app's theme follow. Keyframes and pseudo-elements go in a plain `<style>` block with a short component-specific class prefix.
- Icons are Iconify names (`i-lucide-*`), as an `icon` prop with a slot to override.
- Icon stroke widths: set `--icon-stroke` in the component's style (see `ui/icons.css`), not hand-written SVGs.
- Timers, observers and DOM measuring start in `onMounted` (SSR-safe) and stop on unmount.
- Prop defaults that need helpers: put the helpers in a separate `<script lang="ts">` block.
- Controlled state follows Vue: `defaultOpen` plus `v-model:open` (`open` defaults to `undefined`).
- Every folder has a `meta.ts` and a `demo.vue`; demos import components relatively.

## Porting

- The `ui/agentui/` collection is an unofficial remake of affectUI (https://www.affectui.com) by Florian Höller; free items are MIT ports, pro items are rebuilt from the public docs and rendered pages. Naming and linking affectUI for credit is fine; never imply it is official or endorsed, never use its logo. Source details: `CLAUDE.local.md`.
- Use the **clean** style everywhere: port from the clean variant of each item and compare with the original's default (Clean) preview.
- Keep the behaviour, props, keyboard and accessibility of the original; translate React patterns (`onX` props → emits, or an `onX` prop when its presence changes the UI; `children` → slots).
- The app font is Inter (as on the original site); use the original's font sizes as they are.
- The theme follows the original site: neutral is zinc (dark cards as `color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%)` give #1c1c1f), and text / text-highlighted are #0a0a0a / #000 in light and #ededed / #fff in dark. Build colours on these tokens.
- Brand logos: the Iconify sets `i-logos-*`, `i-simple-icons-*` and `i-selfhst-*` are installed.
- Icons: use `i-hugeicons-*` where the original draws Hugeicons, otherwise `i-lucide-*`.
- Pro items: build from the public `.md` docs only, never from scraped or replica code. Set `tier: 'pro'`.
- Collection code lives in `ui/agentui/`; keep `ui/agentui/LICENSE` as it is.

Run `pnpm typecheck` after changes.
