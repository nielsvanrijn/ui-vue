<script setup lang="ts">
import { computed } from 'vue'

// A file name that gives way in the middle: the end and the extension stay visible
const props = withDefaults(defineProps<{
  name: string
  /** Characters kept at the end */
  tail?: number
}>(), { tail: 10 })

const parts = computed(() => {
  const cut = Math.max(0, props.name.length - props.tail)
  return [props.name.slice(0, cut), props.name.slice(cut)]
})
</script>

<template>
  <span class="flex min-w-0" :title="name">
    <span class="truncate whitespace-pre" aria-hidden="true">{{ parts[0] }}</span>
    <span class="shrink-0 whitespace-pre" aria-hidden="true">{{ parts[1] }}</span>
    <span class="sr-only">{{ name }}</span>
  </span>
</template>
