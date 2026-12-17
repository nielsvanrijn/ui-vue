<script lang="ts">
/** A tile's outline from its top centre to its bottom centre, one side (-1 left, 1 right) */
function wrap(cx: number, top: number, size: number, r: number, side: -1 | 1) {
  const x = cx + side * size / 2
  const sweep = side < 0 ? 0 : 1
  return `M${cx} ${top} H${x - side * r} A${r} ${r} 0 0 ${sweep} ${x} ${top + r} V${top + size - r} A${r} ${r} 0 0 ${sweep} ${x - side * r} ${top + size} H${cx}`
}

/** Each branch: its line and the tile it ends on (centre x, top, size, corner radius) */
const BRANCHES = [
  { d: 'M160 52 V120', tile: [160, 120, 64, 14] },
  { d: 'M160 52 C 160 86, 72 86, 72 130', tile: [72, 130, 56, 12] },
  { d: 'M160 52 C 160 86, 248 86, 248 130', tile: [248, 130, 56, 12] },
] as const

/** One pulse is four stacked dashes: a bright core with softer tails (length, start offset, opacity) */
const LAYERS = [
  [36, 36, 0.18],
  [25, 30.5, 0.38],
  [15, 25.5, 0.7],
  [7, 21.5, 1],
] as const
const TRAVEL = 136
const STAGGER = 0.6

const PULSES = BRANCHES.flatMap(({ d, tile: [cx, top, size, r] }, b) => {
  const delay = `${b * STAGGER}s`
  const paths = [
    { kind: 'flow', d },
    { kind: 'wrap', d: wrap(cx, top, size, r, -1) },
    { kind: 'wrap', d: wrap(cx, top, size, r, 1) },
  ]
  return paths.flatMap(p => LAYERS.map(([dash, from, opacity]) => ({
    ...p,
    opacity,
    style: { 'strokeDasharray': `${dash} 200`, '--from': from, '--to': from - TRAVEL, 'animationDelay': delay },
  })))
})

