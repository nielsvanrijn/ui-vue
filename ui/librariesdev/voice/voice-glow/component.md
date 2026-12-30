# Voice glow

Port of [`voice-glow`](https://github.com/Jakubantalik/Libraries.dev/tree/main/packages/voice-glow) 0.5.0 by Jakub Antalik (MIT). A colourful glow along the bottom of any element that rises and blooms with a voice. Feed it a microphone stream, or drive it with a level.

```vue
<script setup lang="ts">
const { stream, state, start, stop } = useMicrophone()
</script>

<template>
  <VoiceBeam :stream="stream" theme="auto">
    <div class="rounded-3xl bg-default p-5">…</div>
  </VoiceBeam>
  <button @click="state === 'live' ? stop() : start()">Listen</button>
</template>
```

Without a microphone: `<VoiceBeam :level="() => player.level">`, a number or a getter (0–1) that is read for every picture.

## Slot

- default: the element that gets the glow. Its border radius is read from the first child. With the dither, give buttons and text `relative z-5` to keep them above the pixels.

## Props

| Prop | Default | |
| --- | --- | --- |
| `type` | `'default'` | `default` (a chat input), `pill` (a recording pill) or `mobile` (the bottom of a phone screen) |
| `look` | `'glow'` | `glow`, `dither` or your own `VoiceLook` object (`look.ts`), defined once at module level |
| `stream` | `null` | Audio to react to; wins over `level` |
| `level` | `0` | 0–1, a number or a getter |
| `sensitivity`, `threshold` | `3.1`, `0.015` | Input gain and noise gate |
| `attack`, `release` | `0.325`, `0.86` | Seconds to rise and to settle |
| `idle`, `breatheDuration` | `0.18`, `5.2` | How present the glow is in silence, and the seconds per breath |
| `reach`, `spread` | `1.2`, `1.05` | How much taller and wider it gets at full level |
| `flow` | `48` | Pixels per second the colours travel sideways at full level; negative reverses |
| `bands` | `true` | Lows, mids and highs move the colours separately |
| `motion` | `null` | `{ gather, offset, stretch, heldLevel, cornerFollow }` or a getter: gathers the glow into one beam and moves it |
| `colorVariant` | `'colorful'` | `colorful`, `mono`, `ocean`, `sunset`, `forest`, `candy`, `ice` or `gold` |
| `colors` | – | Up to seven colours over the palette, centre first |
| `bandColors` | – | `{ core, above, mid, below }` of the line of light |
| `theme` | `'dark'` | `dark`, `light` or `auto` |
| `staticColors`, `hueRange`, `hueDuration` | `false`, `24`, `12` | The slow hue drift: off, its degrees, its seconds (light: `40`, `8.5`) |
| `active` | `true` | Fades the effect in and out; off also stops the analysis |
| `paused` | `false` | Holds the current frame |
| `scale` | `1` | Size of the whole effect (`pill`: `0.45`) |
| `strength` | `1` | Opacity of the effect (light: `0.8`) |
| `borderRadius` | the first child's | In pixels |
| `css` | – | Extra CSS after the generated stylesheet; `{id}` becomes the instance id |

Per layer: `brightness`, `saturation`, `glowSize`, `strokeOpacity`, `innerOpacity`, `bloomOpacity`, `strokeScale`, `innerScale`, `innerHeight`, `bloomScale`, `bloomHeight`, `coreSize`, `coreLight`, `coreLightWidth`, `coreLightHeight`.

Shape: `bend`, `glowWidth`, `glowHeight`, `lobeSpacing`, `rangeWidth`, `rangeHeight`, `softness`, `distortion`, `distortionDetail`, and the line of light: `bandStrength`, `bandWidth`, `bandPosition`, `bandCurve`, `bandSpread`, `bandSkew`, `bandOffset`, `bandTail`, `bandTailPosition`, `bandTailCurve`, `bandTailOverflow`, `bandAberration`.

Dither: `pixelSize`, `pixelGlow`, `pixelDust`, `pixelDome`, `pixelMagnet` and `pixelExitTarget`, an element or component the pixels fly into as `active` turns false and out of as it turns true.

For your own surface look: `dotSize`, `dotGap`, `dotShape`, `lineWidth`, `lineGap`, `linePattern`, `seeThrough`, `texture`, `gravity`, `surfaceHeight`, `surfaceCurve`, `surfaceTail`, `surfaceTailPosition`, `surfaceTailCurve`, `surfaceFade`, `tint`, `tintAmount`.

`types.ts` describes them all; the defaults per type are in `presets.ts`.

Events: `level(level)` with every picture drawn (30 to 60 a second), `activate` and `deactivate` when a fade ends. Exposed: `element`.

CSS variables on the wrapper: `--voice-stroke-opacity`, `--voice-inner-opacity`, `--voice-bloom-opacity`, `--voice-band-opacity` and `--voice-hue-base`.

## useMicrophone

`useMicrophone({ constraints, autoStart })` returns `stream`, `state` (`idle`, `requesting`, `live`, `denied`, `unsupported`, `error`), `error`, `supported`, `start()` and `stop()`. Call `start()` from a click. The audio is analysed in the page, never played or sent. The tracks stop on unmount.

## Lighter version

On a slow device (`ui/device.ts`, `support.ts`) the glow is drawn 30 times a second, or 20 while it hardly moves, and without the warp (`distortion`). Everything else works the same.

## Differences from the original

- `children` is the slot; `onLevel`, `onActivate` and `onDeactivate` are events. `className` and `style` are ordinary attributes.
- `theme="auto"` first looks for `data-theme`, `.dark` or `.light` on an ancestor, then at the system. The original only follows the system.
- `useMicrophone` returns refs. A permission granted after `stop()` or after unmount is handed back at once, where the original leaves the microphone on.
- Animations inside the slot whose name contains `fade-out` no longer switch the glow off.
- The generated stylesheet sits inside the wrapper, so the component has one root element.
- The Pro looks (mosaic, dots, lines) and the Pro processing state are not included; their public hooks (`look` objects, `motion`, the surface props) are.
- `audio.ts` resumes the `AudioContext` from every state but `running`; the original only from `suspended`, and iOS also has `interrupted`, after a call or a locked screen.
- `voiceDriver.ts` (marked `port:`) draws 30 times a second while the glow rises or falls slowly, and at the full rate as soon as it moves faster, while it is gathered, and always for the dither and other surface looks. So `level` is also emitted less often then. It works out the wrapper's size once per picture instead of twice, writes the full-size clip paths only where they are used, and has a `light` setting for the lighter version.
- The other engine files are the original's, with only type assertions (`!`) added; `types.ts` lost its React types.

## Limits

- The stylesheet sets `position: relative` and `overflow: hidden` on the wrapper, over Tailwind classes. Position the glow through a parent.
- In Safari the warp is off on elements larger than about 60,000 px².
- With reduced motion the breathing, flow, warp and hue drift stop; the glow still follows the voice.
- The page keeps one shared `AudioContext` after the first use of a microphone.
- Checked in Chromium, dark and light at 1280 and 390 wide, with a simulated voice and Chromium's fake microphone. Not tested: a real microphone, Safari, Firefox, phones, and your own `VoiceLook` objects.
