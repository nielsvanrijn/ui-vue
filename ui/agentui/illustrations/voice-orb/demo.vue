<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import VoiceOrb, { type VoiceOrbState } from './VoiceOrb.vue'

const STATES: { value: VoiceOrbState, label: string }[] = [
  { value: 'idle', label: 'Idle' },
  { value: 'listening', label: 'Listening' },
  { value: 'thinking', label: 'Thinking' },
  { value: 'speaking', label: 'Speaking' },
]

// How long the demo's tour stays in each state; any click ends the tour
const HOLD: Record<VoiceOrbState, number> = { idle: 2000, listening: 3200, thinking: 2600, speaking: 3600 }

const state = ref<VoiceOrbState>('idle')
let timer: ReturnType<typeof setTimeout> | undefined

function next(s: VoiceOrbState) {
  return STATES[(STATES.findIndex(o => o.value === s) + 1) % STATES.length]!.value
}
function tour() {
  timer = setTimeout(() => {
    state.value = next(state.value)
    tour()
  }, HOLD[state.value])
}
function pick(s: VoiceOrbState) {
  clearTimeout(timer)
  state.value = s
}

onMounted(tour)
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="grid w-full justify-items-center gap-[22px] py-10">
    <VoiceOrb :state="state" @press="pick(next(state))" />
    <div role="radiogroup" aria-label="State" class="inline-flex items-center gap-0.5 rounded-full bg-elevated p-[3px]">
      <button
        v-for="s in STATES"
        :key="s.value"
        type="button"
        role="radio"
        :aria-checked="state === s.value"
        class="inline-flex h-[30px] cursor-pointer items-center rounded-full px-3 text-sm font-medium text-muted transition-colors hover:text-highlighted aria-checked:bg-default aria-checked:text-highlighted aria-checked:shadow-[0_1px_2px_rgba(0,0,0,0.08),0_0_0_0.5px_rgba(0,0,0,0.06)]"
        @click="pick(s.value)"
      >
        {{ s.label }}
      </button>
    </div>
  </div>
</template>
