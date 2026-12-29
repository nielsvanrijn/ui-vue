<script setup lang="ts">
import { computed, ref } from 'vue'
import { useTicker } from '../../../motion'
import RunTransit from './RunTransit.vue'

// The migration takes 14m 06s, played back in under 14 seconds with a slight speed-up, then lands and starts over
const TOTAL = 846_000
const HOLD = 3_600
const START = 0.01
const at = (s: number) => START + 0.0585 * s + 0.00103 * s * s

const progress = ref(START)
const done = ref(false)
const host = ref<HTMLElement>()
// Ms into the run, or into the rest after it
let ran = 0

useTicker(host, (dt) => {
  ran += dt
  if (done.value) {
    if (ran < HOLD) return
    ran = 0
    done.value = false
    progress.value = START
    return
  }
  progress.value = Math.min(1, at(ran / 1000))
  if (progress.value >= 1) {
    done.value = true
    ran = 0
  }
}, { fps: 5 })

const eta = computed(() => (1 - progress.value) * TOTAL)
</script>

<template>
  <div ref="host" class="rtx-stage stage-bleed grid min-h-[520px] place-items-center rounded-lg px-6 py-12 sm:px-[45px]">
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
