# Liquid tab bar

Own build after the public page and docs of Arc's [Liquid tab bar](https://uiarc.dev/components/liquid-tab-bar) by Elia Kuratli; it holds none of the Arc Pro source.
Method: edges of the lens, tab widths and label opacity of the public preview, frame by frame, during keys, clicks, hover, slow drags, throws and pulls past the ends, next to ours; screenshots side by side (dark and light at 1440, dark at 390).

The lens is a `clip-path` over an inverted copy of the tabs. There is no blur or SVG filter in it, in the original either, so it looks the same in Safari.

```vue
<LiquidTabBar id="nav" v-model:value="tab" :tabs="[
  { value: 'home', label: 'Home', icon: 'i-hugeicons-home-01' },
  { value: 'inbox', label: 'Inbox', icon: 'i-hugeicons-bubble-chat', badge: 2, badgeLabel: '2 unread' },
]" />
<section :id="liquidPanelId('nav', tab)" role="tabpanel" :aria-labelledby="liquidTabId('nav', tab)" />
```

## Props

| Prop | Type | Default |
| --- | --- | --- |
| `tabs` | `{ value, label, icon, activeIcon?, badge?, badgeLabel? }[]` | required |
| `v-model:value` | `string` | required |
| `labels` | `'active' \| 'always' \| 'none'` | `'active'` |
| `label` | `string` | `'Sections'` |
| `id` | `string` | generated |

`icon` and `activeIcon` are Iconify names; the slot `icon` (`{ tab, active }`) replaces them. `liquidTabId(id, value)` and `liquidPanelId(id, value)` are exported from `LiquidTabBar.vue`.

## Keyboard

The left and right arrows select the previous or next tab and wrap at the ends; Home and End select the first and last.

## Differences from the original

- **React → Vue:** `value` with `onValueChange` is `v-model:value`, icon nodes are Iconify names or the slot `icon`, `className` is Vue's `class`.
- **Icons in the lens:** the docs say that an icon fills in by default, but in the live preview the icons stay outlined. The component follows the docs; the demo sets `activeIcon` to the same outline, as the preview looks.
- **Demo:** a reading app of our own. "All labels" is hidden where the bar would not fit, as in the preview.

## Limits

- Every tab is drawn twice; keep them to a handful.
- The bar does not scroll or wrap: use `labels="none"` where four open labels do not fit.
- The reach of a throw (0.14 seconds of its speed) is derived from where throws of the preview landed.
