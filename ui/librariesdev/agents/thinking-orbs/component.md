# Thinking orbs

Port of [`thinking-orbs`](https://github.com/Jakubantalik/Libraries.dev/tree/main/packages/thinking-orbs) 0.3.2 by Jakub Antalik (MIT). A small dotted 3D orb on a 2D canvas that shows what an agent is doing.

```vue
<p class="flex items-center gap-2">
  <ThinkingOrb state="searching" :size="20" aria-hidden="true" />
  Searching last year's workshops
</p>
```

## States

| State | Motion | Default label |
| --- | --- | --- |
| `working` | particles on tilted orbits | Working… |
| `searching` | a scan line sweeps a dotted globe | Searching… |
| `solving` | bands turn by quarters, then click back | Solving… |
| `listening` | a waveform rolls through the rings | Listening… |
| `connecting` | a constellation wires itself | Connecting… |
| `weaving` | three strands plait around the sphere | Weaving… |
| `composing` | a waving sash of dots | Composing… |
| `breathing` | a ring that slowly changes shape | Thinking… |
| `shaping` | an outline morphs from circle to triangle to square | Shaping… |

A change of `state` is an immediate switch, as in the original. The only built-in morph is the one inside `shaping`.

## Props

| Prop | Default | |
| --- | --- | --- |
| `state` | `'working'` | One of the nine states |
| `size` | `64` | `64`, `32` or `20` CSS pixels, each with its own number of dots, dot size and speed |
| `theme` | `'auto'` | `dark`, `light`, or read from `data-theme` or a `dark` / `light` class above it, then from the system |
| `speed` | `1` | Multiplies the state's own speed |
| `paused` | `false` | Holds the current frame |
| `color` | – | Ink as `#rgb`, `#rrggbb` or `rgb()`; anything else stays grey |
| `dots` | `1` | Multiplies the number of dots |
| `dotSize` | `1` | Multiplies the size of the dots |
| `opts` | – | The engine's own numbers, over the preset (see `types.ts`) |
| `frame` | – | A function `(size, t, opts)` that replaces the state's geometry |
| `gravity` | `false` | `true` or the options below |

Other attributes (`class`, `style`, `aria-label`, `data-*`) go to the canvas. Exposed: `canvas`.

## Gravity

Near an orb the pointer's body bends and trails toward it; its tip stays in place. This hides the system cursor and draws `sprite` instead, so nothing happens without a sprite. Pass `sprite` once, or call `setGravitySprite()`.

| Option | Default | |
| --- | --- | --- |
| `sprite` | – | `{ src, width, height, hotX, hotY }`: a picture of the platform's pointer, with the click point |
| `reach` | `160` | How far from the orb's edge the pull starts, in px |
| `strength` | `11` | Length of the tail, in px |
| `deform` | `19` | How far the body bends, in px |
| `taper` | `1.95` | How firm the tip's end stays (1–4) |
| `curve` | `2.8` | How late the pull builds (1–4) |
| `falloff` | `24` | Width over which the tail fades, in px |
| `smoothing` | `0.3` | How much the bend lags (0–1) |
| `handover` | `0.6` | How slowly the pull moves to the next orb (0–1) |
| `squash` | `1.2` | Extra bend where the pull shortens the pointer (0–3) |
| `blur` | `1` | Blur at the tail's end, in px |
| `fadeMs` | `180` | Fade in and out, in ms |

It turns itself off with reduced motion, forced colours, touch and page zoom, and over anything with a cursor of its own.

## Helpers

`index.ts` exports the same helpers as the package: `resolvePreset`, `STATE_TO_MODE`, `MODE_FRAMES`, `MODE_DRAWS`, `countDots`, `scaleCounts`, `scaleRadii`, the geometry functions for a `frame` of your own, and the gravity functions (`attachGravity`, `setGravitySprite`, `setGravityConfig`, `getGravityConfig`, `getGravityStatus`, `resetGravity`, `GRAVITY_DEFAULTS`). `engine/index.ts` is the package's `thinking-orbs/engine` entry.

## Lighter version

On a slow device (`ui/device.ts`, `support.ts`) the orbs draw 30 times a second, or 20 where the dots move slowly, with 60% of the dots. `connecting` and `shaping` keep all of theirs, since they lose their form with fewer.

## Differences from the original

- The component and the two hooks in `theme.ts` (`useResolvedDark`, `useReducedMotion`) are rewritten for Vue. `canvas` is exposed; the original keeps its ref to itself.
- All orbs share one frame loop and one theme observer (`theme.ts`). They draw at most 60 times a second, and 30 times where the dots move slowly: at 64 `breathing`, `composing` and `weaving`, at 32 and 20 every state but `solving` and `connecting`. A `speed` above 1 and a `frame` of your own always get 60. The original draws every orb on every frame of the display. The loop comes from `ui/motion.ts`.
- `painter.ts` is our own and replaces the engine's `paintFrame` in the component: the same dots, with the ink colour kept and only the opacity set per dot. A pixel differs by at most 1 of 255. `paintFrame` is still exported.
- The engine, the presets and `gravity.ts` are the original's, with only type assertions (`!`) added. `types.ts` drops the React canvas attributes.
- The original has no pointer picture in the package. The demo uses an arrow drawn for this page, so the pointer changes a little when gravity takes over. Use a picture of the platform's own pointer in an app.

## Limits

- Scaling the canvas with CSS blurs it; stay close to the chosen size.
- `auto` looks at the theme, not at the background: on a dark card in a light page set `theme="dark"`.
- The orb is not a live region. Put the status text in your own `role="status"` if it must be announced.
- Compared with the original in Chromium, before `painter.ts`, with the clock held at the same moment: all nine states at 64, 32 and 20 give the same pixels, in dark, light and with a tint; so do `speed`, `dots`, `dotSize`, `opts` and a `frame` of your own at 64.
- Not tested: Safari and Firefox, forced colours, page zoom, and gravity beside the original or with the platform's own pointer picture.
