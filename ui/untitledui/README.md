# untitledui

The distinctive components of [Untitled UI React](https://github.com/untitleduico/react) (open-source, MIT), rebuilt for Vue on Nuxt UI. Pieces Nuxt UI already covers (buttons, inputs, selects, tabs, modals, tables, date pickers, …) are left out; the plan and status are in [`TODO.md`](./TODO.md).

## Theme

Import [`theme.css`](./theme.css) once after Nuxt UI's CSS and put the class `uui-theme` on an ancestor of the components (the docs site does this on the collection's pages). It maps Untitled UI's look onto Nuxt UI's tokens inside that scope only:

| Untitled UI | Nuxt UI |
| --- | --- |
| brand (purple, 600 = #7F56D9) | `primary` (`--ui-primary` is 600 in light, 500 in dark) |
| text-primary / -secondary / -tertiary / -quaternary, placeholder | `text-highlighted` / `text-toned` / `text-muted` / `text-dimmed` |
| bg-primary / -secondary / -tertiary / -quaternary | `bg-default` / `bg-muted` / `bg-elevated` / `bg-accented` |
| border-secondary / -tertiary / -primary | `border-default` / `border-muted` / `border-accented` |
| error / warning / success | `error` / `warning` / `success` (red, yellow, green as in Nuxt UI's defaults) |
| utility-<hue>-50…700 | `var(--uui-<hue>-<shade>)`, inverted in dark mode |

It also adds `text-md`, `text-display-xs`…`text-display-2xl` and `shadow-skeuomorphic` / `shadow-xs-skeuomorphic`. Tailwind's own `text-xs`/`text-xl` and `shadow-sm`… keep Tailwind's values; where Untitled's differ, write them out (e.g. `text-xl/7.5`).

## Icons

Lucide (`i-lucide-*`) stands in for Untitled UI's icons: the `@untitledui/icons` package says MIT in `package.json`, but its `LICENSE` forbids redistributing the icons, so they are not shipped here.

## Notice

This is an unofficial, AI-made remake of components from the open-source Untitled UI React repository, rebuilt for Vue and Nuxt UI. It is not affiliated with or endorsed by Untitled UI. The components are ported under its MIT license (© 2025 Untitled UI), kept in [`LICENSE`](./LICENSE); Untitled UI PRO is not used. If you like these designs, please support the official [Untitled UI](https://www.untitledui.com).
