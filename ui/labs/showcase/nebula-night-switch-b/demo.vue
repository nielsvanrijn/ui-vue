<script setup lang="ts">
import { ref } from 'vue'
import NebulaNightSwitchB from './NebulaNightSwitchB.vue'

const night = ref(false)
</script>

<template>
  <div class="mx-auto flex w-full max-w-104 flex-col gap-4">
    <div class="flex items-baseline justify-between gap-4 px-1">
      <h3 class="text-base font-semibold text-highlighted">
        Theme
      </h3>
      <p class="text-sm text-muted">
        Tap, or drag the sun down
      </p>
    </div>
    <NebulaNightSwitchB v-model="night" />
  </div>
</template>
