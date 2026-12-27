<script setup lang="ts">
import { ref } from 'vue'
import ElectricUpgradeCardB from './ElectricUpgradeCardB.vue'

const upgraded = ref(false)
</script>

<template>
  <div class="flex flex-col items-center gap-8">
    <ElectricUpgradeCardB
      v-model:upgraded="upgraded"
      description="For teams that ship every day."
      :features="['Unlimited projects', 'Preview builds for every branch', '12 months of analytics', 'Priority support']"
    />
    <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-rotate-ccw" label="Back to Free" :class="{ invisible: !upgraded }" @click="upgraded = false" />
  </div>
</template>
