<script setup lang="ts">
import { computed } from 'vue'
import { tokens } from './branches'

const props = defineProps<{
  name: string
  color?: string
  limit: number
  /** Tokens at a moment of the run – null before the agent starts */
  tokensAt: (seconds: number) => number | null
  /** The run's time for the number, the bar and the accessible value, each in its own steps */
  time: () => number
  barTime: () => number
  spokenTime: () => number
}>()

const text = computed(() => {
  const n = props.tokensAt(props.time())
  return n == null ? '–' : tokens(n)
})
const over = computed(() => (props.tokensAt(props.time()) ?? 0) > props.limit)
const share = computed(() => Math.min(1, (props.tokensAt(props.barTime()) ?? 0) / props.limit))
const spoken = computed(() => props.tokensAt(props.spokenTime()))
</script>

<template>
  <span
    class="abr-track relative h-[5px] overflow-hidden rounded-[3px]"
    role="meter"
    :aria-label="`${name} context`"
    :aria-valuenow="Math.round(spoken ?? 0)"
    aria-valuemin="0"
    :aria-valuemax="limit"
    :aria-valuetext="spoken == null ? 'not started' : `${tokens(spoken)} of ${tokens(limit)}${spoken > limit ? ', over the window' : ''}`"
  >
    <i
      class="abr-fill absolute inset-0 rounded-[3px]"
      :style="{ transform: `translateX(${((share - 1) * 100).toFixed(2)}%)`, background: `color-mix(in srgb, ${over ? 'var(--ui-error)' : color} 70%, transparent)` }"
    />
  </span>
  <span class="text-right text-[11px] font-medium tabular-nums" :class="over ? 'text-error' : 'abr-ink'">{{ text }}</span>
</template>
