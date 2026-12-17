<script setup lang="ts">
import { ref, useId } from 'vue'
import { about, CORE, CX, CY, EYES, eyePill, PUFFS, useCloudMotion } from '../frost-cloud/cloud'

export interface GlowCloudProps {
  /** Fill the whole box with the sky gradient; false leaves the cloud on a transparent background with a soft coloured edge */
  background?: boolean
  /** "blue": a blue-to-cyan sky · "orange": a red-to-orange sky */
  color?: 'blue' | 'orange'
  /** The eyes follow the pointer while it is over the illustration */
  followPointer?: boolean
  /** Accessible description of the illustration */
  label?: string
}

const props = withDefaults(defineProps<GlowCloudProps>(), {
  background: true,
  color: 'orange',
  followPointer: true,
  label: 'A glowing cloud with eyes that floats, looks around and blinks',
})

const uid = useId().replace(/[^\w-]/g, '')
const id = (name: string) => `glw${uid}-${name}`

const root = ref<HTMLElement>()
const float = ref<SVGGElement>()
const turn = ref<SVGGElement>()
const eyes = ref<SVGGElement>()
const leftEye = ref<SVGGElement>()
const rightEye = ref<SVGGElement>()
const shine = ref<SVGEllipseElement>()
const shadow = ref<SVGEllipseElement>()
useCloudMotion({ root, float, turn, eyes, leftEye, rightEye, shine, shadow }, () => props.followPointer)

const stop = (name: string, opacity?: number) => ({ stopColor: `var(--glw-${name})`, stopOpacity: opacity })
const eyeList = [{ side: 'l', x: EYES.left, el: leftEye }, { side: 'r', x: EYES.right, el: rightEye }]
</script>

<template>
  <div ref="root" class="glw" :data-bg="background || undefined" :data-color="color" role="img" :aria-label="label">
    <svg viewBox="0 0 240 240" aria-hidden="true">
      <defs>
        <!-- Blur, then sharpen the edge again: the puffs melt into one soft cloud -->
        <filter :id="id('goo')" x="0" y="0" width="240" height="240" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="3.5" />
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 28 -12" />
        </filter>
        <filter v-for="[name, blur] in ([['soft', 7], ['halo', 9], ['edge', 1.6], ['shade', 5]] as const)" :id="id(name)" :key="name" x="0" y="0" width="240" height="240" filterUnits="userSpaceOnUse">
          <feGaussianBlur :stdDeviation="blur" />
        </filter>
        <g :id="id('shape')" :filter="`url(#${id('goo')})`">
          <circle v-for="(p, i) in PUFFS" :key="i" v-bind="p" />
          <rect v-bind="CORE" />
        </g>
        <mask :id="id('mask')" maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="240">
          <use :href="`#${id('shape')}`" fill="#fff" />
        </mask>
        <linearGradient :id="id('rim')" x1="0" y1="56" x2="0" y2="182" gradientUnits="userSpaceOnUse">
          <stop offset="0" :style="stop('rim')" />
          <stop offset="1" :style="stop('white')" />
        </linearGradient>
        <radialGradient :id="id('body')" cx="120" cy="108" r="78" gradientUnits="userSpaceOnUse">
          <stop offset="0" :style="stop('body-1')" />
          <stop offset="0.6" :style="stop('body-2')" />
          <stop offset="1" :style="stop('body-3')" />
        </radialGradient>
        <linearGradient :id="id('eye')" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" :style="stop('white')" />
          <stop offset="1" :style="stop('eye')" />
        </linearGradient>
      </defs>

      <ellipse ref="shadow" class="glw-shadow" :cx="CX" cy="210" rx="54" ry="7" :filter="`url(#${id('shade')})`" />

      <g ref="float">
        <g ref="turn">
          <!-- A soft halo around the cloud, and a fine edge right around it that keeps it crisp on white -->
          <use :href="`#${id('shape')}`" class="glw-halo" :filter="`url(#${id('halo')})`" />
          <use :href="`#${id('shape')}`" class="glw-edge" :filter="`url(#${id('edge')})`" />
          <g :mask="`url(#${id('mask')})`">
            <rect width="240" height="240" :fill="`url(#${id('rim')})`" />
            <!-- The coloured body, a bit smaller and sitting slightly low: the white glow reaches further in at the top -->
            <g :filter="`url(#${id('soft')})`" :fill="`url(#${id('body')})`" :transform="`translate(0 2) ${about(CX, CY, 'scale(0.9 0.87)')}`">
              <circle v-for="(p, i) in PUFFS" :key="i" v-bind="p" />
              <rect v-bind="CORE" />
            </g>
            <ellipse ref="shine" cx="104" cy="80" rx="30" ry="12" fill="#fff" opacity="0.32" :filter="`url(#${id('shade')})`" />
          </g>
          <g ref="eyes">
            <g v-for="e in eyeList" :key="e.side" :ref="(el) => (e.el.value = (el as SVGGElement) ?? undefined)">
              <rect v-bind="eyePill(e.x)" :fill="`url(#${id('eye')})`" />
              <!-- A light coloured shade on the inside edge, deeper at the top, gives the eyes some depth -->
              <clipPath :id="id(`clip-${e.side}`)">
                <rect v-bind="eyePill(e.x)" />
              </clipPath>
              <rect v-bind="eyePill(e.x)" :y="EYES.y + 2.5" class="glw-eye-shade" fill="none" stroke-width="5" :filter="`url(#${id('edge')})`" :clip-path="`url(#${id(`clip-${e.side}`)})`" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  </div>
