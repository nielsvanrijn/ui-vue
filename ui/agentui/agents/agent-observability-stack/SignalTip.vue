<script setup lang="ts">
import { computed } from 'vue'
import SignalMark from './SignalMark.vue'
import type { Tip } from './signals'

const props = defineProps<{ tip: Tip | null }>()
const WIDTH = 148
// Next to the pointer, on the side that has room
const left = computed(() => {
  if (!props.tip) return 0
  const { x, width } = props.tip
  const right = x + 10
  return Math.min(Math.max(0, right + WIDTH <= width ? right : x - 10 - WIDTH), Math.max(0, width - WIDTH))
})
</script>

<template>
  <Transition name="aobc-tip">
    <div v-if="tip" class="aobc-tip" :style="{ width: `${WIDTH}px`, transform: `translate(${left}px, -50%)` }">
      <p v-if="tip.title" class="mb-1 text-(--aobc-fg)">
        <b class="min-w-0 truncate font-medium">{{ tip.title }}</b>
        <span v-if="tip.value" class="ms-auto shrink-0" :class="tip.rows.length ? 'text-(--aobc-text)' : ''">{{ tip.value }}</span>
      </p>
      <p v-for="(row, i) in tip.rows" :key="i" :class="row.strong && 'font-medium text-(--aobc-fg)'">
        <SignalMark v-if="row.agent" :agent="row.agent" />
        <i v-else-if="row.color" class="size-[7px] shrink-0 rounded-[2px]" :style="{ background: row.color }" />
        <span class="min-w-0 truncate">{{ row.label }}</span>
        <span class="ms-auto shrink-0">{{ row.value }}</span>
      </p>
    </div>
  </Transition>
</template>

<style>
.aobc-tip {
  position: absolute;
  top: 50%;
  left: 0;
  z-index: 3;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--aobc-pop);
  box-shadow: var(--aobc-pop-sh);
  font-size: 12px;
  line-height: 18px;
  color: var(--aobc-text);
  font-variant-numeric: tabular-nums;
  pointer-events: none;
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.aobc-tip p { display: flex; align-items: center; gap: 7px; height: 18px; white-space: nowrap; }
.aobc-tip-enter-from, .aobc-tip-leave-to { opacity: 0; }
</style>
