<script setup lang="ts">
import { useId } from 'vue'

defineProps<{
  /** Night falls and the light in the cabin goes on */
  lit?: boolean
}>()

const id = `ftg-${useId()}`
const STARS = [[24, 22, 1], [58, 40, 0.7], [92, 16, 0.8], [121, 47, 0.6], [148, 25, 1.1], [181, 52, 0.7], [205, 18, 0.8], [262, 30, 0.7], [288, 14, 1], [318, 44, 0.8], [76, 62, 0.5], [334, 20, 0.6], [168, 8, 0.6], [236, 9, 0.5]]
</script>

<template>
  <svg viewBox="0 0 343 190" preserveAspectRatio="xMidYMax slice" class="ftg block size-full" :data-lit="lit || undefined" aria-hidden="true">
    <defs>
      <linearGradient :id="`${id}-dusk`" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#5b2452" />
        <stop offset="0.42" stop-color="#b9587a" />
        <stop offset="0.74" stop-color="#f7b58c" />
      </linearGradient>
      <linearGradient :id="`${id}-night`" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#140a26" />
        <stop offset="0.75" stop-color="#46265c" />
      </linearGradient>
      <radialGradient :id="`${id}-glow`">
        <stop offset="0" stop-color="#ffcf6b" stop-opacity="0.75" />
        <stop offset="0.4" stop-color="#ffb84d" stop-opacity="0.24" />
        <stop offset="1" stop-color="#ffb84d" stop-opacity="0" />
      </radialGradient>
    </defs>

    <rect width="343" height="190" :fill="`url(#${id}-dusk)`" />
    <g class="ftg-on">
      <rect width="343" height="190" :fill="`url(#${id}-night)`" />
      <circle v-for="([x, y, r], i) in STARS" :key="i" :cx="x" :cy="y" :r="r" fill="#fff3d6" />
    </g>

    <path class="ftg-far" d="M0 108 28 92 46 100 76 78 98 94 116 84 154 46 170 62 184 54 206 84 222 74 254 34 280 66 296 58 320 84 343 72V142H0Z" />
    <path class="ftg-snow" d="M154 46 170 62 164 68 157 60 149 68 138 62ZM254 34 280 66 268 66 260 54 252 65 236 57ZM296 58 309 72 300 73 294 68 287 70 284 64Z" />
    <path class="ftg-near" d="M0 128 30 112 52 120 92 98 118 114 150 100 190 124 226 104 270 84 296 104 320 94 343 108V142H0Z" />
    <rect class="ftg-water" y="139" width="343" height="51" />
    <path class="ftg-ripple" d="M18 149H74M96 149H112M52 157H138M14 166H44M84 167H168M38 177H96M128 179H176" fill="none" stroke-width="1.2" stroke-linecap="round" />
    <path class="ftg-shore" d="M176 190 190 178 204 172 216 163 238 157 262 154 343 150V190Z" />

    <path class="ftg-dark" d="M287 104H294V120H287Z" />
    <path class="ftg-front" d="M244 157V132L257 118 270 132V157Z" />
    <path class="ftg-side" d="M270 132H306V157H270Z" />
    <path class="ftg-dark" d="M257 116.500H294L310 133.500H271Z" />
    <path class="ftg-eave" d="M241 134.500 257 117.500 271 133" fill="none" stroke-width="2.400" stroke-linejoin="round" />
    <circle class="ftg-on" cx="257" cy="143" r="40" :fill="`url(#${id}-glow)`" />
    <circle class="ftg-on" cx="289" cy="144" r="40" :fill="`url(#${id}-glow)`" />
    <path class="ftg-pane" d="M252.500 138H261.500V148H252.500ZM277 139H285V147.500H277ZM291 139H299V147.500H291Z" stroke="#f4e6de" stroke-width="1.500" />
  </svg>
</template>

<style>
.ftg * { transition: fill 1.4s ease, stroke 1.4s ease, opacity 1.4s ease; }
.ftg-on { opacity: 0; }
.ftg-far { fill: #a34d76; }
.ftg-snow { fill: #ffd0b5; }
.ftg-near { fill: #6e2b59; }
.ftg-water { fill: #b7607d; }
.ftg-ripple { stroke: #f7b58c; opacity: 0.6; }
.ftg-shore { fill: #31102a; }
.ftg-front { fill: #d2412f; }
.ftg-side { fill: #ab2f28; }
.ftg-dark { fill: #260c21; }
.ftg-eave { stroke: #f4e6de; }
.ftg .ftg-pane { fill: #3b1a33; transition-duration: 0.35s; }

.ftg[data-lit] .ftg-on { opacity: 1; }
.ftg[data-lit] .ftg-far { fill: #3b2352; }
.ftg[data-lit] .ftg-snow { fill: #7d6796; }
.ftg[data-lit] .ftg-near { fill: #251338; }
.ftg[data-lit] .ftg-water { fill: #1c0f2e; }
.ftg[data-lit] .ftg-ripple { stroke: #ffcf6b; opacity: 0.32; }
.ftg[data-lit] .ftg-shore { fill: #0e0618; }
.ftg[data-lit] .ftg-front { fill: #a33129; }
.ftg[data-lit] .ftg-side { fill: #6f2024; }
.ftg[data-lit] .ftg-dark { fill: #0e0618; }
.ftg[data-lit] .ftg-eave { stroke: #cdb7bd; }
.ftg[data-lit] .ftg-pane { fill: #ffd772; }

@media (prefers-reduced-motion: reduce) {
  .ftg * { transition-duration: 0.2s; }
}
</style>
