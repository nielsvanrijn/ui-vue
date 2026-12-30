# Border beam

Port of [`border-beam`](https://github.com/Jakubantalik/Libraries.dev/tree/main/packages/border-beam) 1.6.0 by Jakub Antalik (MIT). A glow that travels round a card, sweeps under a search bar or breathes behind a button while something is working.

```vue
<BorderBeam size="line" :active="searching" theme="auto">
  <div class="rounded-2xl bg-default p-4">…</div>
</BorderBeam>
```

The beam runs along the edge of its wrapper, a plain block element: give the wrapper the width (`class="w-full max-w-100"`, `w-fit`) and let the slot's first element fill it. Its corner radius is read from that element.

## Types

| `size` | |
| --- | --- |
| `md` | A beam travelling round the whole border |
| `sm` | The same, compact, for buttons and pills |
| `line` | A glow sweeping along the bottom edge |
| `pulse-inner` | Breathes inside the border |
| `pulse-outside` | Blooms outward behind the element, which needs an opaque background and its own 1px border |

`look="dither"` draws the same light as small square pixels on a canvas, with dust where it has been and lit pixels that fly to the pointer. Its code loads on first use.

## Props

| Prop | Default | |
| --- | --- | --- |
| `size` | `'md'` | See above |
| `look` | `'glow'` | `glow` or `dither` |
| `colorVariant` | `'colorful'` | `colorful`, `mono`, `ocean`, `sunset`, `forest`, `candy`, `ice` or `gold` |
| `theme` | `'dark'` | `dark`, `light`, or `auto` to follow the page |
| `active` | `true` | Fades the beam in and out |
| `done` | `false` | The work is finished: the light goes out, and returns on `false` |
| `mood` | – | Dither only: `calm`, `confused`, `frustrated`, `lost`, `away`, `null` or `{ mood, reaction }` with a reaction of 0–1 |
| `strength` | `1` | Opacity of the beam, 0–1; never of the content |
| `duration` | `1.96`, line `3.1`, pulses `2.3` | Seconds per turn, sweep or breath. The dither has its own per type |
| `borderRadius` | the element's | Pixels |
| `brightness` | per type | Glow only |
| `saturation` | per type | Glow only |
| `glowSize` | `1` | Glow only: multiplies every blur |
| `hueRange` | `30` | Glow only: degrees of hue drift, at most 13 for `line`; the pulses go full circle |
| `staticColors` | `false` | Glow only: no hue drift |
| `css` | – | Extra CSS after the beam's own; `{id}` becomes the instance's id |
| `success` | – | Dither only: a plug-in for the moment `done` plays (see below) |

Events `activate` (faded in) and `deactivate` (faded out). Exposed: `element`. Other attributes go to the wrapper.

The presets are exported too: `sizePresets`, `sizeThemePresets` and `themeColors` from `styles.ts`, `DITHER_PRESETS` (the package's `ditherPresets`) from `dither-presets.ts`, and the types from `types.ts`.

## Left out

`success` takes a plug-in from Libraries Pro. The hook and its types are part of the MIT source and are kept, but the Pro moments (Fall and Wave) are not included or imitated. Without a plug-in, `done` fades the light out.

## Differences from the original

- `children` is the default slot; `onActivate` and `onDeactivate` are events; `className` and `style` are ordinary attributes.
- The generated `<style>` sits inside the wrapper, after the content, instead of next to it. The component has one root, and the styles leave the page with it. Every instance has its own, with ids from `useId`, so server and client agree.
- `theme="auto"` follows a `dark` or `light` class on `<html>` and only then the system setting. It starts dark on the server and corrects itself on mount.
- The forest, candy, ice and gold palettes work in `line` and `sm`. The original has invalid colours there (`rgba(46, 160, 90,, 0.48)`), so the browser drops those layers.
- Only the beam's own animations count as faded in or out, not a `fade-out` animation inside the content.
- A fade-out with no animation to end on (reduced motion, a hidden element) ends at once. In the original the beam stays stuck.
- With only text in the slot, the preset's radius is used.
- The files of `dither/` are `dither.ts`, `dither-engine.ts` and `dither-presets.ts`. The dither's loop stops when no instance is in view (`loop` and the observer in `dither-engine.ts`); the original's keeps asking for frames. Apart from that, the colours above and the change to `styles.ts` below, the engine files only have type assertions, import paths and the React types changed.
- `beamClock.ts` is our own: it drives the endless CSS animations of `md`, `sm` and `line` from the page's shared clock (`ui/motion.ts`), the light at most 60 times a second and the hue drift 30 times. The original leaves them to the browser, which works them out for every frame of the display. The animations are the same, but `getAnimations()` reports them as paused.
- In `styles.ts` (marked `port:`) `--beam-angle-<id>` of `md` and `sm` no longer inherits; its animation runs on the three layers of light instead of the wrapper, so the content is not restyled as the beam turns. Extra `css` can read the angle on those layers only.

## Limits

- Every type but `pulse-outside` clips its content: put shadows on the wrapper, and let menus open outside it.
- The beam sets `position`, `border-radius` and `overflow` on the wrapper, and Tailwind classes for these lose from it. Position a parent instead.
- A radius in percent is read as pixels; pass `borderRadius` then.
- Reduced motion, as in the original: the glow pulses do not show at all, the dither only loses its magnet and quakes, and `md`, `sm` and `line` keep moving. Turn `active` off yourself if they should not.
- `active` off cuts the dither at once; `done` fades it.
- Masks and blurs repaint every frame: keep it to a few beams per screen. Offscreen they pause.
- Compared with the original in Chromium at fixed moments: all five types in both looks, dark and light, in a selection of the palettes, pixel for pixel the same, apart from the repaired colours. The demo was checked in dark and light at 1280 and in dark at 390 wide.
- Not tested: Safari and Firefox, a `success` plug-in, and the offscreen pause. Candy, ice, gold and the moods were not compared with the original.
