<script setup lang="ts">
import type { DecisionImage } from './decisions'

defineProps<{ image: DecisionImage, decorative?: boolean }>()
</script>

<template>
  <span class="block size-full" :role="image.node && !decorative ? 'img' : undefined" :aria-label="image.node && !decorative ? image.label : undefined">
    <component :is="image.node" v-if="image.node" />
    <img v-else-if="image.src" :src="image.src" :alt="decorative ? '' : image.label" class="block size-full object-cover" draggable="false">
  </span>
</template>
