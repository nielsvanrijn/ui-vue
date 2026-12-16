<script setup lang="ts">
import { computed } from 'vue'
import ReviewFlagMark from './ReviewFlagMark.vue'
import type { ReviewText } from './review-center'

const props = defineProps<{ text: ReviewText, prefix: string }>()

const parts = computed(() => {
  let f = 0
  return (typeof props.text === 'string' ? [props.text] : props.text).map(p =>
    typeof p === 'string' ? { text: p } : { text: p.text, key: `${props.prefix}:${f++}` })
})
</script>

<template>
  <template v-for="(p, i) in parts" :key="i">
    <ReviewFlagMark v-if="p.key" :flag-key="p.key" :text="p.text" />
    <span v-else>{{ p.text }}</span>
  </template>
</template>
