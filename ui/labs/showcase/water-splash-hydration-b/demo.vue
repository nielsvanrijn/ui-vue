<script setup lang="ts">
import { ref } from 'vue'
import GlassCounterB from './GlassCounterB.vue'

const glasses = ref(3)
const reminders = ref(true)
</script>

<template>
  <div class="mx-auto w-full max-w-sm rounded-2xl border border-default bg-default p-5">
    <GlassCounterB v-model="glasses" />
    <div class="mt-5 flex items-center justify-between gap-4 border-t border-default pt-4">
      <div>
        <p class="text-sm font-medium text-highlighted">
          Reminders
        </p>
        <p class="text-sm text-muted">
          Every two hours until 20:00
        </p>
      </div>
      <USwitch v-model="reminders" aria-label="Reminders" color="neutral" />
    </div>
  </div>
</template>
