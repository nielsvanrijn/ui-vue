<script setup lang="ts">
defineProps<{
  title: string
  description?: string
}>()

defineSlots<{
  description?: () => unknown
  /** Buttons at the end, e.g. Add domain */
  actions?: () => unknown
}>()
</script>

<!-- A section's heading over its card -->
<template>
  <header class="sl-head">
    <span class="min-w-0">
      <h2>{{ title }}</h2>
      <p v-if="$slots.description || description"><slot name="description">{{ description }}</slot></p>
    </span>
    <span v-if="$slots.actions" class="flex shrink-0 items-center gap-2">
      <slot name="actions" />
    </span>
  </header>
</template>
