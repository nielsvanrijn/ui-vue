<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { cutRich, parseRich, wordCount } from '../ai-chat-agents/pane'

// Rich text (**bold**, `code`) whose words arrive three at a time after `delay` ms, like the
// assistant's messages; for lists the pane's single paragraph can't hold.
const props = withDefaults(defineProps<{
  text: string
  delay?: number
}>(), { delay: 0 })

const emit = defineEmits<{ done: [] }>()

const total = wordCount(props.text)
const shown = ref<number | undefined>(0)
const parts = computed(() => cutRich(parseRich(props.text), shown.value))
let timer: ReturnType<typeof setInterval> | undefined
let wait: ReturnType<typeof setTimeout> | undefined

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    shown.value = undefined
    emit('done')
    return
  }
  wait = setTimeout(() => {
    timer = setInterval(() => {
      shown.value = Math.min(total, (shown.value ?? 0) + 3)
      if (shown.value >= total) {
        clearInterval(timer)
        shown.value = undefined
        emit('done')
      }
    }, 70)
  }, props.delay)
})
onBeforeUnmount(() => {
  clearTimeout(wait)
  clearInterval(timer)
})
</script>

<template>
  <template v-for="(part, i) in parts" :key="i">
    <b v-if="part.kind === 'b'" class="font-semibold text-(--as-strong)">{{ part.text }}</b>
    <code v-else-if="part.kind === 'code'" class="aqp-code">{{ part.text }}</code>
    <template v-else>
      {{ part.text }}
    </template>
  </template>
</template>
