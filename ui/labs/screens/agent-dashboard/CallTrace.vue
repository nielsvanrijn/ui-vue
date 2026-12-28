<script setup lang="ts">
import { computed } from 'vue'
import { LOOP_TOOL, type FleetAgent } from './data'

// The last calls, one bar each, as tall as the tool's place in the agent's list: work looks like a skyline, a loop is flat
const props = defineProps<{ agent: FleetAgent }>()

const from = computed(() => props.agent.loop ? props.agent.calls.findLastIndex(c => c.tool !== LOOP_TOOL) + 1 : Infinity)
const label = computed(() => props.agent.loop
  ? `Latest calls: “${props.agent.tools[LOOP_TOOL]}”, ${props.agent.repeats} times in a row`
  : `Latest calls: ${props.agent.tools.join(', ')}, mixed`)
</script>

<template>
  <div class="agd-trace flex min-w-0 items-end justify-end gap-0.5 overflow-hidden" role="img" :aria-label="label">
    <span
      v-for="(c, i) in agent.calls"
      :key="c.id"
      class="agd-bar w-[3px] shrink-0 rounded-t-[1.5px]"
      :data-loop="i >= from || undefined"
      :style="{ height: `${18 + c.tool * 16}%` }"
      :title="agent.tools[c.tool]"
    />
  </div>
</template>

<style>
.agd-trace { mask-image: linear-gradient(90deg, transparent, #000 28px); }
.agd-bar { background: color-mix(in srgb, var(--as-strong) 26%, transparent); }
.agd-bar[data-loop] { background: var(--ui-error); }
</style>