const GMAIL = ['M44.2255 5.76727H56.4051V41.0239C56.4051 43.148 54.683 44.8701 52.5589 44.8701H46.1486C45.8961 44.8701 45.646 44.8204 45.4127 44.7237C45.1794 44.6271 44.9674 44.4854 44.7888 44.3069C44.6102 44.1283 44.4686 43.9163 44.3719 43.683C44.2753 43.4497 44.2255 43.1996 44.2255 42.947V5.76727Z', 'M12.1796 5.76727H0V41.0239C0 43.148 1.72213 44.8701 3.84618 44.8701H10.2565C10.509 44.8701 10.7591 44.8204 10.9924 44.7237C11.2257 44.6271 11.4377 44.4854 11.6163 44.3069C11.7949 44.1283 11.9365 43.9163 12.0332 43.683C12.1298 43.4497 12.1796 43.1996 12.1796 42.947V5.76727Z', 'M10.0085 1.42778C7.43377 -0.736342 3.5924 -0.403647 1.42828 2.17105C-0.735843 4.74543 -0.403148 8.58681 2.17155 10.7512L26.5557 31.2479C27.0178 31.6362 27.602 31.8492 28.2056 31.8492C28.8091 31.8492 29.3934 31.6362 29.8554 31.2479L54.2396 10.7509C56.814 8.58681 57.1467 4.74543 54.9825 2.17073C52.8184 -0.403648 48.977 -0.736342 46.4027 1.42778L28.2054 16.724L10.0085 1.42778Z']
const SLACK = [
  ['#E01E5A', 'M53.841 161.32c0 14.832-11.987 26.82-26.819 26.82S.203 176.152.203 161.32c0-14.831 11.987-26.818 26.82-26.818H53.84zm13.41 0c0-14.831 11.987-26.818 26.819-26.818s26.819 11.987 26.819 26.819v67.047c0 14.832-11.987 26.82-26.82 26.82c-14.83 0-26.818-11.988-26.818-26.82z'],
  ['#36C5F0', 'M94.07 53.638c-14.832 0-26.82-11.987-26.82-26.819S79.239 0 94.07 0s26.819 11.987 26.819 26.819v26.82zm0 13.613c14.832 0 26.819 11.987 26.819 26.819s-11.987 26.819-26.82 26.819H26.82C11.987 120.889 0 108.902 0 94.069c0-14.83 11.987-26.818 26.819-26.818z'],
  ['#2EB67D', 'M201.55 94.07c0-14.832 11.987-26.82 26.818-26.82s26.82 11.988 26.82 26.82s-11.988 26.819-26.82 26.819H201.55zm-13.41 0c0 14.832-11.988 26.819-26.82 26.819c-14.831 0-26.818-11.987-26.818-26.82V26.82C134.502 11.987 146.489 0 161.32 0s26.819 11.987 26.819 26.819z'],
  ['#ECB22E', 'M161.32 201.55c14.832 0 26.82 11.987 26.82 26.818s-11.988 26.82-26.82 26.82c-14.831 0-26.818-11.988-26.818-26.82V201.55zm0-13.41c-14.831 0-26.818-11.988-26.818-26.82c0-14.831 11.987-26.818 26.819-26.818h67.25c14.832 0 26.82 11.987 26.82 26.819s-11.988 26.819-26.82 26.819z'],
] as const
const NOTION_PAGE = 'M16.092 11.538L164.09.608c18.179-1.56 22.85-.508 34.28 7.801l47.243 33.282C253.406 47.414 256 48.975 256 55.207v182.527c0 11.439-4.155 18.205-18.696 19.24L65.44 267.378c-10.913.517-16.11-1.043-21.825-8.327L8.826 213.814C2.586 205.487 0 199.254 0 191.97V29.726c0-9.352 4.155-17.153 16.092-18.188'
const NOTION_MARK = 'M164.09.608L16.092 11.538C4.155 12.573 0 20.374 0 29.726v162.245c0 7.284 2.585 13.516 8.826 21.843l34.789 45.237c5.715 7.284 10.912 8.844 21.825 8.327l171.864-10.404c14.532-1.035 18.696-7.801 18.696-19.24V55.207c0-5.911-2.336-7.614-9.21-12.66l-1.185-.856L198.37 8.409C186.94.1 182.27-.952 164.09.608M69.327 52.22c-14.033.945-17.216 1.159-25.186-5.323L23.876 30.778c-2.06-2.086-1.026-4.69 4.163-5.207l142.274-10.395c11.947-1.043 18.17 3.12 22.842 6.758l24.401 17.68c1.043.525 3.638 3.637.517 3.637L71.146 52.095zm-16.36 183.954V81.222c0-6.767 2.077-9.887 8.3-10.413L230.02 60.93c5.724-.517 8.31 3.12 8.31 9.879v153.917c0 6.767-1.044 12.49-10.387 13.008l-161.487 9.361c-9.343.517-13.489-2.594-13.489-10.921M212.377 89.53c1.034 4.681 0 9.362-4.681 9.897l-7.783 1.542v114.404c-6.758 3.637-12.981 5.715-18.18 5.715c-8.308 0-10.386-2.604-16.609-10.396l-50.898-80.079v77.476l16.1 3.646s0 9.362-12.989 9.362l-35.814 2.077c-1.043-2.086 0-7.284 3.63-8.318l9.351-2.595V109.823l-12.98-1.052c-1.044-4.68 1.55-11.439 8.826-11.965l38.426-2.585l52.958 81.113v-71.76l-13.498-1.552c-1.043-5.733 3.111-9.896 8.3-10.404z'
</script>

<script setup lang="ts">
import { useId } from 'vue'

export interface OutreachBranchesProps {
  /** Accessible description of the scene */
  label?: string
}

withDefaults(defineProps<OutreachBranchesProps>(), {
  label: 'Lines branching out to Gmail, Slack and Notion tiles',
})

const id = `obr${useId().replace(/[^\w-]/g, '')}`
</script>