</template>

<style>
.glw {
  --glw-sky-top: #2475ea;
  --glw-sky-bottom: #4ac8f5;
  --glw-sky-light: rgba(110, 225, 255, 0.55);
  --glw-white: #ffffff;
  --glw-rim: #f4fcff;
  --glw-body-1: #06a3ff;
  --glw-body-2: #18b2ff;
  --glw-body-3: #58cdff;
  --glw-eye: #cdeeff;
  --glw-eye-shade: rgba(30, 140, 230, 0.3);
  --glw-halo: rgba(30, 150, 255, 0.2);
  --glw-edge: rgba(20, 120, 240, 0.4);
  --glw-shadow: rgba(10, 90, 200, 0.55);
  --glw-ground: rgba(10, 80, 190, 0.4);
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
.glw[data-color="orange"] {
  --glw-sky-top: #e94135;
  --glw-sky-bottom: #fa9842;
  --glw-sky-light: rgba(255, 205, 150, 0.5);
  --glw-rim: #fff9f5;
  --glw-body-1: #f45434;
  --glw-body-2: #fa7342;
  --glw-body-3: #ffb175;
  --glw-eye: #ffe8db;
  --glw-eye-shade: rgba(230, 90, 50, 0.3);
  --glw-halo: rgba(240, 100, 60, 0.2);
  --glw-edge: rgba(220, 80, 40, 0.4);
  --glw-shadow: rgba(170, 50, 20, 0.5);
  --glw-ground: rgba(150, 30, 10, 0.36);
}
.glw svg { display: block; width: 100%; max-width: 320px; overflow: visible; }
.glw-halo { fill: var(--glw-halo); }
.glw-edge { fill: var(--glw-edge); }
.glw-shadow { fill: var(--glw-shadow); }
.glw-eye-shade { stroke: var(--glw-eye-shade); }

/* The sky: darker at the top, lighter at the bottom, a brighter patch behind the cloud */
.glw[data-bg] {
  --glw-halo: rgba(255, 255, 255, 0.55);
  --glw-edge: rgba(255, 255, 255, 0.3);
  --glw-shadow: var(--glw-ground);
  background:
    radial-gradient(60% 55% at 62% 42%, var(--glw-sky-light), transparent 70%),
    linear-gradient(180deg, var(--glw-sky-top), var(--glw-sky-bottom));
}

.dark .glw {
  --glw-sky-top: #1659c8;
  --glw-sky-bottom: #2aa6e6;
  --glw-sky-light: rgba(90, 205, 255, 0.45);
  --glw-ground: rgba(5, 50, 140, 0.5);
}
.dark .glw[data-color="orange"] {
  --glw-sky-top: #bf2722;
  --glw-sky-bottom: #ed701d;
  --glw-sky-light: rgba(255, 175, 120, 0.42);
  --glw-ground: rgba(110, 15, 5, 0.5);
}
.dark .glw:not([data-bg]) {
  --glw-halo: rgba(255, 255, 255, 0.35);
  --glw-edge: rgba(255, 255, 255, 0.25);
}
</style>
