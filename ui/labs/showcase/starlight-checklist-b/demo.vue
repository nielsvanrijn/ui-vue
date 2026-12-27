<script setup lang="ts">
import { ref } from 'vue'
import ConstellationStepsB from './ConstellationStepsB.vue'

const current = ref(1)
const steps = [
  { title: 'Pick a dark spot', description: 'We found three within an hour of you.', action: 'Choose Dwingelderveld' },
  { title: 'Invite your group', description: 'They get the time, the route and a packing list.', action: 'Send 4 invites' },
  { title: 'Reserve a telescope', description: 'An 8-inch Dobsonian is free that night.', action: 'Reserve it' },
]
</script>

<template>
  <div class="mx-auto w-full max-w-[290px] min-[641px]:max-w-[400px]">
    <ConstellationStepsB
      v-model="current"
      title="Plan a star party"
      goal="Ready for Saturday"
      :steps="steps"
    >
      <template #goal>
        <p class="text-pretty text-muted">
          Clear skies from 22:40. We’ll remind you to bring a red torch.
        </p>
        <UButton class="mt-2 -ml-2" size="sm" color="neutral" variant="ghost" icon="i-lucide-rotate-ccw" label="Plan another" @click="current = 0" />
      </template>
    </ConstellationStepsB>
  </div>
</template>
