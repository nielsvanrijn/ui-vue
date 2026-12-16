<script setup lang="ts">
// A number that rolls to its new value
defineProps<{ value: number }>()
</script>

<template>
  <span class="mpnl-roll relative inline-grid overflow-hidden tabular-nums">
    <Transition name="mpnl-roll">
      <span :key="value" class="col-start-1 row-start-1">{{ value }}</span>
    </Transition>
  </span>
</template>
