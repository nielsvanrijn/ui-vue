# Text reveal

Vue port of Arc's [Text reveal](https://uiarc.dev/components/text-reveal) by Elia Kuratli (MIT, see `ui/uiarc/LICENSE`): a headline whose words rise from behind a soft edge, one after the other, while they sharpen. Pure CSS, so it starts on first paint and never waits for scripts.

## Props

| Prop | Type | Default |
| --- | --- | --- |
| `text` | `string`; `\n` is a line break | required |
| `as` | `'h1' \| 'h2' \| 'h3' \| 'p'` | `'h2'` |
| `delay` | seconds before the first word | `0` |

It plays once per mount; change its `key` to replay it. `class` and `id` go to the element, and classes win over its own 24ch width, colour and balanced wrapping.

## Accessibility

A heading has the sentence as its `aria-label`; a `p` has a visually hidden copy. The words themselves are hidden from assistive technology. With reduced motion the text is there at once.

## Differences from the original

- The colour is Nuxt UI's highlighted text, and the font the app's own instead of Geist.
- Replay in the demo mounts the headline again.
