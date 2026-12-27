<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import FerrofluidOpus2 from './FerrofluidOpus2.vue'

const on = ref(false)
const field = ref(60)
const button = useTemplateRef<InstanceType<typeof FerrofluidOpus2>>('button')

function pulse() {
  button.value?.trigger()
}
</script>

<template>
  <div class="flex flex-col items-center gap-18">
    <div class="flex flex-col items-center gap-16 min-[641px]:flex-row min-[641px]:gap-20">
      <FerrofluidOpus2 :trigger-on="on" :preset="on ? 'attract' : 'release'" target="button">
        <USwitch v-model="on" size="xl" color="neutral" label="Magnet" :ui="{ wrapper: 'ms-5' }" />
      </FerrofluidOpus2>

      <FerrofluidOpus2 ref="button" preset="spike">
        <UButton label="Pulse" icon="i-lucide-magnet" color="neutral" variant="outline" @click="pulse" />
      </FerrofluidOpus2>
    </div>

    <FerrofluidOpus2 :magnet="field / 100">
      <div class="w-46 rounded-xl border border-default bg-elevated/50 p-4 min-[641px]:w-64">
        <div class="flex items-center justify-between">
          <span class="text-sm font-medium text-highlighted">Field strength</span>
          <span class="text-xs tabular-nums text-muted">{{ field }}%</span>
        </div>
        <USlider v-model="field" :step="5" size="sm" color="neutral" class="mt-4" aria-label="Field strength" />
        <p class="mt-4 text-xs text-muted">
          Move the pointer over this card.
        </p>
      </div>
    </FerrofluidOpus2>
  </div>
</template>
