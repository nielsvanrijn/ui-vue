# Cover flow

Own build after the public page and docs of Arc's [Cover flow](https://uiarc.dev/components/cover-flow) by Elia Kuratli; it holds none of the Arc Pro source.
Method: place, turn, shade and opacity of every card at twenty container widths and during a key press, drag, flick, throw, overscroll and sideways scroll of the public preview, against ours; screenshots side by side (dark and light at 1440, dark at 390).

## Props

| Prop | Type | Default |
| --- | --- | --- |
| `items` | `{ id, title, subtitle?, meta?, image, imagePosition?, alt? }[]` | required |
| `label` | `string` | required |
| `v-model:index` | `number` | |
| `defaultIndex` | `number` | `0` |

The slot `caption` (`{ item, index }`) replaces the text under the rail. Extra fields on your items come back in it, typed. Every caption is rendered so that the height never jumps; only the front one is visible.

## Keyboard

With focus on the rail: the left and right arrows step one card, Home and End go to the ends.

## Differences from the original

- **React → Vue:** `index` and `onIndexChange` are `v-model:index`, `renderCaption` is the slot `caption`, `className` is Vue's `class`.
- **Preview over docs:** where Arc's docs and its live preview differ, ours follows the preview. Cards are 31% of the container (up to 228px) with two on either side, or 54% with one on either side up to 520px; pictures do not drift inside their frame; the caption fades without rising; with reduced motion the side cards stay turned.
- **Focus:** the rail is a named group. A click on a dot moves focus to the rail, so the arrows work from there.
- **Meta:** the default caption shows `meta` after the subtitle; the preview has no example of it.
- **Demo:** our own walks. The seven landscapes are drawn with a terrain shader made for this demo.

## Limits

- Every card is in the page, so keep the list to a few dozen.
- A release adds 0.3 seconds of its speed; a sideways scroll adds less, because a trackpad brings its own momentum. The second is set by feel, not measured on a trackpad.
