<script setup lang="ts">
import { ref } from 'vue'
import RollingSwitch from './RollingSwitch.vue'

const SETS = [
  { label: 'Oak', wood: '#e0ad69', stone: '#eceae5', metal: '#ffbf3f' },
  { label: 'Walnut', wood: '#8a5a38', stone: '#5f7a6c', metal: '#e67a48' },
  { label: 'Ash', wood: '#e6d3b3', stone: '#4a4b52', metal: '#dfe3e8' },
]
const on = ref(false)
const loop = ref(false)
const set = ref(SETS[0]!)
</script>

<template>
  <div class="flex w-full flex-col items-center gap-6">
    <RollingSwitch v-model="on" label="Evening light" :size="520" :loop="loop" :wood="set.wood" :stone="set.stone" :metal="set.metal" />
    <div class="flex w-full max-w-90 items-center justify-between gap-4 rounded-2xl bg-default py-2 pr-3 pl-5 ring ring-default">
      <div>
        <p class="text-sm font-medium text-highlighted">Evening light</p>
        <p class="text-sm text-muted">{{ on ? 'On until 23:00' : 'Off' }}</p>
      </div>
      <RollingSwitch v-model="on" label="Evening light, small" :size="104" :wood="set.wood" :stone="set.stone" :metal="set.metal" />
    </div>
    <div class="flex items-center gap-2" role="group" aria-label="Materials">
      <UButton
        v-for="s in SETS"
        :key="s.label"
        :label="s.label"
        size="sm"
        color="neutral"
        :variant="s.label === set.label ? 'solid' : 'outline'"
        :aria-pressed="s.label === set.label"
        @click="set = s"
      />
      <USwitch v-model="loop" label="Loop" class="ml-3" />
    </div>
  </div>
</template>
