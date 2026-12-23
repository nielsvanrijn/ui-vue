<script setup lang="ts">
import { ref } from 'vue'
import AgentRunDetailScreen from './AgentRunDetailScreen.vue'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'
import { SAMPLE_RUN, usePlayback } from './run-detail'

// The sample run plays live from 42s in, holds when done and starts over
const { run, elapsed, stop, rerun } = usePlayback(SAMPLE_RUN, { from: 41, hold: 6.5 })

const state = ref<'data' | 'loading' | 'empty'>('data')
const active = ref('Agents')
</script>

<template>
  <div class="as-vars flex h-full flex-col bg-(--as-page)">
    <div class="min-h-0 flex-1">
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
