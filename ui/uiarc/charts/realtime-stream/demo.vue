<script setup lang="ts">
import { onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import RealtimeStream from './RealtimeStream.vue'
import type { StreamPoint } from './stream'

const EVERY = 500
/** Readings between two surges */
const CALM = 46

const points = shallowRef<StreamPoint[]>([])
const card = useTemplateRef('card')
const onScreen = useOnScreen(card)

let level = 148
let turn = CALM - 33
let surge = 0
function reading(t: number): StreamPoint {
  // A random walk that leans back to the middle
  level += (146 - level) * 0.05 + (Math.random() - 0.5) * 17
  if (++turn % CALM === 0) surge = 1 + Math.floor(Math.random() * 3)
  return surge-- > 0
    ? { t, value: Math.round(330 + Math.random() * 120), anomaly: 'Surge' }
    : { t, value: Math.round(level) }
}
/** Adds what the server would have sent since the last reading */
function feed() {
  const now = Date.now()
  const list = points.value.slice(-140)
  for (let t = Math.max(now - 70 * EVERY, (list.at(-1)?.t ?? 0) + EVERY); t <= now; t += EVERY) list.push(reading(t))
  points.value = list
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => watch(onScreen, (on) => {
  clearInterval(timer)
  if (!on) return
  feed()
  timer = setInterval(feed, EVERY)
}, { immediate: true }))
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <section ref="card" class="mx-auto grid w-full max-w-160 gap-4 rounded-3xl bg-default p-3.25 tracking-[-0.005em] ring ring-default ring-inset min-[430px]:p-5.25">
    <div class="grid gap-0.5">
      <h3 class="text-sm/[16.5px] font-medium tracking-[-0.02em] text-highlighted">
        Tile server
      </h3>
      <p class="text-xs/[1.45] text-muted">
        p95 response, simulated feed
      </p>
    </div>
    <RealtimeStream :points="points" label="Tile server p95 response" unit="ms" :interval="EVERY" />
  </section>
</template>
