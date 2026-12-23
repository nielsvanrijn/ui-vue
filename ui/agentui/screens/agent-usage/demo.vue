<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentUsageScreen from './AgentUsageScreen.vue'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'
import { SAMPLE_RUNS, type UsageRun } from './usage'

const state = ref<'data' | 'loading' | 'empty'>('data')

// A run finishes every few seconds, cycling through the sample runs
const latest = ref<UsageRun | null>(null)
let n = 0
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    const run = SAMPLE_RUNS[n % SAMPLE_RUNS.length]!
    latest.value = { ...run, id: `demo-${n++}` }
  }, 3400)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="as-vars flex h-full flex-col bg-(--as-page)">
    <div class="min-h-0 flex-1">
      <AgentUsageScreen :loading="state === 'loading'" :empty="state === 'empty'" :latest="latest" />
    </div>
    <div class="flex h-[52px] shrink-0 items-center justify-center">
      <SegmentedControl
        v-model="state"
        size="sm"
        variant="tray"
        aria-label="Demo state"
        :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]"
      />
    </div>
  </div>
</template>
