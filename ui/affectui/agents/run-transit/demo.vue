<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import RunTransit from './RunTransit.vue'

// The migration takes 14m 06s, played back in about 14 seconds, then lands and starts over
const TOTAL = 846_000
const PLAY = 14_000
const HOLD = 3_300

const progress = ref(0.01)
const done = ref(false)
let timer: ReturnType<typeof setInterval> | undefined
let t0 = 0

onMounted(() => {
  t0 = performance.now()
  timer = setInterval(() => {
    const t = performance.now() - t0
    if (t > PLAY + HOLD) {
      t0 = performance.now()
      done.value = false
      progress.value = 0
      return
    }
    done.value = t >= PLAY
    progress.value = Math.min(1, t / PLAY)
  }, 300)
})
onBeforeUnmount(() => clearInterval(timer))

const eta = computed(() => (1 - progress.value) * TOTAL)
</script>

<template>
  <div class="rtx-stage -m-6 grid min-h-[518px] place-items-center rounded-lg px-6 py-12 sm:-m-10 sm:px-10">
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
