# Distortion waves

Port of [`distortion-waves`](https://github.com/Jakubantalik/Libraries.dev/tree/main/packages/distortion-waves) 0.1.0 by Jakub Antalik (MIT). A wave opens from a button, an edge or an avatar and carries one view into another, bending your own DOM as it passes.

```vue
<DistortionWave :revealed="sent" :source="button" class="w-92 overflow-hidden rounded-3xl bg-default">
  <Review />
  <template #revealed><Receipt /></template>
  <template #overlay>
    <button ref="button" @click="sent = true">Confirm</button>
  </template>
</DistortionWave>
```

## Slots

- default: the view that shows first. Give both views an opaque background.
- `revealed`: the view the wave leaves behind. Without it the wave passes over the first view.
- `overlay`: stays live and unbent above both views: the button that starts the wave, a spinner, a video.

## Props

| Prop | Default | |
| --- | --- | --- |
| `revealed` | – | Which view shows; a change runs the wave forwards or back. Leave it out to use `play()` |
| `type` | `'vertical'` | `vertical`, `horizontal` or `center` |
| `source` | the control last pressed | Element, component, `{ x, y, w, h }` or a function that returns one |
| `focus` | the last press | Point the front leans toward, in the element's CSS pixels |
| `palette` | the type's own | `colorful`, `green`, `ocean`, `sunset`, `mono`, `#RRGGBB` or a `Palette` |
| `waveStyle` | the type's own | Any of the wave's numbers (`WaveStyle` in `model.ts`) |
| `appearance` | `'auto'` | `light`, `dark`, or read from the background |
| `scale` | `'auto'` | CSS pixels per point |
| `cornerRadius` | the border radius | Radius the edge colour follows |
| `scrub` | – | Holds the wave at 0–1 of its run |
| `capture` | `true` | `false` draws only the colour; a function replaces the built-in picture |
| `live` | `true` | Whether the picture follows changes during a wave; `'animations'` also follows CSS animations |
| `prewarm` | `true` | Takes the first picture when the browser is idle |
| `resolution` | the display's | Canvas pixels per CSS pixel |
| `reducedMotion` | `'system'` | `always` or `never` crossfade instead |

Event `finish(revealed)`. Exposed: `play({ source, focus })`, `reverse()`, `reset()`, `prepare()`, `element` and `controller`.

## Differences from the original

- `children`, `revealedContent` and `overlay` are slots; `onFinish` is the `finish` event; `source` also takes a component or a function.
- `capture.ts` writes a border, outline or column rule width of 0 whenever that line has a style. Under Tailwind's reset (`border: 0 solid`) the original's picture gets a 3px border round every element.
- The other engine files are the original's, with only type assertions (`!`) added.

## Limits

- The wave bends a picture of the views: what animates inside them stands still while it passes. Images and fonts from another origin need CORS; iframes are left out; `data-dw-skip` leaves an element out.
- Without WebGL 2 and with reduced motion it is a crossfade.
- Checked in Chromium, dark and light at 1280 and dark at 390 wide.
