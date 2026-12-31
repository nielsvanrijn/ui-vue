<script setup lang="ts">
defineProps<{ kind: 'wait' | 'done' }>()

const DONE = [9, 10, 13, 16, 17]
const WAIT = [10, 12, 14]
</script>

<template>
  <svg viewBox="0 0 15 15" fill="currentColor" aria-hidden="true">
    <circle
      v-for="i in 25"
      :key="i"
      :cx="1.5 + ((i - 1) % 5) * 3"
      :cy="1.5 + Math.floor((i - 1) / 5) * 3"
      r="1.1"
      :opacity="kind === 'done' && DONE.includes(i - 1) ? 1 : 0.13"
      :class="kind === 'wait' && WAIT.includes(i - 1) && 'acw-blink'"
      :style="kind === 'wait' && WAIT.includes(i - 1) ? { animationDelay: `${(WAIT.indexOf(i - 1) - 4) * 0.11}s` } : undefined"
    />
  </svg>
</template>
