<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import RateLimitPlanner, { type PlannedRun } from './RateLimitPlanner.vue'
import { DAY, curve, normalize, sum } from './rate-limit'

const NOW = 10 * 60 + 30
const FROM = 11 * 60
const TO = 14 * 60 + 50

const runs = ref<PlannedRun[]>([
  { id: 'triage', name: 'Inbox triage', at: 8 * 60, peak: 46_000, rise: 45, halfLife: 70 },
  { id: 'research', name: 'Lead research', at: FROM, peak: 82_000, rise: 60, halfLife: 87 },
  { id: 'report', name: 'Report writer', at: 15 * 60 + 30, peak: 74_000, rise: 55, halfLife: 97 },
  { id: 'review', name: 'Code review', at: 18 * 60 + 30, peak: 36_000, rise: 30, halfLife: 60 },
])
const selected = ref('research')

// Measured load so far: the plan, running 12% hot with some wobble
const plan = sum(runs.value.map((r, i) => curve(normalize(r, i, 6))))
const actual = Array.from({ length: NOW - 6 * 60 + 1 }, (_, m) => plan[m]! * (1.12 + 0.07 * Math.sin(m / 11) + 0.04 * Math.sin(m / 4.3)))

// Drags Lead research back and forth through the afternoon until someone takes over
let playing = true
let raf = 0
let t0 = 0
const LEG = 5500
const HOLD = 1000
function frame(now: number) {
  if (!playing) return
  if (!t0) t0 = now
  const t = (now - t0) % (2 * (LEG + HOLD))
  const leg = t < LEG + HOLD ? t : t - LEG - HOLD
  const k = Math.min(1, Math.max(0, (leg - HOLD) / LEG))
  const e = (1 - Math.cos(Math.PI * k)) / 2
  const p = t < LEG + HOLD ? e : 1 - e
  const at = Math.round((FROM + (TO - FROM) * p) / 5) * 5
  if (runs.value[1]!.at !== at) runs.value = runs.value.map(r => (r.id === 'research' ? { ...r, at: at % DAY } : r))
  raf = requestAnimationFrame(frame)
}
function stop() {
  playing = false
  cancelAnimationFrame(raf)
}

onMounted(() => (raf = requestAnimationFrame(frame)))
onBeforeUnmount(stop)
</script>

<template>
  <div class="w-full max-w-[760px]" @pointerenter="stop" @pointerdown="stop" @focusin="stop" @keydown="stop">
    <RateLimitPlanner
      v-model:runs="runs"
      v-model:selected="selected"
      :limit="120_000"
      :now="NOW"
      :actual="actual"
      :checkpoint="{ at: 23 * 60, label: 'Nightly batch' }"
    />
  </div>
</template>