<template>
  <div class="obr" role="img" :aria-label="label">
    <svg class="obr-art" viewBox="0 0 320 240" aria-hidden="true">
      <defs>
        <!-- Drop shadow plus a thin light-grey inner edge at the bottom of each tile -->
        <filter :id="`${id}-tile`" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur in="SourceAlpha" stdDeviation="4" result="dropBlur" />
          <feOffset in="dropBlur" dx="0" dy="3" result="dropOffset" />
          <feFlood class="obr-drop" flood-color="#000000" flood-opacity="0.06" result="dropColor" />
          <feComposite in="dropColor" in2="dropOffset" operator="in" result="dropShadow" />
          <feOffset in="SourceAlpha" dx="0" dy="-4" result="alphaUp" />
          <feComposite in="SourceAlpha" in2="alphaUp" operator="out" result="sliver" />
          <feFlood class="obr-sliver" flood-color="#EAECEF" flood-opacity="1" result="innerColor" />
          <feComposite in="innerColor" in2="sliver" operator="in" result="innerShadow" />
          <feMerge>
            <feMergeNode in="dropShadow" />
            <feMergeNode in="SourceGraphic" />
            <feMergeNode in="innerShadow" />
          </feMerge>
        </filter>
        <filter :id="`${id}-blur`" x="-60%" y="-200%" width="220%" height="500%">
          <feGaussianBlur stdDeviation="11" />
        </filter>
        <linearGradient :id="`${id}-blob`" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#FFA0AB" stop-opacity="0.55" />
          <stop offset="33%" stop-color="#FFB89E" stop-opacity="0.55" />
          <stop offset="66%" stop-color="#C8A8E5" stop-opacity="0.55" />
          <stop offset="100%" stop-color="#A8B5FF" stop-opacity="0.55" />
        </linearGradient>
        <linearGradient :id="`${id}-edge`" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop class="obr-gray" offset="0%" stop-color="#E4E7EC" />
          <stop offset="18%" stop-color="#FFB5BC" />
          <stop offset="40%" stop-color="#FFC5AB" />
          <stop offset="60%" stop-color="#D5BBEF" />
          <stop offset="82%" stop-color="#B5C0FF" />
          <stop class="obr-gray" offset="100%" stop-color="#E4E7EC" />
        </linearGradient>
        <linearGradient :id="`${id}-pulse`" gradientUnits="userSpaceOnUse" x1="40" y1="0" x2="280" y2="0">
          <stop offset="0%" stop-color="#FF8A96" />
          <stop offset="33%" stop-color="#FFA77F" />
          <stop offset="66%" stop-color="#B98EE5" />
          <stop offset="100%" stop-color="#8E9DFF" />
        </linearGradient>
        <linearGradient :id="`${id}-gm0`" x1="50.3153" y1="5.76727" x2="50.3153" y2="44.8701" gradientUnits="userSpaceOnUse">
          <stop stop-color="#60D673" />
          <stop offset="0.17" stop-color="#42C868" />
          <stop offset="0.39" stop-color="#0EBC5F" />
          <stop offset="0.62" stop-color="#00A9BB" />
          <stop offset="0.86" stop-color="#3C90FF" />
          <stop offset="1" stop-color="#3186FF" />
        </linearGradient>
        <linearGradient :id="`${id}-gm1`" x1="6.04194e-05" y1="6.45153" x2="56.4107" y2="6.45153" gradientUnits="userSpaceOnUse">
          <stop offset="0.08" stop-color="#FF63A0" />
          <stop offset="0.3" stop-color="#FC413D" />
          <stop offset="0.5" stop-color="#FC413D" />
          <stop offset="0.65" stop-color="#FC413D" />
          <stop offset="0.72" stop-color="#FC5C30" />
          <stop offset="0.86" stop-color="#FEB10C" />
          <stop offset="0.91" stop-color="#FEC700" />
          <stop offset="0.96" stop-color="#FFDB0F" />
        </linearGradient>
      </defs>

      <g class="obr-lines" fill="none" stroke="#E4E7EC" stroke-width="1.2" stroke-linecap="round">
        <path v-for="b in BRANCHES" :key="b.d" :d="b.d" />
      </g>

      <!-- Gmail -->
      <rect x="44" y="130" width="56" height="56" rx="12" class="obr-tile" fill="#FFFFFF" stroke="#E4E7EC" stroke-width="0.5" :filter="`url(#${id}-tile)`" />
      <svg x="57" y="146.07" width="30" :height="(30 * 44.8722) / 56.4108" viewBox="0 0 56.4108 44.8722" fill="none">
        <path :d="GMAIL[0]" :fill="`url(#${id}-gm0)`" />
        <path :d="GMAIL[1]" fill="#FC413D" />
        <path :d="GMAIL[2]" :fill="`url(#${id}-gm1)`" />
      </svg>

      <!-- Notion -->
      <rect x="220" y="130" width="56" height="56" rx="12" class="obr-tile" fill="#FFFFFF" stroke="#E4E7EC" stroke-width="0.5" :filter="`url(#${id}-tile)`" />
      <svg x="234" y="143" width="28" height="30" viewBox="0 0 256 268">
        <path class="obr-notion-page" fill="#FFFFFF" :d="NOTION_PAGE" />
        <path class="obr-mark" fill="#171717" :d="NOTION_MARK" />
      </svg>

      <!-- Slack, in the middle, with a soft coloured glow and a coloured bottom edge -->
      <ellipse cx="160" cy="184" rx="40" ry="13" :fill="`url(#${id}-blob)`" :filter="`url(#${id}-blur)`" />
      <rect x="128" y="120" width="64" height="64" rx="14" class="obr-tile" fill="#FFFFFF" stroke="#E4E7EC" stroke-width="0.5" :filter="`url(#${id}-tile)`" />
      <path d="M128 170 A 14 14 0 0 0 142 184 L178 184 A 14 14 0 0 0 192 170" fill="none" :stroke="`url(#${id}-edge)`" stroke-width="0.5" />
      <svg x="146" y="138" width="28" height="28" viewBox="0 0 256 256">
        <path v-for="[fill, d] in SLACK" :key="fill" :fill="fill" :d="d" />
      </svg>

      <!-- Pulses run down each line, then split around its tile -->
      <g :stroke="`url(#${id}-pulse)`">
        <path
          v-for="(p, k) in PULSES"
          :key="k"
          :class="`obr-${p.kind}`"
          pathLength="100"
          :d="p.d"
          :stroke-opacity="p.opacity"
          :style="p.style"
        />
      </g>
    </svg>
  </div>
