<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import FrostOpus3 from './FrostOpus3.vue'

const frozen = ref(false)
const cold = ref(35)
const button = useTemplateRef<InstanceType<typeof FrostOpus3>>('button')

function breakIce() {
  button.value?.trigger()
}
</script>

<template>
  <div class="flex flex-col items-center gap-18">
    <div class="flex flex-col items-center gap-16 min-[641px]:flex-row min-[641px]:gap-20">
      <FrostOpus3 :trigger-on="frozen" :preset="frozen ? 'freeze' : 'thaw'" :chill="frozen ? 0.8 : 0" target="button">
        <USwitch v-model="frozen" size="xl" label="Freeze subscription" />
      </FrostOpus3>

      <FrostOpus3 ref="button" preset="shatter">
        <UButton label="Break the ice" icon="i-lucide-hammer" color="neutral" variant="outline" @click="breakIce" />
      </FrostOpus3>
    </div>

    <FrostOpus3 :chill="cold / 100">
      <div class="w-46 rounded-xl border border-default bg-elevated/50 p-4 min-[641px]:w-64">
        <div class="flex items-center justify-between">
          <span class="text-sm font-medium text-highlighted">Cold storage</span>
          <span class="text-xs tabular-nums text-muted">{{ -Math.round(cold * 0.3) }} °C</span>
        </div>
        <USlider v-model="cold" :step="5" size="sm" color="neutral" class="mt-4" aria-label="Chill" />
        <p class="mt-4 text-xs text-muted">
          42 vaccines, last checked at 09:12
        </p>
      </div>
    </FrostOpus3>
  </div>
</template>
