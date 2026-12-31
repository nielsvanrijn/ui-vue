# Carousel

Port of [Carousel](https://uiarc.dev/components/carousel) from Arc by Elia Kuratli (MIT, `registry/components/carousel/`).

A row of slides with the active one in the centre, moved by drag, flick, trackpad swipe, arrow keys, a click on a neighbour, or the controls. Neighbours shrink to 90% and dim to 50% with their distance, and the indicator stretches into a pill along with the track. With `interval` there is a play button, and the pill runs out as the time passes.

```vue
<Carousel label="From the autumn collection" slide-size="min(74cqw, 256px)" :interval="5000">
  <article v-for="p in products" :key="p.id">…</article>
</Carousel>
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `label` | required | Names the carousel for screen readers |
| default slot | required | One element per slide; `v-for` and `v-if` work |
| `v-model:index` | | The active slide |
| `defaultIndex` | `0` | Slide at the start without `v-model:index` |
| `slideSize` | `min(80cqw, 340px)` | Width of a slide; `cqw` is a share of the carousel |
| `slideLabel` | `"2 of 5"` | `(index, count) => string`, for the slide and its indicator |
| `interval` | | Milliseconds per slide; adds the play button |
| `autoplay` | `false` | Starts rotating on mount |

The gap is `--carousel-gap` (1rem).

## Keyboard

Left and right go to the previous or next slide, Home and End to the first or last. Tab moves between the slides, the play button, the active indicator and the arrows.

## Accessibility

A section with `aria-roledescription="carousel"`, slides as tab panels and indicators as tabs. Inactive slides are `inert`. Changes are announced, except while rotating. Rotation waits during hover, keyboard focus and drag, out of view and in a hidden tab, and is off with reduced motion.

## Differences from the original

- `index` with `onIndexChange` is `v-model:index`, `children` is the default slot, `className` is a plain `class`.
- Motion's springs are `ui/uiarc/spring.ts`, with the same stiffness and damping. Slides and dots read one `--near` variable each.
- The original passes the release velocity to a spring that ignores it, so its track leaves from rest. This one does the same; the velocity decides which slide it lands on.
- When a parent does not take over a new index, the track glides back to the parent's slide.
- The demo's pictures are drawn in SVG (`ProductArt.vue`), not photos.

## Limits

- All slides stay mounted; keep the set short.
- The slot is read reactively: in a hand-written render function its content must come from reactive state.
