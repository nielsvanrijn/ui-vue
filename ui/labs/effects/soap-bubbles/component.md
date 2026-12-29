# Soap bubbles

Soap film with real interference colours, in two components that share one renderer.

- `BubbleButton`: a real `<button>` that is a bubble round its label. A press dents it; on release it tears from that point into mist and a new bubble grows back.
- `SoapBubbles`: a wrapper that blows bubbles from the upper edge of any element. They neck off, wobble once, float up and pop one by one.

```vue
<BubbleButton label="Start" icon="i-lucide-play" @click="start" />
<BubbleButton icon="i-lucide-rotate-ccw" aria-label="Back 15 seconds" @click="back" />

<SoapBubbles ref="bubbles">
  <UButton label="Say thanks" @click="bubbles?.trigger()" />
</SoapBubbles>
```

## BubbleButton

Presets: `soft` (default) pops into mist and is back in about a second; `light` has less mist and is back in half a second, for frequent use; `grand` has more mist, and three small bubbles escape.

| Prop | Default | |
| --- | --- | --- |
| `label`, `icon` | – | Content; the default slot and the `icon` slot replace them. Only an icon makes it round, and needs an `aria-label` |
| `size` | `52` | Height in px; the padding and text follow it |
| `triggerOn` | – | Pops whenever this value changes |
| `preset` | `'soft'` | |
| `color` | natural film | One CSS colour as a tint of the film |
| `intensity` | `1` | Strength of the film, 0–2 |
| `seed` | – | Repeats the same film |
| `spread` | `56` | Room in px around the button for the mist |
| `type` | `'button'` | |
| `disabled` | `false` | Fainter film that stands still |

Other attributes and listeners go to the `<button>`. Events `pop`, `start` (it pops) and `end` (the new bubble is there). Exposed: `trigger(origin?, { preset, color, intensity })` and `pop()`, which pop it without a click, and `focus()`.

The click is the browser's own, so Enter, Space, forms and assistive tech work as with any button. The label never disappears, and a click while the bubble is away or growing counts as usual.

## SoapBubbles

Presets: `soft` (default) blows 6 bubbles up to 46 px; `light` 3 up to 24 px, for frequent use; `grand` 12 up to 70 px, longer in the air.

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes |
| `preset` | `'soft'` | Preset for `triggerOn` and for `trigger()` without one |
| `color` | natural film | One CSS colour as a tint of the film |
| `colors` | – | Several tints, one per bubble; goes before `color` |
| `intensity` | `1` | Strength of the film, 0–2 |
| `count` | per preset | Number of bubbles, up to 16 |
| `size` | per preset | Width in px of the largest bubble |
| `seed` | – | Repeats the same bubbles, for an element of the same size |
| `spread` | `280` | Room in px above the element, up to what clips it; a bubble pops when it gets there |
| `hold` | `false` | Keeps blowing after a trigger, until `release()` or until this turns false |
| `target` | first element | Selector inside the slot of the element they come from |
| `disabled` | `false` | Ignore triggers |

Events `start`, `end` and `pop` (per bubble). Exposed: `trigger(origin?, { preset, color, colors, intensity, count, size, seed, hold, target })` with `origin` in client coordinates (default: the last press within 800 ms, else the middle), `pop()` and `release()`.

Clicking a bubble pops it from the point of the click. The canvas never takes the click itself, so what lies behind gets it too.

## Lighter version

On a slow device (`ui/device.ts`) the film and its colours stay the same, but:

- The canvas has at most 1.5 px per layout px instead of 2, and there are at most 60 pictures a second.
- A pop leaves half the droplets, each a little larger.
- The presets blow a quarter fewer bubbles, rounded up; a `count` of your own is kept. `hold` blows them a quarter less often.

`SoapBubbles` picks its version when it starts to blow, `BubbleButton` when it comes into view or rests. Without WebGL2 the plain drawing follows the same limits. The numbers are in `support.ts`.

## Notes

- `film.ts` draws the film: the colours are the interference of white light in a film that is thin at the top and thicker below, for the angle at which each point is seen. Front and back both show, each with the same window mirrored in it. Under a finger the film gets thinner, which bends the colour bands round it.
- `mist.ts`: the film tears from one point; the opening runs round and droplets leave along its edge.
- All instances share one WebGL2 context and copy their part onto their own 2D canvas. `SoapBubbles` releases it while idle; `BubbleButton` draws 20 times a second at rest and releases it out of sight. Without WebGL2 both are drawn clear with a coloured rim.
- With `prefers-reduced-motion: reduce` the blown bubbles hang still above the element and fade in and out; the button's film stands still and dims for a moment on a click.
