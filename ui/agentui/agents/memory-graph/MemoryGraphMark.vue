<script setup lang="ts">
// The agent's pixel mark – every cell pulses while the agent works
defineProps<{ working?: boolean }>()
const CELLS = [0, 1, 0, 1, 1, 1, 1, 0, 1]
</script>

<template>
  <span class="mgr-mark grid size-4 grid-cols-[repeat(3,3px)] content-center justify-center gap-[1.5px]" :data-working="working || undefined" aria-hidden="true">
    <i v-for="(on, i) in CELLS" :key="i" class="block size-[3px] rounded-[0.8px]" :style="{ '--mgr-on': on, 'animationDelay': `${(Math.floor(i / 3) + (i % 3)) * 120}ms` }" />
  </span>
</template>
