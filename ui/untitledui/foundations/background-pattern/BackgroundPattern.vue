<script lang="ts">
export type BackgroundPatternName = 'circle' | 'square' | 'grid' | 'grid-check'
export type BackgroundPatternSize = 'sm' | 'md' | 'lg'

interface Geometry {
  box: number
  /** Radial fade: centre and radii in user units */
  fade: { cx: number, cy: number, rx: number, ry: number, stop: number }
}

const BOX = { sm: 336, md: 480, lg: 768 } as const

function range(n: number, from = 0) {
  return Array.from({ length: n }, (_, i) => i + from)
}

/** Circles: radii 47.5 apart by the size's step */
function circles(size: BackgroundPatternSize) {
  const step = { sm: 24, md: 32, lg: 48 }[size]
  const count = { sm: 6, md: 7, lg: 8 }[size]
  return range(count).map(k => 47.5 + step * k)
}

/** Rounded squares tilted by 12.5°, growing by the size's step */
function squares(size: BackgroundPatternSize) {
  const step = { sm: 48, md: 64, lg: 96 }[size]
  const count = { sm: 6, md: 7, lg: 8 }[size]
  return range(count).map(k => 95 + step * k)
}
</script>

<script setup lang="ts">
import { computed, useId } from 'vue'

export interface BackgroundPatternProps {
  pattern: BackgroundPatternName
  /** Width of the pattern; `grid-check` has sm and md cells on one 960px field (lg draws md) */
  size?: BackgroundPatternSize
}

const props = withDefaults(defineProps<BackgroundPatternProps>(), { size: 'lg' })

const id = `ubp-${useId()}`

const geometry = computed<Geometry>(() => {
  if (props.pattern === 'grid-check')
    return { box: 960, fade: { cx: 480, cy: 0, rx: 501.059, ry: 960, stop: 0.953125 } }
  const box = props.pattern === 'square' && props.size === 'lg' ? 910 : BOX[props.size]
  const r = BOX[props.size] / 2
  return { box, fade: { cx: box / 2, cy: box / 2, rx: r, ry: r, stop: 1 } }
})

const center = computed(() => geometry.value.box / 2)
const gridStep = computed(() => ({ sm: 24, md: 32, lg: 48 })[props.size])
const gridLines = computed(() => range(geometry.value.box / gridStep.value))

const checkCell = computed(() => (props.size === 'sm' ? 64 : 96))
const checkLines = computed(() => range(960 / checkCell.value, 1).map(k => k * checkCell.value - 0.5))
/** Filled cells as [column, row], as in the original */
const checkFills = computed<[number, number][]>(() => props.size === 'sm'
  ? [[2, 1], [11, 1], [4, 2], [8, 2], [12, 3], [0, 4], [5, 4], [3, 5], [9, 5], [12, 5], [6, 6], [4, 7], [10, 7], [2, 8], [13, 8], [6, 9], [4, 10], [11, 10], [8, 11], [13, 11], [4, 12], [1, 13], [10, 13], [7, 14], [14, 14]]
  : [[2, 1], [8, 1], [0, 2], [6, 2], [9, 3], [3, 4], [0, 5], [6, 5], [3, 7], [9, 7], [0, 8], [6, 8]])
</script>

<template>
  <svg
    :width="geometry.box"
    :height="geometry.box"
    :viewBox="`0 0 ${geometry.box} ${geometry.box}`"
    fill="none"
    aria-hidden="true"
    class="ubp pointer-events-none"
    :data-pattern="pattern"
  >
    <defs>
      <radialGradient
        :id="`${id}-fade`"
        cx="0"
        cy="0"
        r="1"
        gradientUnits="userSpaceOnUse"
        :gradientTransform="`translate(${geometry.fade.cx} ${geometry.fade.cy}) rotate(90) scale(${geometry.fade.ry} ${geometry.fade.rx})`"
      >
        <stop />
        <stop :offset="geometry.fade.stop" stop-opacity="0" />
      </radialGradient>
      <mask :id="`${id}-mask`" style="mask-type: alpha" maskUnits="userSpaceOnUse" x="0" y="0" :width="geometry.box" :height="geometry.box">
        <rect :width="geometry.box" :height="geometry.box" :fill="`url(#${id}-fade)`" />
      </mask>
    </defs>

    <g :mask="`url(#${id}-mask)`" stroke="currentColor">
      <template v-if="pattern === 'circle'">
        <circle v-for="r in circles(size)" :key="r" :cx="center" :cy="center" :r="r" />
      </template>

      <template v-else-if="pattern === 'square'">
        <g :transform="`rotate(-12.5 ${center} ${center})`">
          <rect
            v-for="s in squares(size)"
            :key="s"
            :x="center - s / 2"
            :y="center - s / 2"
            :width="s"
            :height="s"
            :rx="size === 'lg' ? 19.5 : 11.5"
          />
        </g>
      </template>

      <template v-else-if="pattern === 'grid'">
        <line v-for="k in gridLines" :key="`v${k}`" :x1="k * gridStep + 0.5" :x2="k * gridStep + 0.5" :y2="geometry.box" />
        <line v-for="k in gridLines" :key="`h${k}`" :y1="(k + 1) * gridStep - 0.5" :x2="geometry.box" :y2="(k + 1) * gridStep - 0.5" />
        <rect x="0.5" y="0.5" :width="geometry.box - 1" :height="geometry.box - 1" />
      </template>

      <template v-else>
        <rect
          v-for="[c, r] in checkFills"
          :key="`${c}-${r}`"
          class="ubp-cell"
          stroke="none"
          :x="c * checkCell"
          :y="r * checkCell"
          :width="checkCell"
          :height="checkCell"
        />
        <line v-for="x in checkLines" :key="`v${x}`" :x1="x" :x2="x" :y2="960" />
        <line v-for="y in checkLines" :key="`h${y}`" :y1="y" :x2="960" :y2="y" />
        <rect x="0.5" y="0.5" width="959" height="959" />
      </template>
    </g>
  </svg>
</template>

<style>
.ubp { color: var(--ui-border); }
.ubp[data-pattern="grid-check"] { color: var(--ui-border-accented); }
.ubp-cell { fill: var(--ui-bg-elevated); }
</style>
