<script setup lang="ts">
import { ref } from 'vue'
import NebulaNightSwitchA from './NebulaNightSwitchA.vue'

// In an app this is the colour mode; here it only themes the panel
const night = ref(false)
</script>

<template>
  <div
    class="mx-auto w-full max-w-xl overflow-hidden rounded-3xl border border-default bg-default transition-colors duration-500"
    :class="night ? 'dark' : 'light'"
  >
    <div class="flex h-[460px] flex-col items-center justify-between px-6 py-9 text-center min-[641px]:h-[480px] min-[641px]:py-10">
      <div class="relative z-20">
        <p class="text-xs font-medium text-muted">
          Step 2 of 3
        </p>
        <h3 class="mt-2 text-2xl font-semibold tracking-tight text-highlighted">
          {{ night ? 'Lights out' : 'Reading late?' }}
        </h3>
      </div>

      <NebulaNightSwitchA v-model="night" size="xl" label="Night mode" />

      <div class="relative z-20 flex flex-col items-center gap-5">
        <p class="max-w-72 text-sm text-pretty text-muted">
          {{ night ? 'Pages stay dark until you switch back.' : 'Turn on night mode for dark pages that are easier on your eyes.' }}
        </p>
        <UButton label="Continue" color="neutral" size="lg" trailing-icon="i-lucide-arrow-right" />
      </div>
    </div>
  </div>
</template>
