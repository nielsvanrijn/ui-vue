<script setup lang="ts">
// The agent's pixel mark – it twinkles while the agent works
defineProps<{ working?: boolean }>()
const CELLS = [1, 0, 1, 0, 1, 1, 1, 1, 0]
</script>

<template>
  <span class="mgr-mark grid grid-cols-3 gap-[1.5px]" :data-working="working || undefined" aria-hidden="true">
    <span v-for="(on, i) in CELLS" :key="i" class="size-[3.5px] rounded-[1px]" :style="{ opacity: on ? 1 : 0.35, animationDelay: `${(i * 173) % 900}ms` }" />
  </span>
</template>
