<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import ElectricSparks from './ElectricSparks.vue'

const power = ref(false)
const charge = ref(64)
const button = useTemplateRef<InstanceType<typeof ElectricSparks>>('button')
const card = useTemplateRef<InstanceType<typeof ElectricSparks>>('card')

function deploy() {
  button.value?.trigger()
}

function overload() {
  charge.value = charge.value >= 100 ? 12 : Math.min(100, charge.value + 22)
  card.value?.trigger()
}
</script>

<template>
  <div class="flex flex-col items-center gap-12">
    <div class="flex flex-wrap items-center justify-center gap-8 min-[400px]:gap-12">
      <ElectricSparks :trigger-on="power" target="button">
        <USwitch v-model="power" size="xl" label="Power" />
      </ElectricSparks>

      <ElectricSparks ref="button" color="var(--ui-warning)">
        <UButton label="Deploy" icon="i-lucide-zap" color="neutral" variant="outline" @click="deploy" />
      </ElectricSparks>
    </div>

    <ElectricSparks ref="card" :intensity="1.4" color="var(--ui-info)">
      <div class="w-56 rounded-xl border border-default bg-elevated/50 p-4 min-[400px]:w-64">
        <div class="flex items-center justify-between">
          <span class="text-sm font-medium text-highlighted">Capacitor</span>
          <span class="text-xs tabular-nums text-muted">{{ charge }}%</span>
        </div>
        <UProgress v-model="charge" size="sm" color="info" class="mt-3" />
        <UButton label="Overload" size="sm" color="neutral" variant="soft" block class="mt-4" @click="overload" />
      </div>
    </ElectricSparks>
  </div>
</template>
