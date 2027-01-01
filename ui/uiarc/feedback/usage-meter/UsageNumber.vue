<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { partsFor } from './meter'
import UsageDigit from './UsageDigit.vue'

/** A number that rolls to each new value. Decoration: the text for screen readers is beside it */
const props = defineProps<{
  value: number
  decimals: number
  reduced: boolean
}>()

const parts = computed(() => partsFor(props.value, props.decimals))
const direction = ref(1)
watch(() => props.value, (to, from) => (direction.value = to > from ? 1 : -1), { flush: 'sync' })

/* A column that joins or leaves opens and closes its own width */
function enter(el: Element) {
  const s = (el as HTMLElement).style
  const width = (el as HTMLElement).offsetWidth
  s.width = '0px'
  void (el as HTMLElement).offsetWidth
  s.width = `${width}px`
}
function leave(el: Element) {
  const s = (el as HTMLElement).style
  s.width = `${el.getBoundingClientRect().width}px`
  void (el as HTMLElement).offsetWidth
  s.width = '0px'
}
const free = (el: Element) => ((el as HTMLElement).style.width = '')
</script>

<template>
  <span class="inline-flex items-start whitespace-nowrap tabular-nums select-none" aria-hidden="true">
    <TransitionGroup name="arc-um-column" :css="!reduced" @enter="enter" @after-enter="free" @enter-cancelled="free" @leave="leave">
      <span v-for="p in parts" :key="p.key" :class="'digit' in p ? 'arc-um-wheel' : 'inline-block overflow-x-clip'">
        <UsageDigit v-if="'digit' in p" :digit="p.digit" :direction="direction" :reduced="reduced" />
        <template v-else>{{ p.text }}</template>
      </span>
    </TransitionGroup>
  </span>
</template>
