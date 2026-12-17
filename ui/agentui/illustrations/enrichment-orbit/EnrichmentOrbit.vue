<script setup lang="ts">
import { useId } from 'vue'

export interface EnrichmentOrbitProps {
  /** Accessible description of the scene */
  label?: string
}

withDefaults(defineProps<EnrichmentOrbitProps>(), {
  label: 'A Grok tile with data nodes orbiting around it',
})

const id = `eorb${useId().replace(/[^\w-]/g, '')}`
// Start offsets of the three orbiting nodes: 120° apart on a 22 s orbit
const nodeDelays = ['0s', '-7.33s', '-14.66s']
</script>

<template>
  <div class="eorb" role="img" :aria-label="label">
    <svg class="eorb-art" viewBox="0 0 320 240" aria-hidden="true">
      <defs>
        <!-- Drop shadow plus a thin light-grey inner edge at the bottom -->
        <filter v-for="f in [{ k: 'tile', blur: 4, dy: 3, op: 0.06, up: -4, box: 30 }, { k: 'node', blur: 2.5, dy: 2, op: 0.07, up: -3, box: 60 }]" :id="`${id}-${f.k}`" :key="f.k" :x="`-${f.box}%`" :y="`-${f.box}%`" :width="`${100 + 2 * f.box}%`" :height="`${100 + 2 * f.box}%`">
          <feGaussianBlur in="SourceAlpha" :stdDeviation="f.blur" result="dropBlur" />
          <feOffset in="dropBlur" dx="0" :dy="f.dy" result="dropOffset" />
          <feFlood class="eorb-drop" flood-color="#000000" :flood-opacity="f.op" result="dropColor" />
          <feComposite in="dropColor" in2="dropOffset" operator="in" result="dropShadow" />
          <feOffset in="SourceAlpha" dx="0" :dy="f.up" result="alphaUp" />
          <feComposite in="SourceAlpha" in2="alphaUp" operator="out" result="sliver" />
          <feFlood class="eorb-sliver" flood-color="#EAECEF" flood-opacity="1" result="innerColor" />
          <feComposite in="innerColor" in2="sliver" operator="in" result="innerShadow" />
          <feMerge>
            <feMergeNode in="dropShadow" />
            <feMergeNode in="SourceGraphic" />
            <feMergeNode in="innerShadow" />
          </feMerge>
        </filter>
        <!-- Comet gradient, fading out at both ends -->
        <linearGradient :id="`${id}-comet`">
          <stop offset="0%" stop-color="#FF6B5C" stop-opacity="0" />
          <stop offset="22%" stop-color="#FFB89E" stop-opacity="0.9" />
          <stop offset="50%" stop-color="#C8A8E5" stop-opacity="0.9" />
          <stop offset="78%" stop-color="#A8B5FF" stop-opacity="0.9" />
          <stop offset="100%" stop-color="#A8B5FF" stop-opacity="0" />
        </linearGradient>
      </defs>

      <g class="eorb-rings" fill="none" stroke="#E4E7EC" stroke-width="1.2">
        <circle cx="160" cy="120" r="56" stroke-opacity="0.45" />
        <circle cx="160" cy="120" r="80" />
      </g>

      <!-- Comets running around each ring in opposite directions -->
      <g class="eorb-spin">
        <path fill="none" :stroke="`url(#${id}-comet)`" stroke-width="1.6" stroke-linecap="round" d="M114.1 54.5 A80 80 0 0 1 205.9 54.5" />
      </g>
      <g class="eorb-spin eorb-reverse">
        <path fill="none" :stroke="`url(#${id}-comet)`" stroke-width="1.6" stroke-linecap="round" d="M120.4 80.4 A56 56 0 0 1 199.6 80.4" />
      </g>

      <rect class="eorb-tile" x="134" y="94" width="52" height="52" rx="12" fill="#FFFFFF" stroke="#E4E7EC" stroke-width="0.5" :filter="`url(#${id}-tile)`" />
      <!-- Grok mark, monochrome -->
      <svg x="147" y="107" width="26" height="26" viewBox="0 0 33.4 32" overflow="visible">
        <path class="eorb-mark" fill="#171717" d="M12.8734 20.5407L23.9549 12.3506C24.4982 11.9491 25.2747 12.1057 25.5336 12.7294C26.896 16.0185 26.2873 19.9712 23.5766 22.6851C20.866 25.3989 17.0944 25.9941 13.6471 24.6386L9.88123 26.3843C15.2826 30.0806 21.8416 29.1665 25.9403 25.0601C29.1914 21.8051 30.1983 17.3683 29.2568 13.3673L29.2653 13.3758C27.9 7.49809 29.601 5.14871 33.0853 0.344576C33.1677 0.230667 33.2502 0.116757 33.3327 0L28.7476 4.59055V4.57631L12.8706 20.5436" />
        <path class="eorb-mark" fill="#171717" d="M10.5867 22.5312C6.70979 18.8234 7.37821 13.0852 10.6862 9.77618C13.1323 7.3271 17.14 6.32755 20.6385 7.79698L24.3959 6.05986C23.719 5.57005 22.8514 5.04322 21.8559 4.67301C17.3562 2.81914 11.969 3.7418 8.31115 7.40114C4.79271 10.9238 3.68626 16.3402 5.58628 20.9621C7.0056 24.4164 4.67893 26.8597 2.3352 29.3259C1.50465 30.2001 0.67126 31.0744 0 31.9999L10.5838 22.534" />
      </svg>

      <!-- Three nodes on the outer ring; the inner group turns back so the icons stay upright -->
      <g v-for="delay in nodeDelays" :key="delay" class="eorb-orbit" :style="{ animationDelay: delay }">
        <g class="eorb-upright" :style="{ animationDelay: delay }">
          <circle class="eorb-tile" cx="160" cy="40" r="17" fill="#FFFFFF" stroke="#E4E7EC" stroke-width="0.5" :filter="`url(#${id}-node)`" />
          <g transform="translate(154 34) scale(0.0288)" class="eorb-icon" fill="#6B6F76" fill-opacity="0.55">
            <path d="M278 88C278 115.614 300.386 138 328 138H366C393.614 138 416 160.386 416 188V228C416 255.614 393.614 278 366 278H328C300.386 278 278 300.386 278 328V366C278 393.614 255.614 416 228 416H188C160.386 416 138 393.614 138 366V328C138 300.386 115.614 278 88 278H50C22.3858 278 0 255.614 0 228V188C0 160.386 22.3858 138 50 138H88C115.614 138 138 115.614 138 88V50C138 22.3858 160.386 0 188 0H228C255.614 0 278 22.3858 278 50V88ZM140 226C140 253.614 162.386 276 190 276H226C253.614 276 276 253.614 276 226V190C276 162.386 253.614 140 226 140H190C162.386 140 140 162.386 140 190V226Z" />
          </g>
        </g>
      </g>
    </svg>
  </div>
</template>

<style>
.eorb {
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 2;
  overflow: hidden;
}
.eorb-art {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}

.eorb-spin {
  transform-origin: 160px 120px;
  animation: eorb-turn 7s linear infinite;
}
.eorb-reverse { animation-direction: reverse; }

.eorb-orbit {
  transform-origin: 160px 120px;
  animation: eorb-turn 22s linear infinite;
}
.eorb-upright {
  transform-box: fill-box;
  transform-origin: center;
  animation: eorb-turn 22s linear infinite reverse;
}
@keyframes eorb-turn {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

/* Paused rather than removed, so the nodes keep their staggered spots on the ring */
@media (prefers-reduced-motion: reduce) {
  .eorb-spin, .eorb-orbit, .eorb-upright { animation-play-state: paused; }
}

.dark .eorb-rings { stroke: rgba(255, 255, 255, 0.14); }
.dark .eorb-tile { fill: #232326; stroke: rgba(255, 255, 255, 0.08); }
.dark .eorb-drop { flood-opacity: 0.4; }
.dark .eorb-sliver { flood-color: #1a1a1c; }
.dark .eorb-icon { fill: #c4c4c4; }
.dark .eorb-mark { fill: #ededed; }
</style>
