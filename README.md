# ui-vue

A collection of Vue UI components I come across, rebuilt on [Nuxt UI](https://ui.nuxt.com). Every component works in Nuxt and in plain Vue (with `@nuxt/ui/vite`).

```bash
pnpm install
pnpm dev        # docs site with a live demo and the source of every component
pnpm typecheck
```

## Layout

```
ui/<collection>/<category>/<slug>/
  Component.vue   # one or more components, plus helpers (.ts)
  demo.vue        # the live demo on the docs site
  meta.ts         # name, description, category, tier, link to the original
app/              # the Nuxt docs site; it finds components through meta.ts
```

## Using a component

Copy its folder into your project. It needs Nuxt UI:

- **Nuxt**: `@nuxt/ui` in `modules`.
- **Vue + Vite**: the `ui()` plugin from `@nuxt/ui/vite` and `app.use(ui)` from `@nuxt/ui/vue-plugin`.

Add the folder to Tailwind's sources (`@source "../path/to/ui";`) so its classes are generated.

## Collections

| Collection | Original | License |
| --- | --- | --- |
| [`affectui`](./ui/affectui) | [affectUI](https://www.affectui.com) (React) | MIT – see [ui/affectui/LICENSE](./ui/affectui/LICENSE) |

## Demo site

The `main` branch is published to GitHub Pages at https://nielsvanrijn.github.io/ui-vue/ by [`.github/workflows/pages.yml`](./.github/workflows/pages.yml). Every push to `main` deploys; work happens on `development`.

Turn the site on or off with the GitHub CLI:

```bash
scripts/pages.sh on      # enable Pages and deploy main
scripts/pages.sh off     # take the site down and stop deploying
scripts/pages.sh status
```

`off` sets the repository variable `PAGES_ENABLED` to `false`, which skips the workflow, and unpublishes the site. Locally, `NUXT_APP_BASE_URL=/ui-vue/ pnpm generate` builds the same static site into `.output/public`.
