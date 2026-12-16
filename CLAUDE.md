# ui-vue

A collection of Vue components on Nuxt UI v4, with a Nuxt docs site in `app/`. See README.md for the layout.

## Rules for components in `ui/`

- They must run in plain Vue too: import everything from `vue` explicitly, never rely on Nuxt auto-imports or Nuxt-only APIs (`useFetch`, `NuxtLink`, `useState`, …). Nuxt UI components (`UButton`, `UIcon`, …) are fine: they resolve in both.
- Style with Tailwind and Nuxt UI's semantic tokens (`text-muted`, `bg-elevated`, `border-default`, `text-error`, …) so light/dark and the app's theme follow. Keyframes and pseudo-elements go in a plain `<style>` block with a short component-specific class prefix.
- Icons are Iconify names (`i-lucide-*`), as an `icon` prop with a slot to override.
- Timers, observers and DOM measuring start in `onMounted` (SSR-safe) and stop on unmount.
- Prop defaults that need helpers: put the helpers in a separate `<script lang="ts">` block.
- Controlled state follows Vue: `defaultOpen` plus `v-model:open` (`open` defaults to `undefined`).
- Every folder has a `meta.ts` and a `demo.vue`; demos import components relatively.

## Porting from affectUI

- Source of free items: https://github.com/flohoeller/affectui (`components/`, `motion/`, `illustrations/`, `blocks/`); docs per item in `skills/affectui/references/items/<slug>.md`.
- Use the **clean** style everywhere: port from `<slug>-clean.tsx` and read `<slug>-clean.md` where it exists, and compare with affectui.com's default (Clean) preview.
- Keep the behaviour, props, keyboard and accessibility of the original; translate React patterns (`onX` props → emits, or an `onX` prop when its presence changes the UI; `children` → slots).
- The app font is Inter (as on affectui.com); use the original's font sizes as they are.
- The theme matches affectui.com: neutral is zinc (dark cards as `color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%)` give its #1c1c1f), and text / text-highlighted are #0a0a0a / #000 in light and #ededed / #fff in dark. Build colours on these tokens.
- Brand logos: the Iconify sets `i-logos-*`, `i-simple-icons-*` and `i-selfhst-*` are installed.
- Pro items: build from the `.md` docs only, never from code scraped from affectui.com or replica repos. Set `tier: 'pro'`.

Run `pnpm typecheck` after changes.
