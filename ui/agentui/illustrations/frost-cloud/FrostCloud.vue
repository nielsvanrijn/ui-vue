<script setup lang="ts">
import { ref, useId } from 'vue'
import { about, CORE, CX, CY, EYES, eyePill, PUFFS, useCloudMotion } from './cloud'

export interface FrostCloudProps {
  /** Fill the whole box with the sky gradient; false leaves the cloud on a transparent background with a soft coloured edge */
  background?: boolean
  /** "blue": a blue-to-cyan sky · "orange": a red-to-orange sky */
  color?: 'blue' | 'orange'
  /** The eyes follow the pointer while it is over the illustration */
  followPointer?: boolean
  /** Accessible description of the illustration */
  label?: string
}

const props = withDefaults(defineProps<FrostCloudProps>(), {
  background: true,
  color: 'blue',
  followPointer: true,
  label: 'A frosted white cloud with eyes that floats, looks around and blinks',
})

const uid = useId().replace(/[^\w-]/g, '')
const id = (name: string) => `frc${uid}-${name}`

const root = ref<HTMLElement>()
const float = ref<SVGGElement>()
const turn = ref<SVGGElement>()
const eyes = ref<SVGGElement>()
const leftEye = ref<SVGGElement>()
const rightEye = ref<SVGGElement>()
const shine = ref<SVGEllipseElement>()
const shadow = ref<SVGEllipseElement>()
useCloudMotion({ root, float, turn, eyes, leftEye, rightEye, shine, shadow }, () => props.followPointer)

const stop = (name: string, opacity?: number) => ({ stopColor: `var(--frc-${name})`, stopOpacity: opacity })
const eyeList = [{ side: 'l', x: EYES.left, el: leftEye }, { side: 'r', x: EYES.right, el: rightEye }]
</script>

<template>
  <div ref="root" class="frc" :data-bg="background || undefined" :data-color="color" role="img" :aria-label="label">
    <svg viewBox="0 0 240 240" aria-hidden="true">
      <defs>
        <!-- Blur, then sharpen the edge again: the puffs melt into one soft cloud -->
        <filter :id="id('goo')" x="0" y="0" width="240" height="240" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="3.5" />
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 28 -12" />
        </filter>
        <filter v-for="[name, blur] in ([['soft', 12], ['halo', 9], ['edge', 1.6], ['shade', 5]] as const)" :id="id(name)" :key="name" x="0" y="0" width="240" height="240" filterUnits="userSpaceOnUse">
          <feGaussianBlur :stdDeviation="blur" />
        </filter>
        <g :id="id('shape')" :filter="`url(#${id('goo')})`">
          <circle v-for="(p, i) in PUFFS" :key="i" v-bind="p" />
          <rect v-bind="CORE" />
        </g>
        <mask :id="id('mask')" maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="240">
          <use :href="`#${id('shape')}`" fill="#fff" />
        </mask>
        <linearGradient :id="id('frost')" x1="0" y1="50" x2="0" y2="192" gradientUnits="userSpaceOnUse">
          <stop offset="0" :style="stop('white')" />
          <stop offset="1" :style="stop('frost', 0.97)" />
        </linearGradient>
        <linearGradient :id="id('hole')" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" :style="stop('hole-1')" />
          <stop offset="1" :style="stop('hole-2')" />
        </linearGradient>
      </defs>

      <ellipse ref="shadow" class="frc-shadow" :cx="CX" cy="210" rx="54" ry="7" :filter="`url(#${id('shade')})`" />

      <g ref="float">
        <g ref="turn">
          <!-- A soft halo around the cloud, and a fine edge right around it that keeps it crisp on white -->
          <use :href="`#${id('shape')}`" class="frc-halo" :filter="`url(#${id('halo')})`" />
          <use :href="`#${id('shape')}`" class="frc-edge" :filter="`url(#${id('edge')})`" />
          <g :mask="`url(#${id('mask')})`">
            <rect width="240" height="240" :fill="`url(#${id('frost')})`" />
            <!-- The sky shines through softly towards the bottom left; the edge stays bright white -->
            <g :filter="`url(#${id('soft')})`" class="frc-tint" :transform="`translate(-6 18) ${about(CX, CY, 'scale(0.84 0.78)')}`">
              <circle v-for="(p, i) in PUFFS" :key="i" v-bind="p" />
              <rect v-bind="CORE" />
            </g>
            <ellipse ref="shine" cx="108" cy="78" rx="34" ry="14" fill="#fff" opacity="0.75" :filter="`url(#${id('shade')})`" />
          </g>
          <g ref="eyes">
            <g v-for="e in eyeList" :key="e.side" :ref="(el) => (e.el.value = (el as SVGGElement) ?? undefined)">
              <!-- A soft shade around the hole, then the sky colour inside with a slightly darker inner edge at the top -->
              <rect :x="e.x - 1.5" :y="EYES.y - 1" :width="EYES.w + 3" :height="EYES.h + 3" :rx="EYES.w / 2 + 1.5" class="frc-eye-drop" :filter="`url(#${id('edge')})`" />
              <rect v-bind="eyePill(e.x)" :fill="`url(#${id('hole')})`" />
              <clipPath :id="id(`clip-${e.side}`)">
                <rect v-bind="eyePill(e.x)" />
              </clipPath>
              <rect v-bind="eyePill(e.x)" :y="EYES.y + 2.5" class="frc-eye-shade" fill="none" stroke-width="5" :filter="`url(#${id('edge')})`" :clip-path="`url(#${id(`clip-${e.side}`)})`" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  </div>
