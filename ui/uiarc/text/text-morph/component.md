# Text morph

Vue port of Arc's [Text morph](https://uiarc.dev/components/text-morph) by Elia Kuratli (MIT, see `ui/uiarc/LICENSE`): a short label that turns into the next one. Letters match by character and occurrence; shared letters glide, new ones sharpen in, others fade, and the width follows on the same curve.

## Props

| Prop | Type | Default |
| --- | --- | --- |
| `text` | `string`, one short line | required |
| `as` | `'span' \| 'div' \| 'p' \| 'strong' \| 'h1' \| 'h2' \| 'h3'` | `'span'` |

## Accessibility

Screen readers get the plain label from a visually hidden copy. It does not announce changes: wrap it in your own `aria-live` region if they matter. Reduced motion swaps the label at once.

## Differences from the original

- `children` is the `text` prop.
- The spring is the same curve as a fixed 360 ms easing. A change halfway goes on from where the letters are, but without their speed.
- A letter that returns while it is still fading out comes in anew.

## Limits

The label never wraps. Every letter is an element of its own, so there is no kerning between letters; keep labels to a few words.
