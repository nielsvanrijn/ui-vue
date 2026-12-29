# Image generation

Port of [`img-fx`](https://github.com/Jakubantalik/Libraries.dev/tree/main/packages/img-fx) 0.5.2 by Jakub Antalik (MIT). A card of churning pixels while a picture is being made, which then settles into the picture itself.

```vue
<ImageGeneration ref="card" preset="pixels-organic" :images="versions" role="img" :aria-label="prompt">
  <div class="aspect-4/3 w-96 rounded-2xl" />
</ImageGeneration>

<UButton label="Show" @click="card.triggerReveal({ hold: 'manual' })" />
<UButton label="Again" @click="card.triggerRegenerate({ durationMs: 3000 })" />
```

The wrapped element gives the card its size and its corners, so it needs a width and a height.

## Props

| Prop | Default | |
| --- | --- | --- |
| `preset` | `'pixels-organic'` | `pixels-organic` (chrome ridges), `pixels-mechanic` (nebula) or `sweep-gradient` (a diagonal sweep) |
| `theme` | `'auto'` | `dark`, `light`, or read from `<html>` and the system, live |
| `strength` | `1` | 0 to 1 is the effect's opacity; up to 2 also deepens its colours |
| `speed` | `1` | Tempo of the whole effect |
| `pixelScale` | `1` | Cell size: 0.5 is finer, 2 is coarser |
| `cardBg` | the preset's | Surface behind the effect, any CSS colour |
| `colors` | the preset's | Up to seven CSS colours, one per palette slot; `null` keeps the preset's |
| `images` | `[]` | One picture or a pool; picked at random, never the same twice in a row |
| `autoReveal` | `false` | Reveals, holds and hides a picture on repeat |
| `revealDelayRange` | `[2, 4]` | Seconds between two reveals |
| `revealInitialDelay` | 0 to 1.5 | Seconds before the first one, or a range; read once |
| `revealHoldMs` | `2000` | How long a picture stays, or a range |
| `revealFadeOutMs` | `300` | Fade back to the effect |
| `borderRadius` | the wrapped element's | Corner radius in pixels |
| `paused` | `false` | Freezes the effect and the reveals; the triggers do nothing meanwhile |
| `fragmentShader` | – | Your own fragment shader (GLSL 1.00), for every card on the page while it is set |
| `excludeSrcs` | – | Function that returns pictures to skip, so cards that share a pool never show the same one |

Event `cycle({ phase, src })`, with the phases `idle`, `reveal`, `visible` and `hide`.

Exposed: `triggerReveal({ hold })`, `triggerHide()`, `triggerRegenerate({ durationMs, tintFromImage, autoReveal })`, `isImageActive()` and `element`.

The engine works without the component: `createInstance`, `setFrameRate` (10 by default), `setMaxDpr` (1.25) and the other setters from `renderer.ts`, `createReveal` from `reveal.ts`, `createCycle` from `cycle.ts`, `PRESETS` and `parseCssColor` from `presets.ts`, `FRAG_SRC` from `shaders.ts`.

## Differences from the original

- No `three`. `gl.ts` covers the few parts the renderer used, on raw WebGL and under the same names: the full-screen draw, uniforms, the render target with its float, half float and 8-bit types, WebGL 1, and recovery after a lost context. `#include` of three's shader chunks in your own `fragmentShader` does not work.
- `children` is the default slot, `onCycle` is the `cycle` event, `className` and `style` are ordinary attributes.
- `paused` together with `autoReveal` waits from the start. The original starts its timers anyway.
- A change of size or `strength` also shows while paused.
- Without WebGL the card stays plain and logs a warning; the original throws.
- On unmount the WebGL context is given back at once, and a `fragmentShader` no longer leaves an empty one behind.
- A server-rendered card with `theme="auto"` has no surface colour until it is mounted.
- The styles are in a layer below Tailwind's utilities, so a class on the component wins.
- `autoReveal` waits while the card is out of view or the tab is hidden: a picture that is already coming in finishes its turn, and the next one comes within 1.5 seconds of the card's return. `cycle.ts` got `setResting()` for it; the original keeps loading and revealing pictures. Visibility comes from `ui/motion.ts`.
- The other engine files are the original's, with only type assertions (`!`) and flattened import paths.

## Compared with the original

Both ran on a frozen clock with the same random numbers, and every pixel and opacity of both canvases was compared in 78 frames: three presets, dark and light, waiting, revealing, regenerating and hiding, and three mixes of other props. The narrower texture types, WebGL 1, a restored context and a custom shader were compared while waiting. Everything was identical, with one deliberate exception: when a regenerate starts, this port repaints once instead of up to three times, which moves its sampling of the effect by a frame or two. With the original's repaints put back, those frames were identical too.

## Limits

- `prefers-reduced-motion` is not read, as in the original. Pass `:speed="0.01"` to hold the cells nearly still, as the demo does; pictures still settle in cell by cell.
- The picture is drawn on a canvas and has no alternative text: put `role="img"` and an `aria-label` on the component.
- A picture from another origin without CORS shows, but the churn cannot take its colours.
- With a `strength` below 1 the effect is at full opacity again after the first picture, until `strength` changes (the original's behaviour).
- Checked in Chromium, dark and light at 1280 and dark at 390 wide. Safari, Firefox and real phones are not tested.
