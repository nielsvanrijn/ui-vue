<script setup lang="ts">
/** Text that rises into its next wording while the old one leaves a little faster */
defineProps<{ text: string }>()
</script>

<template>
  <span class="relative block min-w-0">
    <Transition name="arc-um-text">
      <span :key="text" class="block truncate">{{ text }}</span>
    </Transition>
  </span>
</template>
