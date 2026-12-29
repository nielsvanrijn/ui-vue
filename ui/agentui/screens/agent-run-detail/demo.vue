<script setup lang="ts">
import { ref } from 'vue'
import { useOnScreen } from '../../../motion'
import AgentRunDetailScreen from './AgentRunDetailScreen.vue'
import ScreenStateBar from '../_demo/ScreenStateBar.vue'
import { SAMPLE_RUN, usePlayback } from './run-detail'

// The sample run plays live from 42s in, holds when done and starts over
const bar = ref<{ $el: HTMLElement }>()
const onScreen = useOnScreen(() => bar.value?.$el)
const { run, elapsed, stop, rerun } = usePlayback(SAMPLE_RUN, { from: 41, hold: 6.5, active: onScreen })

const state = ref<'data' | 'loading' | 'empty'>('data')
const active = ref('Agents')
</script>

<template>
  <ScreenStateBar
    ref="bar"
    v-model="state"
    :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]"
  >
    <AgentRunDetailScreen
      :key="state"
      :run="run"
      :elapsed="elapsed"
      :loading="state === 'loading'"
      :empty="state === 'empty'"
      :active="active"
      @stop="stop"
      @rerun="rerun"
      @navigate="active = $event"
    />
  </ScreenStateBar>
</template>
