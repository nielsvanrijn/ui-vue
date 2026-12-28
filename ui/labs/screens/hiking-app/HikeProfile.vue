<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue'
import { profileOf, type Trail } from './hikeData'

/** The trail from the side. All trails share one scale, so a higher one is drawn higher. */
const props = defineProps<{
  trail: Trail
  /** How far the walker is, 0–1; without it the profile is a preview */
  part?: number
  stops?: boolean
}>()

const LOW = 1390
const HIGH = 1850
const goal = computed(() => profileOf(props.trail).map(e => 100 - (e - LOW) / (HIGH - LOW) * 100))
const heights = shallowRef(goal.value)

const line = computed(() => heights.value.map((y, i) => `${i ? 'L' : 'M'}${(i / (heights.value.length - 1) * 100).toFixed(2)} ${y.toFixed(2)}`).join(''))
const area = computed(() => `${line.value}L100 100L0 100Z`)

function yAt(part: number) {
  const f = Math.max(0, Math.min(1, part)) * (heights.value.length - 1)
  const i = Math.min(heights.value.length - 2, Math.floor(f))
  return heights.value[i]! + (heights.value[i + 1]! - heights.value[i]!) * (f - i)
}

// Another trail: the ground moves to its new shape
let raf = 0
watch(goal, (to) => {
  cancelAnimationFrame(raf)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    heights.value = to
    return
  }
  const from = heights.value
  const began = performance.now()
  const step = (now: number) => {
    const t = Math.min(1, Math.max(0, now - began) / 700)
    const eased = 1 - (1 - t) ** 4
    heights.value = to.map((y, i) => from[i]! + (y - from[i]!) * eased)
    if (t < 1) raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
})
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <div class="hkf relative" aria-hidden="true">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="absolute inset-0 size-full overflow-visible">
      <path :d="area" class="hkf-area" />
      <path :d="line" fill="none" class="hkf-line" :class="{ 'hkf-ahead': part !== undefined }" vector-effect="non-scaling-stroke" />
    </svg>
    <div v-if="part !== undefined" class="absolute -inset-y-2 left-0 overflow-hidden" :style="{ width: `${part * 100}%` }">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="absolute top-2 left-0 h-[calc(100%-1rem)] overflow-visible" :style="{ width: `${100 / Math.max(part, 0.001)}%` }">
        <path :d="area" class="hkf-walked" />
        <path :d="line" fill="none" class="hkf-line hkf-done" vector-effect="non-scaling-stroke" />
      </svg>
    </div>
    <template v-if="stops">
      <span
        v-for="s in trail.stops.slice(0, -1)"
        :key="s.name"
        class="hkf-stop absolute size-2 -translate-1/2 rounded-full"
        :class="{ 'hkf-passed': (part ?? 0) >= s.part }"
        :style="{ left: `${s.part * 100}%`, top: `${yAt(s.part)}%` }"
      />
    </template>
    <span v-if="part !== undefined" class="hkf-you absolute size-4 -translate-1/2 rounded-full" :style="{ left: `${part * 100}%`, top: `${yAt(part)}%` }" />
  </div>
</template>

<style>
.hkf-area { fill: var(--hk-ink); opacity: 0.12; }
.hkf-walked { fill: var(--hk-route); opacity: 0.16; }
.hkf-line { stroke: var(--ui-text-highlighted); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.hkf-ahead { stroke: var(--ui-text-dimmed); }
.hkf-done { stroke: var(--hk-route); stroke-width: 2.5; }
.hkf-stop { background: var(--ui-bg); box-shadow: inset 0 0 0 2px var(--ui-text-dimmed); }
.hkf-passed { box-shadow: inset 0 0 0 2px var(--hk-route); }
.hkf-you { background: var(--hk-route); box-shadow: 0 0 0 3px var(--ui-bg), 0 2px 6px rgb(0 0 0 / 0.25); }
</style>
