# Voice ring

Port of [`voice-ring`](https://github.com/Jakubantalik/Libraries.dev/tree/main/packages/voice-ring) 0.2.0 by Jakub Antalik (MIT). A ring of light for a voice screen: a spectrum runs around it, a voice bends it, an emotion colours it and it leans toward whoever is speaking.

```vue
<script setup lang="ts">
const { stream, start } = useMicrophone()
</script>

<template>
  <VoiceRing :size="240" state="listening" :stream="stream" />
  <button @click="start">Listen</button>
</template>
```

Without a microphone: `<VoiceRing state="speaking" :level="() => player.level" />`, a number or a getter (0–1) that is read every frame.

## Props

| Prop | Default | |
| --- | --- | --- |
| `type` | `'ring'` | `ring`, or `mono`: two loops of grey tube that a voice opens into a turning globe |
| `state` | `'listening'` | `idle`, `listening`, `speaking` or `processing`; the first and last ignore the voice |
| `size` | `160` | In pixels |
| `stream` | – | Audio to react to; wins over `analyser` and `level` |
| `analyser` | – | An `AnalyserNode` you already have; wins over `level` |
| `level` | – | 0–1, a number or a getter |
| `sensitivity`, `threshold` | `0.85`, `0.04` | Input gain and noise gate |
| `attack`, `release` | `0.06`, `0.32` | Seconds to rise and to settle |
| `idle`, `calm` | `0.1`, `0.4` | Breathing in silence, and the pace while waiting |
| `speed`, `voiceSpeed` | `1`, `0.9` | Overall pace, and how much a voice speeds it up (`mono`: `1`) |
| `emotion` | `null` | `positive`, `negative` or `calm`. Set it yourself; nothing here detects it |
| `emotionColors` | – | Your own `{ r, g, b }` per emotion |
| `direction` | – | −1 left to 1 right, a number or a getter. Browser microphones are mono, so the side comes from you |
| `directionBounds` | the screen | Element, component or function that returns one: the ring leans up to its sides. Give it `overflow: hidden` |
| `directionMargin` | `32` | Pixels it stops short of that edge |
| `hoverBend` | `false` | Bends toward the pointer while `idle` or `processing`; `true` is 0.55, or a number 0–1 |
| `theme` | `'auto'` | `auto` reads `data-theme`, `.dark` or `.light` on an ancestor, then the system |
| `paused` | `false` | Holds the current frame |
| `color`, `dots`, `dotSize` | –, `1`, `1` | Tint, density and mark size, where the type uses them |
| `opts` | – | Raw settings over the type's preset (`presets.ts`) |

How it leans: `directionMove`, `directionPull`, `directionDeform`, `directionSquash`, `directionLens`, `directionStretch`, `directionSplit`, `directionBlur`, `directionBounce`.

Event: `level(level)` every frame. Exposed: `element`, the canvas. The canvas has `role="img"` and a label that follows `state`; pass `aria-label` for your own.

## VoiceOrb

The original also exports the component underneath, and so does this port. `VoiceOrb` takes the same props, a `frame` function for your own geometry, and seven types: `orbit` (the default), `sash`, `signal`, `swell`, `pixel`, `aura` (the ring) and `aura-mono`. The first five are drawn in ink and take a gradient: `accent` (`green`, `red`, `blue`), `saturation`, `gradientAngle`, `gradientSpin`, `gradientStart`, `gradientWidth`, `neutral`, `colorBrightness` and `colorHue`.

## useMicrophone

`useMicrophone({ constraints, autoStart })` returns `stream`, `state` (`idle`, `requesting`, `live`, `denied`, `unsupported`, `error`), `error`, `supported`, `start()` and `stop()`. Call `start()` from a click. The audio is analysed in the page, never played or sent. The tracks stop on unmount.

## Differences from the original

- `onLevel` is the `level` event. `directionBounds` takes an element, a component or a function instead of a React ref.
- `useMicrophone` returns refs. A permission granted after `stop()` or after unmount is handed back at once, where the original leaves the microphone on.
- The Voice position and Mood recognition models are not used: `direction` and `emotion` are plain props.
- `audio.ts` resumes the `AudioContext` from every state but `running`; the original only from `suspended`, and iOS also has `interrupted`, after a call or a locked screen.
- `engine/refract.ts` makes a new lens after a lost WebGL context; the original goes on with the empty one, which wipes the ring at the edge.
- The other engine files are the original's, with only type assertions (`!`) added; `types.ts` lost its React types.

## Limits

- Each ring draws its own canvas. It pauses off screen and on a hidden tab; it is meant as one centrepiece per screen.
- Without WebGL the lens at the edge is left out.
- With reduced motion the clocks stop and `hoverBend` is off; with a voice attached the ring still follows its level.
- Keep a written status next to it.
- Checked in Chromium, dark and light at 1280 and 390 wide, with a simulated voice and Chromium's fake microphone. Not tested: a real microphone, Safari, Firefox and phones.
