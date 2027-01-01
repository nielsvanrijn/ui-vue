# Theme switch split

Port of [Split](https://uiarc.dev/components/theme-switch-split) from Arc by Elia Kuratli (MIT, `registry/components/theme-switch/`).

A theme button that opens the next appearance over the page from a seam in the middle. The button is [`ThemeSwitch.vue`](../ThemeSwitch.vue), shared with [Rise](../theme-switch-rise/); the page transition is [`theme-transition.ts`](../theme-transition.ts).

```vue
<script setup lang="ts">
const { theme, change } = usePageTheme()
</script>

<template>
  <ThemeSwitch :theme="theme" variant="split" @theme-change="change" />
</template>
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `theme` | required | `'light'` or `'dark'`; drives the icon and `aria-pressed` |
| `variant` | `'reveal'` | `'reveal'`, `'eclipse'`, `'split'` or `'rise'`: the icons with their small move, and the name passed on |
| `label` | "Switch to dark mode" / "Switch to light mode" | Accessible name |
| `iconOnly` | `false` | A 38px square without the text |

Emits `themeChange(next, variant, trigger)`.

## Page transition

- `usePageTheme()` reads the theme from the `dark` class on `<html>` after mount, follows it when something else changes it, and gives `change` to switch it.
- `runThemeTransition(next, variant)` does the switch with a view transition. `split` opens a strip of 2% of the height in the middle to the top and bottom in 380ms.
- Without View Transitions, with reduced motion and for `reveal` and `eclipse` it switches at once.
- The styles hang on `data-arc-theme` on `<html>`, which is only there while this transition runs. They are in `ThemeSwitch.vue`.

## Keyboard

Enter and Space switch the theme.

## Differences from the original

- **Page transition:** Arc leaves it to the app and its repository does not hold it. This one is our own, after frames of the public page.
- **`onThemeChange`** is the emit `themeChange`.
- **Icon:** Arc's docs mention a nudge of the icon in dark mode. Its code and preview do not have it, and neither has this.

## Limits

- The browser takes no clicks while the page moves, so a second click within that time does nothing; the keyboard does work and turns it around.
- Parts of the page with their own `view-transition-name` cross-fade on top, as they do in any view transition.
- Not tested in Firefox or on a real phone.
