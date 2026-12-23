<script setup lang="ts">
import { ref } from 'vue'
import AgentRunDetailScreen from './AgentRunDetailScreen.vue'
import { SAMPLE_RUN, usePlayback } from './run-detail'

// The sample run plays live from 42s in, holds when done and starts over
const { run, elapsed, stop, rerun } = usePlayback(SAMPLE_RUN, { from: 41, hold: 6.5 })

// Like the original's preview: switch between the data, loading and empty states
const states = ['Data', 'Loading', 'Empty'] as const
const state = ref<typeof states[number]>('Data')
const active = ref('Agents')
</script>

<template>
  <div class="relative h-full w-full">
    <AgentRunDetailScreen
      :key="state"
      :run="run"
      :elapsed="elapsed"
      :loading="state === 'Loading'"
      :empty="state === 'Empty'"
      :active="active"
      @stop="stop"
      @rerun="rerun"
      @navigate="active = $event"
    />
    <div class="absolute bottom-3 left-1/2 z-50 flex -translate-x-1/2 gap-0.5 rounded-lg bg-elevated p-0.5 shadow-sm ring ring-default" role="radiogroup" aria-label="Preview state">
      <UButton
        v-for="s in states"
        :key="s"
        :label="s"
        size="xs"
        color="neutral"
        :variant="state === s ? 'solid' : 'ghost'"
        role="radio"
        :aria-checked="state === s"
        @click="state = s"
      />
    </div>
  </div>
</template>
