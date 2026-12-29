<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useOnScreen } from '../../../motion'
import AgentUsageScreen from './AgentUsageScreen.vue'
import ScreenStateBar from '../_demo/ScreenStateBar.vue'
import { SAMPLE_RUNS, type UsageRun } from './usage'

const state = ref<'data' | 'loading' | 'empty'>('data')

// A run finishes every few seconds, cycling through the sample runs
const latest = ref<UsageRun | null>(null)
let n = 0
const bar = ref<{ $el: HTMLElement }>()
const onScreen = useOnScreen(() => bar.value?.$el)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    if (!onScreen.value) return
    const run = SAMPLE_RUNS[n % SAMPLE_RUNS.length]!
    latest.value = { ...run, id: `demo-${n++}` }
  }, 3400)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <ScreenStateBar
    ref="bar"
    v-model="state"
    :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]"
  >
    <AgentUsageScreen :loading="state === 'loading'" :empty="state === 'empty'" :latest="latest" />
  </ScreenStateBar>
</template>
