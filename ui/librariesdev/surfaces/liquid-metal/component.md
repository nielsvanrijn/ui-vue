# Liquid metal

Port of [`metal-fx`](https://github.com/Jakubantalik/Libraries.dev/tree/main/packages/metal-fx) 2.0.11 by Jakub Antalik (MIT). A ring of flowing metal around a button, metal inside text and a metal badge, with a wandering glow, reflections on neighbours and a dent under the pointer.

The material is the `liquidMetal` shader of [Paper Shaders](https://github.com/paper-design/shaders) 0.0.80, © Paper Design, Inc., under the Apache License 2.0. Keep [`LICENSE-APACHE`](./LICENSE-APACHE) and [`NOTICE`](./NOTICE) with the folder when you copy it.

```vue
<script setup lang="ts">
const send = useTemplateRef('send')
const chip = useTemplateRef('chip')
useMetalBend(send)
</script>

<template>
  <button ref="chip">Stereo</button>
  <MetalFx ref="send" variant="circle" inner-shadow :reflection-targets="[chip]">
    <button class="size-10 rounded-full" aria-label="Send">↑</button>
  </MetalFx>

  <MetalText class="text-4xl font-semibold text-highlighted">Plus</MetalText>
  <MetalBadge>New</MetalBadge>
</template>
```

`MetalFx` wraps one element and takes its size and corner radius. It replaces that element's background, border, outline and shadow; give the ring another fill with `style="background: …"` on `MetalFx`.

## MetalFx

| Prop | Default | |
| --- | --- | --- |
| `variant` | `'button'` | `button`: a 1px ring; `circle`: a 2px ring that is always a true circle |
| `preset` | `'chromatic'` | `chromatic`, `silver` or `gold` |
| `theme` | `'auto'` | `dark`, `light`, or the nearest `.dark` or `.light` class, then the system's |
| `strength` | `1` | 0–1, over the metal and the glow |
| `glowGain` | `1` | Multiplies the glow only |
| `disableGlow` | `false` | Leaves out the halo |
| `innerShadow` | – | Light rim along the top inside edge; `true` or `{ offsetY, blur, alpha, color }` |
| `reflectionTargets` | – | Elements, components or refs that catch a reflection, or `{ ref, strength }`; dark only |
| `paused` | `false` | Holds the metal on its current frame |
| `borderRadius` | the element's own | In px |
| `normalizeHostStyles` | `true` | Whether the element's own background, border, outline and shadow go |
| `scale` | `1` | Multiplies every fixed size: ring, glow, reflections |
| `shaderScale` | 1.6 or 1.3 × `scale` | Zoom of the metal |
| `ringCssPx` | 1 or 2 × `scale` | Ring width |
| `mask` | – | `(ctx, w, h, dpr) => void`: paints where the metal shows, instead of a ring |
| `glowMode` | `'mask'` | With a `mask`: glow inside it, or along the edge with `ring` |

Exposed: `element` and `supported`.

## MetalText

One line of plain text in the slot. `class` goes to the text itself.

| Prop | Default | |
| --- | --- | --- |
| `font` | the classes' | CSS `font` shorthand |
| `color` | the classes' | The colour under the metal |
| `strength`, `theme`, `preset`, `paused`, `reflectionTargets` | as above | |
| `metalOpacity` | `0.62` | How much metal shows over the colour |
| `shaderScale` | `2.8` | Zoom of the metal |
| `innerShadow` | `{ offsetY: 1, blur: 0.5, alpha: 0.9 }` | Light rim inside the glyphs; `null` leaves it out |
| `glow` | `false` | Halo on the glyphs |
| `glowGain` | `2.5` | Multiplies that halo |

## MetalBadge

The label is the slot, "New" without one.

| Prop | Default | |
| --- | --- | --- |
| `strength`, `theme`, `preset`, `paused`, `reflectionTargets` | as above | |
| `scale` | `1` | Multiplies the size, 45×25 px |
| `metalOpacity` | `0.8` | How much metal shows over the white |
| `shaderScale` | `1.6` | Zoom of the metal |
| `core` | `{ r: 46, blur: 100, a: 0.94, size: 49 }` | The white core under the label |
| `gradient` | `0` | White wash from the top |
| `glow` | `0.41` | White glow along the inside |
| `textColor` | `#323232` | |

## Composables

- `useMetalBend(target, getConfig?)`: the pointer presses a dent into the ring. `target` is a ref to the `MetalFx`; `getConfig` returns a `BendConfig`, for instance `{ ...BEND, enabled: false }`.
- `useMetalTextReflection(target)`: keeps a reflection inside the glyphs of a text element that is one of the `reflectionTargets`.

Page-wide tuning, all in `index.ts`: `setBendConfig`, `setGlowConfig`, `setReflectionOccluderConfig` (the shadow the pointer casts on a reflection) and `setCursorLightConfig`, each with a `reset…` and `…_DEFAULTS`. `setCursorSprite` turns on the ring lighting the pointer; it needs a picture of the system's own pointer, and none comes with it. `setSharedPresetMode` takes the shader's raw values. The engine's own functions (`createInstance` and so on) are there too.

## Differences from the original

- `children` are slots, refs are elements, components, refs or functions. A new array of `reflectionTargets` with the same elements changes nothing, so it can be written inline.
- `theme="auto"` looks for a `.dark` or `.light` class before the system's colour scheme.
- `MetalText` and `MetalBadge` also take `preset` and `paused`; `font` and `color` are optional; the badge grows with a longer label. Their `aria-label` is gone, since it repeated the text.
- Changes to `innerShadow`, `scale`, `mask`, `glowMode` and, while paused, `strength`, `preset` and `theme` show at once. Pausing before the first frame holds a real frame, not an empty one.
- Keyboard focus shows as an outline round the ring; the original removes the child's outline and shows none.
- A reflection comes back when Vue replaces the text of its target.
- The server renders the ring's own markup, hidden until the first frame, so hydration matches. If the renderer cannot start, the wrapped element shows as it is.
- Metal that mounts right after the last metal on the page has gone keeps running. In the original the old WebGL context's late `webglcontextlost` event stops the new renderer.
- The styles are in the components, not added to the page from JavaScript, and the demo's debug hook is left out.
- A WebGL context that is lost before the first frame no longer keeps the element hidden: after 0.6 seconds it shows without the metal.
- Where `OffscreenCanvas` has no WebGL 2 (Safari 16), `engine/renderer/core.ts` uses the ordinary canvas path that the original keeps for browsers without `OffscreenCanvas`. The original throws there.
- Engine: type assertions (`!`), the Paper shader in its own file, the body of `useMetalBend` in `engine/bend/bend.ts`, the text rim in `engine/textRim.ts`, and `paintTextRun` collapses white space.

## Limits

- All metal on a page shares one renderer and one material: the preset and theme set last win. Give every piece the same ones.
- It does not follow reduced motion by itself, as in the original; pass `paused` and turn the bend off, as the demo does.
- `MetalText` and text reflections paint the glyphs on a canvas: one line, no `text-transform`; a reflection's text without letter spacing.
- Reflections reach neighbours up to 32px away, and `input`, `textarea` and `select` cannot catch one. One element can reflect one `MetalFx`.
- Inside an ancestor with a CSS `transform: scale()` the sizes are measured scaled, as in the original.
- Compared frame by frame with the original in Chromium, dark and light, at rest and bent: identical. Demo checked in dark and light at 1280 and dark at 390 wide.
- Not tested: Safari and Firefox, the pointer sprite, browser zoom, a WebGL context lost while running, `applyTo: 'all'`.
