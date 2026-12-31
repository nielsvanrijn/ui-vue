# Dot matrix loader

Own build after the public page and docs of Arc's [Dot matrix loader](https://uiarc.dev/components/dot-matrix-loader) by Elia Kuratli; it holds none of the Arc Pro source.
Method: the opacity of every dot in the public preview, frame by frame, for each pattern, fill and result, and screenshots side by side (dark and light at 1440, dark at 390).

## Props

| Prop | Type | Default |
| --- | --- | --- |
| `variant` | `'wave' \| 'spiral' \| 'rain' \| 'ripple' \| 'snake' \| 'scan' \| 'bars' \| 'spin'` | `'wave'` |
| `state` | `'loading' \| 'success' \| 'error'` | `'loading'` |
| `progress` | `number`, 0 to 1 | none: the amount is unknown |
| `size` | `number` | `48` |
| `accent` | CSS colour | `var(--arc-accent)` |
| `label` / `successLabel` / `errorLabel` | `string` | `'Loading'` / `'Done'` / `'Failed'` |
| `decorative` | `boolean` | `false` |

`--dot-matrix-success` and `--dot-matrix-error` change the colours of the results.

## Behaviour

- Every change goes on from the dots as they are: pattern to fill, fill to glyph, one variant to another.
- The loop rests out of view and stops once a check or cross has settled. With reduced motion one pose breathes slowly.
- While loading it is a `progressbar`; once resolved an `img` and a polite live region with the result.

## Differences from the original

- **Stagger and shake:** Arc's docs describe a check drawn dot by dot and a cross that shakes. The live preview does neither (all dots cross over at once), and this follows the preview.
- **Spiral, rain and scan** are not in the public preview, so they follow the words of the docs only.
- **Snake** is called Orbit in Arc's demo.
- **Grid:** always 5 by 5, not the 7 by 7 of Arc v1.
- `className` and `style` are Vue's own `class` and `style`.
- **Demo:** our own texts and figures; the replay icon is Lucide's.
