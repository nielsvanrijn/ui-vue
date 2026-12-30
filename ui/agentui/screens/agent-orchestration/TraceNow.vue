<script setup lang="ts">
defineProps<{ max: number, clock: () => number }>()
</script>

<template>
  <span class="ao-trace__now" :style="{ transform: `translateX(${Math.max(0, Math.min(100, (clock() / max) * 100))}%)` }"><b /></span>
</template>
