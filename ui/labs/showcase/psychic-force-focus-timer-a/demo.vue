<script setup lang="ts">
import { ref } from 'vue'
import PsychicFocusDialA from './PsychicFocusDialA.vue'

const minutes = ref(25)
const running = ref(false)
const presets = [15, 25, 50]
</script>

<template>
  <div class="flex flex-col items-center">
    <PsychicFocusDialA v-model:minutes="minutes" v-model:running="running" label="Write the proposal" :speed="60" />

    <div class="mt-20 flex gap-1.5">
      <UButton
        v-for="m in presets"
        :key="m"
        :label="`${m} min`"
        color="neutral"
        :variant="m === minutes ? 'soft' : 'ghost'"
        size="sm"
        :disabled="running"
        class="rounded-full tabular-nums"
        @click="minutes = m"
      />
    </div>
    <p class="mt-3 text-xs text-muted">
      Runs 60 times as fast here
    </p>
  </div>
</template>
