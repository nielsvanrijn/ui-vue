# Text shimmer

Vue port of Arc's [Text shimmer](https://uiarc.dev/components/text-shimmer) by Elia Kuratli (MIT, see `ui/uiarc/LICENSE`): a status line with a light that passes over it while work goes on. When `active` turns false the light glides off and the text becomes solid.

## Props

| Prop | Type | Default |
| --- | --- | --- |
| `text` | `string`, one short line | required |
| `active` | `boolean` | `true` |
| `duration` | seconds for one sweep | `1.8` |
| `as` | `'span' \| 'p' \| 'div' \| 'h2' \| 'h3' \| 'h4'` | `'span'` |

`--text-shimmer-highlight` and `--text-shimmer-base` change the colours; without them the light is the text colour over muted text.

## Behaviour

- A new `text` fades in while the line moves to its width, so text after it does not jump.
- The sweep rests out of view and in a hidden tab, and goes on where it stopped.
- `aria-busy` is set while active. Announce the result from your own live region, as the demo does.
- Reduced motion stops the sweep and swaps texts at once.

## Differences from the original

- `children` is the `text` prop.
- The sweep is a CSS animation of a registered custom property instead of a script, so it also runs before hydration.
- Changing `duration` during a sweep moves the light; the original goes on from the same place.
