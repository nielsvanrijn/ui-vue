# ui-vue

A collection of Vue UI components I come across, rebuilt on [Nuxt UI](https://ui.nuxt.com). Every component works in Nuxt and in plain Vue (with `@nuxt/ui/vite`).

```bash
pnpm install
pnpm dev        # docs site with a live demo and the source of every component
pnpm typecheck
```

## Layout

```
ui/<collection>/collection.ts   # name, description, source, licence and credit shown on the site
ui/<collection>/<category>/<slug>/
  Component.vue   # one or more components, plus helpers (.ts)
  demo.vue        # the live demo on the docs site
  meta.ts         # name, description, category, tier
app/              # the Nuxt docs site; it finds components through meta.ts
```

## Card previews

The cards on a collection page show a still of the item's demo, in dark and light, from `public/previews/<collection>/<slug>-{dark,light}.webp`. [`scripts/previews.mjs`](./scripts/previews.mjs) takes them with Playwright from the running dev server and writes `app/assets/previews.json`, which tells the cards which items have one; an item without a preview shows its description instead.

```bash
pnpm dev --port 3120                     # in another terminal
pnpm previews                            # items that have no preview yet
pnpm previews --only labs                # a collection, a slug or collection/slug
pnpm previews --only agentui/screens     # one category folder; separate more with commas
pnpm previews --only agentui/button --force   # take it again
```

[`scripts/previews.config.mjs`](./scripts/previews.config.mjs) holds hints for items that need them: a moment to wait for, a settle time, a tighter frame for small demos or a fixed crop. The Screens are cropped to the top of their main column by default.

`--base <url>` points it at another server. Playwright is not a dependency: the script imports `playwright` (or `PLAYWRIGHT_MODULE`, a path to its `index.mjs`) and can use another Chromium through `PLAYWRIGHT_CHROMIUM`.

## Using a component

Copy its folder into your project. It needs Nuxt UI:

- **Nuxt**: `@nuxt/ui` in `modules`.
- **Vue + Vite**: the `ui()` plugin from `@nuxt/ui/vite` and `app.use(ui)` from `@nuxt/ui/vue-plugin`.

Files it imports from elsewhere in `ui/` (shown as `../…` in the docs' Code tab, such as the labs effects' shared `space.ts` and `clip.ts`) go along, at the same relative paths.

Add the folder to Tailwind's sources (`@source "../path/to/ui";`) so its classes are generated.

Import [`ui/icons.css`](./ui/icons.css) once after Nuxt UI's CSS: components set their icons' stroke width through it. In Nuxt, set `icon: { mode: 'svg' }` so icons render as inline SVG, as they do in plain Vue.

## Collections

| Collection | Contents |
| --- | --- |
| [`agentui`](./ui/agentui) | Components for agent and AI interfaces, plus general inputs, cards and navigation. An unofficial remake of [affectUI](https://www.affectui.com) by Florian Höller, see the notice below |
| [`untitledui`](./ui/untitledui) | The distinctive pieces of [Untitled UI React](https://github.com/untitleduico/react) that Nuxt UI lacks: featured icons, patterns, illustrations, badge groups, charts, mockups. Unofficial remake, see the notice below |
| [`librariesdev`](./ui/librariesdev) | The open-source UI effects of [Libraries.dev](https://github.com/Jakubantalik/Libraries.dev) by Jakub Antalik, for Vue: distortion waves, liquid metal, gooey, border beam, thinking orbs, bot avatars, voice visuals, image reveals. Unofficial port, see the notice below |
| [`uiarc`](./ui/uiarc) | A selection of charts, text effects, navigation, agent, media and input components after [Arc](https://uiarc.dev) by Elia Kuratli. Unofficial remake, see the notice below |
| [`labs`](./ui/labs) | Own experiments, designed and built here: interaction effects such as electric sparks |

The home page lists the collections; `/<collection>` shows one collection's categories and items with a text filter, and `/<collection>/<slug>` one item. The search button in the header (Cmd/Ctrl+K) finds items in every collection by name, collection, category, group and description.

## Notice

`agentui` is an unofficial, AI-made remake ("AI slop remake") of components from [affectUI](https://www.affectui.com) by Florian Höller, rebuilt for Vue and Nuxt UI. It is not affiliated with or endorsed by affectUI. The free components are ported under affectUI's MIT license (© 2026 Florian Höller). If you like these designs, please support the official affectUI.

`untitledui` is an unofficial, AI-made remake of components from the open-source [Untitled UI React](https://github.com/untitleduico/react) repository, rebuilt for Vue and Nuxt UI. It is not affiliated with or endorsed by Untitled UI. It is ported under that repository's MIT license (© 2025 Untitled UI); Untitled UI PRO is not used.

`librariesdev` is an unofficial, AI-made Vue port of the open-source React libraries of [Libraries.dev](https://github.com/Jakubantalik/Libraries.dev) by Jakub Antalik. It is not affiliated with or endorsed by Libraries.dev. It is ported under that repository's MIT license (© 2026 Jakub Antalik); the Pro content, the Studio and the on-device models are not used. Liquid metal also contains shaders from [Paper Shaders](https://github.com/paper-design/shaders), © Paper Design, Inc., under the Apache License 2.0; see [`NOTICE`](./ui/librariesdev/surfaces/liquid-metal/NOTICE).

`uiarc` is made purely as inspiration: an unofficial, AI-made Vue remake of components from [Arc](https://uiarc.dev) by Elia Kuratli; the original repository is [kuratlielia/uiarc](https://github.com/kuratlielia/uiarc). It is not affiliated with or endorsed by Arc. The free components are ported from that repository under its MIT license (© 2026 Elia Kuratli). The items labelled "Own build" are written from scratch after the public pages and contain no Arc Pro source. For the real thing, use the official Arc.

## License

My own code is MIT, see [`LICENSE`](./LICENSE); that includes everything in `ui/labs/`. `ui/agentui/` also contains ports of MIT-licensed code by Florian Höller; that code stays under its own MIT license, see [`ui/agentui/LICENSE`](./ui/agentui/LICENSE). `ui/untitledui/` likewise contains MIT-licensed code by Untitled UI, see [`ui/untitledui/LICENSE`](./ui/untitledui/LICENSE), `ui/uiarc/` code by Elia Kuratli, see [`ui/uiarc/LICENSE`](./ui/uiarc/LICENSE), and `ui/librariesdev/` code by Jakub Antalik, see [`ui/librariesdev/LICENSE`](./ui/librariesdev/LICENSE) (its liquid metal shaders are Paper Design's, Apache-2.0).

## Demo site

The `main` branch is published to GitHub Pages at https://nielsvanrijn.github.io/ui-vue/ by [`.github/workflows/pages.yml`](./.github/workflows/pages.yml). Every push to `main` deploys; work happens on `development`.

Turn the site on or off with the GitHub CLI:

```bash
scripts/pages.sh on      # enable Pages and deploy main
scripts/pages.sh off     # take the site down and stop deploying
scripts/pages.sh status
```

`off` sets the repository variable `PAGES_ENABLED` to `false`, which skips the workflow, and unpublishes the site. Locally, `NUXT_APP_BASE_URL=/ui-vue/ pnpm generate` builds the same static site into `.output/public`.
