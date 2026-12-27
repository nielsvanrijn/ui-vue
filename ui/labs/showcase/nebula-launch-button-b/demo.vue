<script setup lang="ts">
import { ref } from 'vue'
import NebulaLaunchButtonB from './NebulaLaunchButtonB.vue'

const out = ref(false)
const CHECKS = ['Pricing page', 'Changelog and email', 'Status page watchers']
</script>

<template>
  <div class="mx-auto flex w-full max-w-88 flex-col gap-14">
    <div class="relative z-20">
      <h3 class="text-2xl font-semibold tracking-tight text-highlighted">
        Aurora 2.0
      </h3>
      <p class="mt-1.5 text-sm text-muted">
        {{ out ? 'Out now for everyone.' : 'Goes out to 48,210 people at once.' }}
      </p>
      <ul class="mt-5 flex flex-col gap-2.5">
        <li v-for="check in CHECKS" :key="check" class="flex items-center gap-2.5 text-sm text-default">
          <UIcon name="i-lucide-check" class="size-4 text-success" />
          {{ check }}
        </li>
      </ul>
    </div>

    <NebulaLaunchButtonB :reset-after="5000" @launch="out = true" />
  </div>
</template>