</template>

<style>
.obr {
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 2;
  overflow: hidden;
}
.obr-art { position: absolute; inset: 0; display: block; width: 100%; height: 100%; }
.obr-flow, .obr-wrap {
  fill: none;
  stroke-linecap: round;
  stroke-dashoffset: var(--from);
  opacity: 0;
  animation-duration: 4.2s;
  animation-iteration-count: infinite;
}
.obr-flow { stroke-width: 1; animation-name: obr-flow; }
.obr-wrap { stroke-width: 0.8; animation-name: obr-wrap; }
@keyframes obr-flow {
  0% { stroke-dashoffset: var(--from); opacity: 0.8; animation-timing-function: cubic-bezier(0.7, 0, 0.3, 1); }
  40% { stroke-dashoffset: var(--to); opacity: 0.8; }
  40.1%, 100% { stroke-dashoffset: var(--to); opacity: 0; }
}
@keyframes obr-wrap {
  0%, 23.2% { stroke-dashoffset: var(--from); opacity: 0; }
  23.3% { stroke-dashoffset: var(--from); opacity: 0.45; animation-timing-function: cubic-bezier(0.7, 0, 0.3, 1); }
  61.8% { stroke-dashoffset: var(--to); opacity: 0.45; }
  61.9%, 100% { stroke-dashoffset: var(--to); opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .obr-flow, .obr-wrap { animation: none; opacity: 0; }
}

:is(.dark, [data-theme="dark"]) .obr-lines { stroke: rgba(255, 255, 255, 0.14); }
:is(.dark, [data-theme="dark"]) .obr-tile { fill: #232326; stroke: rgba(255, 255, 255, 0.08); }
:is(.dark, [data-theme="dark"]) .obr-drop { flood-opacity: 0.4; }
:is(.dark, [data-theme="dark"]) .obr-sliver { flood-color: #1a1a1c; }
:is(.dark, [data-theme="dark"]) .obr-gray { stop-color: #3a3a3f; }
:is(.dark, [data-theme="dark"]) .obr-notion-page { fill: #191919; }
:is(.dark, [data-theme="dark"]) .obr-mark { fill: #ededed; }
</style>