</template>

<style>
.frc {
  --frc-sky-top: #2475ea;
  --frc-sky-bottom: #4ac8f5;
  --frc-sky-light: rgba(110, 225, 255, 0.55);
  --frc-white: #ffffff;
  --frc-frost: #eef8ff;
  --frc-tint: rgba(70, 165, 235, 0.2);
  --frc-hole-1: #3aaef2;
  --frc-hole-2: #62cdfa;
  --frc-eye-drop: rgba(40, 130, 210, 0.1);
  --frc-eye-shade: rgba(10, 90, 190, 0.24);
  --frc-halo: rgba(30, 150, 255, 0.2);
  --frc-edge: rgba(20, 120, 240, 0.4);
  --frc-shadow: rgba(10, 90, 200, 0.55);
  --frc-ground: rgba(10, 80, 190, 0.4);
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 1;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.frc[data-color="orange"] {
  --frc-sky-top: #e94135;
  --frc-sky-bottom: #fa9842;
  --frc-sky-light: rgba(255, 205, 150, 0.5);
  --frc-frost: #fff5f0;
  --frc-tint: rgba(235, 110, 70, 0.2);
  --frc-hole-1: #f05f42;
  --frc-hole-2: #fba05b;
  --frc-eye-drop: rgba(200, 70, 40, 0.1);
  --frc-eye-shade: rgba(170, 40, 20, 0.24);
  --frc-halo: rgba(240, 100, 60, 0.2);
  --frc-edge: rgba(220, 80, 40, 0.4);
  --frc-shadow: rgba(170, 50, 20, 0.5);
  --frc-ground: rgba(150, 30, 10, 0.36);
}
.frc svg { display: block; width: 100%; max-width: 320px; overflow: visible; }
.frc-halo { fill: var(--frc-halo); }
.frc-edge { fill: var(--frc-edge); }
.frc-shadow { fill: var(--frc-shadow); }
.frc-tint { fill: var(--frc-tint); }
.frc-eye-drop { fill: var(--frc-eye-drop); }
.frc-eye-shade { stroke: var(--frc-eye-shade); }

/* The sky: darker at the top, lighter at the bottom, a brighter patch behind the cloud */
.frc[data-bg] {
  --frc-halo: rgba(255, 255, 255, 0.75);
  --frc-edge: rgba(255, 255, 255, 0.5);
  --frc-shadow: var(--frc-ground);
  background:
    radial-gradient(60% 55% at 62% 42%, var(--frc-sky-light), transparent 70%),
    linear-gradient(180deg, var(--frc-sky-top), var(--frc-sky-bottom));
}

.dark .frc {
  --frc-sky-top: #1659c8;
  --frc-sky-bottom: #2aa6e6;
  --frc-sky-light: rgba(90, 205, 255, 0.45);
  --frc-ground: rgba(5, 50, 140, 0.5);
}
.dark .frc[data-color="orange"] {
  --frc-sky-top: #bf2722;
  --frc-sky-bottom: #ed701d;
  --frc-sky-light: rgba(255, 175, 120, 0.42);
  --frc-ground: rgba(110, 15, 5, 0.5);
}
.dark .frc:not([data-bg]) {
  --frc-halo: rgba(255, 255, 255, 0.35);
  --frc-edge: rgba(255, 255, 255, 0.25);
}
</style>
