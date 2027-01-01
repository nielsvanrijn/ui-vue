<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import RulerDigit from './RulerDigit.vue'

/** The formatted value, every digit on its own column. Decoration: the slider speaks the value */
const props = defineProps<{ value: number, text: string, reduced: boolean }>()

const isDigit = (c: string) => c >= '0' && c <= '9'
/** Digits are keyed by their place from the right, so a column stays itself when the number grows */
const parts = computed(() => {
  const chars = [...props.text]
  let place = chars.filter(isDigit).length
  let run = 0
  return chars.map((char) => {
    if (!isDigit(char)) return { key: `s${place}-${run++}`, char }
    run = 0
    return { key: `d${--place}`, char, digit: Number(char) }
  })
})
const direction = ref(1)
watch(() => props.value, (to, from) => (direction.value = to < from ? -1 : 1), { flush: 'sync' })

/* A column that joins or leaves opens and closes its own width, so the centred number never jumps */
function enter(el: Element) {
  const { style, offsetWidth } = el as HTMLElement
  style.width = '0px'
  void (el as HTMLElement).offsetWidth
  style.width = `${offsetWidth}px`
}
function leave(el: Element) {
  const { style } = el as HTMLElement
  style.width = `${el.getBoundingClientRect().width}px`
  void (el as HTMLElement).offsetWidth
  style.width = '0px'
}
const free = (el: Element) => ((el as HTMLElement).style.width = '')
</script>

<template>
  <span class="inline-flex">
    <TransitionGroup name="arc-rul-column" :css="!reduced" @enter="enter" @after-enter="free" @enter-cancelled="free" @leave="leave">
      <span v-for="p in parts" :key="p.key" :class="p.digit === undefined ? 'inline-block overflow-hidden whitespace-pre' : 'arc-rul-wheel'">
        <RulerDigit v-if="p.digit !== undefined" :digit="p.digit" :direction="direction" :reduced="reduced" />
        <template v-else>{{ p.char }}</template>
      </span>
    </TransitionGroup>
  </span>
</template>

<style>
.arc-rul-wheel {
  position: relative;
  display: inline-block;
  height: 1.1em;
  overflow: hidden;
  mask-image: linear-gradient(to bottom, transparent, #000 10%, #000 90%, transparent);
}
.arc-rul-column-enter-active, .arc-rul-column-leave-active { transition: width 0.367s var(--arc-ease-spring), opacity 0.367s var(--arc-ease-spring); }
.arc-rul-column-enter-from, .arc-rul-column-leave-to { opacity: 0; }
</style>
