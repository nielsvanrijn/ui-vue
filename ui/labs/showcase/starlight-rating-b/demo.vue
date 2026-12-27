<script setup lang="ts">
import { ref } from 'vue'
import StarlightRatingSummaryB from './StarlightRatingSummaryB.vue'

const rating = ref(0)
</script>

<template>
  <div class="mx-auto w-full max-w-[318px] min-[641px]:max-w-[440px]">
    <div class="mb-4 flex items-center gap-3 px-1">
      <span class="flex size-11 items-center justify-center rounded-xl bg-inverted text-inverted">
        <UIcon name="i-lucide-telescope" class="size-5.5" />
      </span>
      <div class="min-w-0">
        <h3 class="text-sm font-semibold text-highlighted">
          Night Sky Atlas
        </h3>
        <p class="text-sm text-muted">
          Stargazing for beginners
        </p>
      </div>
    </div>
    <StarlightRatingSummaryB v-model="rating" :counts="[0, 1, 1, 3, 4]" />
  </div>
</template>
