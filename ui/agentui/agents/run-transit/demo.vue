<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import RunTransit from './RunTransit.vue'

// The migration takes 14m 06s, played back in under 14 seconds with a slight speed-up, then lands and starts over
const TOTAL = 846_000
const HOLD = 3_600
const START = 0.01
const at = (s: number) => START + 0.0585 * s + 0.00103 * s * s

const progress = ref(START)
const done = ref(false)
let timer: ReturnType<typeof setInterval> | undefined
let t0 = 0
let doneAt = 0

onMounted(() => {
  t0 = performance.now()
  timer = setInterval(() => {
    const now = performance.now()
    if (done.value) {
      if (now - doneAt < HOLD) return
      t0 = now
      done.value = false
      progress.value = START
      return
    }
    const p = Math.min(1, at((now - t0) / 1000))
    progress.value = p
    if (p >= 1) {
      done.value = true
      doneAt = now
    }
  }, 200)
})
onBeforeUnmount(() => clearInterval(timer))

const eta = computed(() => (1 - progress.value) * TOTAL)
</script>

<template>
  <div class="rtx-stage -m-6 grid min-h-[520px] place-items-center rounded-lg px-6 py-12 sm:-m-[45px] sm:px-[45px]">
    <div class="w-full max-w-[500px]">
      <RunTransit
        title="Customer migration"
        :from="{ code: 'Postgres', label: 'prod-eu-1' }"
        :to="{ code: 'Supabase', label: 'eu-central-1' }"
        :progress="progress"
        :eta="eta"
        :took="TOTAL"
        :status="done ? 'done' : 'running'"
        :agent="{ id: 'migrator', name: 'Migrator' }"
        :on-action="() => {}"
      />
    </div>
  </div>
</template>

<style>
.dark .rtx-stage { background: #1f1f21; }
</style>
