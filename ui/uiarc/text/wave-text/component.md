# Wave text

Vue port of Arc's [Wave text](https://uiarc.dev/components/wave-text) by Elia Kuratli (MIT, see `ui/uiarc/LICENSE`): every letter is a small spring. A wave runs through the line when it comes into view, entering it with the pointer sends a ripple out from that letter, and moving along it pushes a short swell.

## Props

| Prop | Type | Default |
| --- | --- | --- |
| `text` | `string`; lines break between words only | required |
| `as` | `'h1' \| 'h2' \| 'h3' \| 'h4' \| 'p' \| 'span' \| 'div'` | `'span'` |
| `variant` | `'wave' \| 'bounce' \| 'scatter'` | `'wave'` |
| `trigger` | `'hover' \| 'in-view' \| 'both' \| 'manual'` | `'both'` |
| `amplitude` | peak lift as a fraction of the font size | `0.4` |
| `stagger` | seconds between neighbouring letters | `0.032` |
| `color` | CSS colour at the top of the travel | `var(--arc-accent)` |

Exposes `play(from = 0)`, which sends a wave outward from a letter.

## Accessibility

Screen readers get the text once from a visually hidden copy. It adds no tab stops, and reduced motion turns every wave off.

## Differences from the original

- **Rest:** in the original a letter that bounced stays pressed about 3% and its loop never stops. Here it comes to rest, and so does the loop.
- **Frame rate:** the springs move in steps of about 1/360 s, so the height is the same on 60 and 120 Hz screens.
- **Touch:** a finger dragged along the text is followed letter by letter; the original keeps to the first letter it touched.
- **Selecting** copies the text once, not twice.
- `className` and `style` are Vue's own `class` and `style`.

## Limits

Made for headings of up to about 40 letters. Every letter is an element of its own, so there is no kerning between letters.
