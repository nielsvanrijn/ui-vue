<script setup lang="ts">
import { computed } from 'vue'
import type { HealthBar } from './health'

// One strip of bars, drawn as a few paths so long strips stay cheap
const props = defineProps<{
  /** From left to right; null where the agent has no slot yet */
  bars: (HealthBar | null)[]
  width: number
  /** The bar someone points at */
  active?: number
  /** How many bars came in at the end: the strip glides on by that many */
  shift?: number
  /** Changes with every new bar, so the glide starts over */
  newest?: number
}>()

const H = 16

const size = computed(() => {
  const n = Math.max(1, props.bars.length)
  const gap = Math.min(3, (props.width / n) * 0.36)
  const w = Math.max(0.5, (props.width - gap * (n - 1)) / n)
  return { w, pitch: w + gap, r: Math.min(1.5, w / 3) }
})

function rect(i: number, h: number) {
  const { w, pitch, r: round } = size.value
  const r = Math.min(round, h / 2)
  const x = i * pitch
  const y = H - h
  return `M${(x + r).toFixed(2)} ${y.toFixed(2)}h${(w - 2 * r).toFixed(2)}a${r} ${r} 0 0 1 ${r} ${r}v${(h - 2 * r).toFixed(2)}a${r} ${r} 0 0 1 ${-r} ${r}h${(-(w - 2 * r)).toFixed(2)}a${r} ${r} 0 0 1 ${-r} ${-r}v${(-(h - 2 * r)).toFixed(2)}a${r} ${r} 0 0 1 ${r} ${-r}z`
}
const failedHeight = (rate: number) => Math.min(H, 4 + 12 * Math.sqrt(rate))

const parts = computed(() => {
  const d = { idle: '', none: '', unstable: '', failing: '', fresh: '' }
  props.bars.forEach((bar, i) => {
    if (!bar || i === props.active) return
    if (props.shift && i === props.bars.length - 1) {
      d.fresh = rect(i, H)
      return
    }
    if (bar.runs) d.idle += rect(i, H)
    else d.none += rect(i, H)
    if (bar.rate > 0) d[bar.tone === 'failing' ? 'failing' : 'unstable'] += rect(i, failedHeight(bar.rate))
  })
  return d
})
const last = computed(() => (props.shift ? props.bars.at(-1) : undefined))
const lit = computed(() => (props.active == null ? null : props.bars[props.active]))
</script>

<template>
  <svg class="ahlc-svg" :width="width" :height="H" :viewBox="`0 0 ${width} ${H}`" aria-hidden="true">
    <g :key="shift ? newest : 0" :class="shift ? 'ahlc-glide' : undefined" :style="{ '--ahlc-shift': `${size.pitch * (shift ?? 0)}px` }">
      <path class="ahlc-idle" :d="parts.idle" />
      <path class="ahlc-idle" opacity="0.45" :d="parts.none" />
      <g class="ahlc-bad" :data-back="active != null || undefined">
        <path class="ahlc-unstable" :d="parts.unstable" />
        <path class="ahlc-failing" :d="parts.failing" />
      </g>
      <g v-if="last && parts.fresh" class="ahlc-fresh">
        <path class="ahlc-idle" :d="parts.fresh" />
        <path v-if="last.rate > 0" :class="`ahlc-${last.tone === 'failing' ? 'failing' : 'unstable'}`" :d="rect(bars.length - 1, failedHeight(last.rate))" />
      </g>
      <template v-if="lit && active != null">
        <path class="ahlc-lit" :d="rect(active, H)" />
        <path v-if="lit.rate > 0" :class="`ahlc-${lit.tone === 'failing' ? 'failing' : 'unstable'}`" :d="rect(active, failedHeight(lit.rate))" />
      </template>
    </g>
  </svg>
</template>
