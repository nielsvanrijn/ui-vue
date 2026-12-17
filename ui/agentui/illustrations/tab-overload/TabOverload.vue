<script lang="ts">
/** Top-left corner of each window frame */
const WINDOWS = [
  { n: 1, x: 30, y: 68 },
  { n: 2, x: 125, y: 56 },
  { n: 3, x: 220, y: 44 },
] as const
const DOTS = [14, 24, 34]
const BARS = [
  [12, 36, 30, 30, 4],
  [52, 38, 100, 6, 2],
  [52, 46, 100, 6, 2],
  [52, 54, 35, 6, 2],
  [12, 72, 140, 6, 2],
  [12, 80, 140, 6, 2],
  [12, 88, 55, 6, 2],
] as const
</script>

<script setup lang="ts">
import { useId } from 'vue'

export interface TabOverloadProps {
  /** Accessible description of the scene */
  label?: string
}

withDefaults(defineProps<TabOverloadProps>(), {
  label: 'Three overlapping browser windows full of placeholder content',
})

const id = `tov${useId().replace(/[^\w-]/g, '')}`
</script>

<template>
  <div class="tov" role="img" :aria-label="label">
    <svg class="tov-art" viewBox="0 0 360 240" aria-hidden="true">
      <defs>
        <linearGradient :id="`${id}-blob-h`" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#FFB89E" stop-opacity="0.3" />
          <stop offset="50%" stop-color="#C8A8E5" stop-opacity="0.3" />
          <stop offset="100%" stop-color="#A8B5FF" stop-opacity="0.3" />
        </linearGradient>
        <linearGradient :id="`${id}-blob-v`" x1="0%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stop-color="#FF6B5C" stop-opacity="0.3" />
          <stop offset="100%" stop-color="#FFB89E" stop-opacity="0.3" />
        </linearGradient>
        <filter :id="`${id}-blur`" x="-200%" y="-200%" width="500%" height="500%">
          <feGaussianBlur stdDeviation="12" />
        </filter>
        <linearGradient :id="`${id}-stroke`" x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#B5C0FF" />
          <stop offset="40%" stop-color="#D5BBEF" />
          <stop offset="75%" stop-color="#FFC5AB" />
          <stop offset="100%" stop-color="#FFB5BC" />
        </linearGradient>
      </defs>

      <!-- Each window: glow, frame, content; the next window covers any overflow -->
      <g v-for="{ n, x, y } in WINDOWS" :key="n">
        <g :class="`tov-blobs tov-blobs-${n}`">
          <ellipse :cx="x + 70" :cy="y + 8" rx="90" ry="14" :fill="`url(#${id}-blob-h)`" :filter="`url(#${id}-blur)`" />
          <ellipse :cx="x + 8" :cy="y + 96" rx="14" ry="90" :fill="`url(#${id}-blob-v)`" :filter="`url(#${id}-blur)`" />
        </g>
        <g :class="`tov-tab tov-tab-${n}`" :transform="`translate(${x} ${y})`">
          <rect class="tov-frame" width="380" height="300" rx="6" fill="#F4F5F7" stroke="#E4E7EC" stroke-width="0.7" />
          <circle v-for="cx in DOTS" :key="cx" class="tov-dot" :cx="cx" cy="14" r="3" fill="#CCCCCC" />
          <rect class="tov-page" x="4" y="24" width="372" height="272" rx="5" fill="#FFFFFF" stroke="#E4E7EC" stroke-width="0.7" />
        </g>
        <g :class="`tov-content tov-content-${n}`" :transform="`translate(${x} ${y})`">
          <rect v-for="(b, k) in BARS" :key="k" class="tov-bar" :x="b[0]" :y="b[1]" :width="b[2]" :height="b[3]" :rx="b[4]" fill="#EFF1F4" />
        </g>
      </g>

      <!-- Active-window decoration (coloured dots and outline), on one window at a time -->
      <g v-for="{ n, x, y } in WINDOWS" :key="n" :class="`tov-front tov-front-${n}`">
        <circle :cx="x + 14" :cy="y + 14" r="3" fill="#FF6B5C" />
        <circle :cx="x + 24" :cy="y + 14" r="3" fill="#FFB89E" />
        <circle :cx="x + 34" :cy="y + 14" r="3" fill="#A8B5FF" />
        <path
          :d="`M ${x} 240 L ${x} ${y + 6} A 6 6 0 0 1 ${x + 6} ${y} L ${n === 3 ? 360 : x + 95} ${y}`"
          fill="none"
          :stroke="`url(#${id}-stroke)`"
          stroke-width="0.8"
        />
      </g>
    </svg>
  </div>
</template>

<style>
.tov {
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 2;
  overflow: hidden;
  /* Fade out towards the right and bottom edge */
  -webkit-mask-image:
    linear-gradient(to right, #000 70%, transparent 100%),
    linear-gradient(to bottom, #000 70%, transparent 100%);
  -webkit-mask-composite: source-in;
  mask-image:
    linear-gradient(to right, #000 70%, transparent 100%),
    linear-gradient(to bottom, #000 70%, transparent 100%);
  mask-composite: intersect;
}
.tov-art { position: absolute; inset: 0; display: block; width: 100%; height: 100%; }

/* Placeholder blocks shimmer softly */
.tov-bar { animation: tov-shimmer 2.4s ease-in-out infinite; }
@keyframes tov-shimmer {
  0%, 100% { fill: #EFF1F4; }
  50% { fill: #DDE1E5; }
}

/* The highlight follows the hovered window; the front window is active by default */
.tov-blobs, .tov-front { opacity: 0; pointer-events: none; transition: opacity 0.3s ease; }
.tov-content { opacity: 0.2; pointer-events: none; transition: opacity 0.3s ease; }
.tov-blobs-3, .tov-front-3, .tov-content-3 { opacity: 1; }

.tov-art:has(.tov-tab-1:hover) .tov-blobs-1,
.tov-art:has(.tov-tab-1:hover) .tov-front-1,
.tov-art:has(.tov-tab-1:hover) .tov-content-1,
.tov-art:has(.tov-tab-2:hover) .tov-blobs-2,
.tov-art:has(.tov-tab-2:hover) .tov-front-2,
.tov-art:has(.tov-tab-2:hover) .tov-content-2 { opacity: 1; }
.tov-art:has(.tov-tab-1:hover, .tov-tab-2:hover) .tov-blobs-3,
.tov-art:has(.tov-tab-1:hover, .tov-tab-2:hover) .tov-front-3 { opacity: 0; }
.tov-art:has(.tov-tab-1:hover, .tov-tab-2:hover) .tov-content-3 { opacity: 0.2; }

@media (prefers-reduced-motion: reduce) {
  .tov-bar { animation: none; }
  .tov-blobs, .tov-front, .tov-content { transition: none; }
}

:is(.dark, [data-theme="dark"]) .tov-frame { fill: #1b1b1d; stroke: rgba(255, 255, 255, 0.1); }
:is(.dark, [data-theme="dark"]) .tov-dot { fill: #3a3a3f; }
:is(.dark, [data-theme="dark"]) .tov-page { fill: #232326; stroke: rgba(255, 255, 255, 0.08); }
:is(.dark, [data-theme="dark"]) .tov-bar { fill: #2e2e32; }
@media (prefers-reduced-motion: no-preference) {
  :is(.dark, [data-theme="dark"]) .tov-bar { animation-name: tov-shimmer-dark; }
}
@keyframes tov-shimmer-dark {
  0%, 100% { fill: #2e2e32; }
  50% { fill: #3a3a3f; }
}
</style>
