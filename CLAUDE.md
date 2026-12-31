# ui-vue

A collection of Vue components on Nuxt UI v4, with a Nuxt docs site in `app/`. See README.md for the layout.

## Rules for components in `ui/`

- They must run in plain Vue too: import everything from `vue` explicitly, never rely on Nuxt auto-imports or Nuxt-only APIs (`useFetch`, `NuxtLink`, `useState`, …). Nuxt UI components (`UButton`, `UIcon`, …) are fine: they resolve in both.
- Style with Tailwind and Nuxt UI's semantic tokens (`text-muted`, `bg-elevated`, `border-default`, `text-error`, …) so light/dark and the app's theme follow. Keyframes and pseudo-elements go in a plain `<style>` block with a short component-specific class prefix.
- Icons are Iconify names (`i-lucide-*`), as an `icon` prop with a slot to override.
- Icon stroke widths: set `--icon-stroke` in the component's style (see `ui/icons.css`), not hand-written SVGs.
- Timers, observers and DOM measuring start in `onMounted` (SSR-safe) and stop on unmount.
- Endless loops and clocks use `ui/motion.ts` (`useTicker`, `useOnScreen`): they rest out of view and tick no faster than what they show. The site pauses endless CSS keyframes itself.
- Heavy effects have a lighter version for slow devices through `ui/device.ts`: `levelOf(support)` or `useLevel`, `watchPace()` while drawing at full rate, and the same `support` in `meta.ts` for the notice. Compare with `?speed=low`. Never test the user agent.
- Prop defaults that need helpers: put the helpers in a separate `<script lang="ts">` block.
- Controlled state follows Vue: `defaultOpen` plus `v-model:open` (`open` defaults to `undefined`).
- Every folder has a `meta.ts` and a `demo.vue`; demos import components relatively.

## Porting agentui

- The `ui/agentui/` collection is an unofficial remake of affectUI (https://www.affectui.com) by Florian Höller; free items are MIT ports, pro items are rebuilt from the public docs and rendered pages. Naming and linking affectUI for credit is fine; never imply it is official or endorsed, never use its logo. Source details: `CLAUDE.local.md`.
- Use the **clean** style everywhere: port from the clean variant of each item and compare with the original's default (Clean) preview.
- Keep the behaviour, props, keyboard and accessibility of the original; translate React patterns (`onX` props → emits, or an `onX` prop when its presence changes the UI; `children` → slots).
- The app font is Inter (as on the original site); use the original's font sizes as they are.
- The theme follows the original site: neutral is zinc (dark cards as `color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%)` give #1c1c1f), and text / text-highlighted are #0a0a0a / #000 in light and #ededed / #fff in dark. Build colours on these tokens.
- Brand logos: the Iconify sets `i-logos-*`, `i-simple-icons-*` and `i-selfhst-*` are installed.
- Icons: use `i-hugeicons-*` where the original draws Hugeicons, otherwise `i-lucide-*`.
- Pro items: build from the public `.md` docs only, never from scraped or replica code. Set `tier: 'pro'`.
- Collection code lives in `ui/agentui/`; keep `ui/agentui/LICENSE` as it is.

## Porting untitledui

- `ui/untitledui/` is an unofficial remake of the open-source Untitled UI React repo (https://github.com/untitleduico/react, MIT, © 2025 Untitled UI). Port from that repo only, never from Untitled UI PRO or the paid site's code; compare with the free previews at https://www.untitledui.com/react/components/<name> in dark and light. Credit by name and link is fine; never imply it is official, never use Untitled UI's logo. Keep `ui/untitledui/LICENSE` as it is.
- Scope: only items without a close Nuxt UI component; the plan and status are in `ui/untitledui/TODO.md` (update the row when an item is done). Each item gets `meta.ts`, `demo.vue` and `component.md` (comparison report), like agentui.
- Theme: `ui/untitledui/theme.css`, scoped by the class `uui-theme` (set through `theme` in `collection.ts` on the collection's pages and stages). Never copy Untitled's classes verbatim: `text-primary`, `bg-primary`, `border-primary`, `bg-secondary` mean neutral greys there but brand colour in Nuxt UI. Map them with the table in `ui/untitledui/README.md`; their brand solid is `primary-600`. Utility hues for badges and avatars are `var(--uui-<hue>-<shade>)`.
- Type scale: `text-md` and `text-display-*` exist; where Untitled's `text-xs`/`text-xl` line heights differ from Tailwind's, write them out (`text-xs/4.5`, `text-xl/7.5`).
- Icons: `@untitledui/icons` is not MIT (its LICENSE forbids redistribution), so use the closest `i-lucide-*` icon; stroke widths through `--icon-stroke` as elsewhere (Untitled's are 2, `sm` featured icons 2.25). Brand marks only as `i-logos-*` / `i-simple-icons-*`.
- Use the original's markup sizes as they are; pseudo-elements and masks go in the component's `<style>` block with a short prefix.

## Porting librariesdev

- `ui/librariesdev/` is an unofficial Vue port of the nine MIT libraries in https://github.com/Jakubantalik/Libraries.dev (© 2026 Jakub Antalik). Port from that repo's `packages/<name>/src` only. Never use the on-device models or their kits (Magnetic UI, Voice position, Mood recognition: a separate Model License), Pro or Studio content, or their logo and site artwork. Credit by name and link is fine; never imply it is official. Keep `ui/librariesdev/LICENSE` and liquid metal's `LICENSE-APACHE` and `NOTICE` (Paper Shaders, Apache-2.0) as they are.
- Copy the framework-free engine files as they are, with their own formatting and comments, so they can be diffed against the original; change only what TypeScript or Vue needs. Rewrite only the React files, in this repo's style.
- `children` and node props become slots, refs become `defineExpose`, callbacks become emits; other props keep their names and defaults (give optional booleans an explicit `undefined` default).
- Demos show our own content, not copies of the original's scenes. The plan and status are in `ui/librariesdev/TODO.md`; `component.md` lists the props and every difference from the original.

## Porting uiarc

- `ui/uiarc/` is an unofficial Vue remake of components from Arc (https://uiarc.dev) by Elia Kuratli. Only items without a close Nuxt UI component, picked by the user.
- Free items (`Access: Free, open source`) are ports of https://github.com/kuratlielia/uiarc (MIT, `registry/components/<slug>/`). Items of Arc Pro are written from scratch from the public page and its `/markdown` docs only, with `tier: 'pro'`; never from Pro source, the Pro registry or a repo that reconstructs it.
- Stay as close as possible to the original's look, sizes, motion, props, keyboard and accessibility. Only names, texts, figures and pictures in the demo are our own. The maker agreed to the Pro remakes being online on two conditions: the notice says the collection is purely inspiration, and it links to the original repo. Keep both in `collection.ts` and the READMEs. Never imply it is official, never use Arc's logo. Keep `ui/uiarc/LICENSE` as it is.
- Surfaces, text and borders map to Nuxt UI's tokens (`--surface` is `bg-default`, `--surface-muted` `bg-muted`, `--foreground` `text-highlighted`, `--text-secondary` `text-toned`, `--text-muted` `text-muted`, `--border` `border-default`). Accent, series, tones, shadows and easings are `--arc-*` in `ui/uiarc/theme.css`; springs in script use `ui/uiarc/spring.ts`.

Run `pnpm typecheck` after changes.
