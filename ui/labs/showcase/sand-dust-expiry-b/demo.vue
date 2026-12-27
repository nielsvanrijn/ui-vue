<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import SandHourglassB from './SandHourglassB.vue'

const teas = [
  { name: 'Sencha', seconds: 90 },
  { name: 'Earl Grey', seconds: 180 },
  { name: 'Rooibos', seconds: 360 },
]
const tea = shallowRef(teas[0]!)
const running = ref(false)
const label = computed(() => `${tea.value.name} is steeping`)
</script>

<template>
  <div class="flex flex-col items-center">
    <SandHourglassB v-model:running="running" :duration="tea.seconds" :speed="10" :label="running ? label : tea.name" done-label="Tea is ready" />
    <div class="mt-10 flex gap-1">
      <UButton
        v-for="t in teas"
        :key="t.name"
        class="rounded-full"
        :label="t.name"
        size="sm"
        color="neutral"
        :variant="t === tea ? 'soft' : 'ghost'"
        :aria-pressed="t === tea"
        @click="tea = t"
      />
    </div>
    <p class="mt-3 text-xs text-muted">
      Runs ten times as fast here
    </p>
  </div>
</template>
