<script setup lang="ts">
import { ref } from 'vue'
import VoiceOrb, { type VoiceOrbState } from './VoiceOrb.vue'

const STATES: { value: VoiceOrbState, label: string }[] = [
  { value: 'idle', label: 'Idle' },
  { value: 'listening', label: 'Listening' },
  { value: 'thinking', label: 'Thinking' },
  { value: 'speaking', label: 'Speaking' },
]

const state = ref<VoiceOrbState>('listening')

function toggle() {
  state.value = state.value === 'idle' ? 'listening' : 'idle'
}
</script>

<template>
  <div class="grid w-full justify-items-center gap-[22px] py-10">
    <VoiceOrb :state="state" @press="toggle" />
    <div role="radiogroup" aria-label="State" class="inline-flex items-center gap-0.5 rounded-full bg-elevated p-[3px]">
      <button
        v-for="s in STATES"
        :key="s.value"
        type="button"
        role="radio"
        :aria-checked="state === s.value"
        class="inline-flex h-[30px] cursor-pointer items-center rounded-full px-3 text-sm font-medium text-muted transition-colors hover:text-highlighted aria-checked:bg-default aria-checked:text-highlighted aria-checked:shadow-[0_1px_2px_rgba(0,0,0,0.08),0_0_0_0.5px_rgba(0,0,0,0.06)]"
        @click="state = s.value"
      >
        {{ s.label }}
      </button>
    </div>
  </div>
</template>
