<script setup lang="ts">
import { computed } from 'vue'
import { PRIORITY, type CardPriority } from './fold-card'

// The small glyphs before a card's values
const props = defineProps<{ kind: 'priority' | 'runtime', priority?: CardPriority }>()
const bars = computed(() => PRIORITY[props.priority ?? 'medium'].bars)
</script>

<template>
  <svg
    v-if="kind === 'priority'"
    class="cfa"
    :data-priority="priority ?? 'medium'"
    viewBox="0 0 16 16"
    aria-hidden="true"
    fill="currentColor"
  >
    <rect
      v-for="i in 4"
      :key="i"
      :x="1.5 + (i - 1) * 3.6"
      :y="13 - 3 * i"
      width="2.6"
      :height="1 + 3 * i"
      rx="0.7"
      :opacity="i > bars ? 0.25 : 1"
    />
  </svg>
  <svg v-else class="cfa cfa-clock" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="8" cy="8" r="6.15" />
    <path d="M8 5v3.2l2 1.2" />
  </svg>
</template>

<style>
.cfa {
  --cfa-urgent: #d93025;
  --cfa-high: #d9660a;
  --cfa-medium: #b98000;
  --cfa-low: rgb(0 0 0 / 0.45);
  display: block;
  flex-shrink: 0;
  width: 16px;
  height: 16px;
}
.dark .cfa, [data-theme="dark"] .cfa {
  --cfa-urgent: #ff6b60;
  --cfa-high: #ff9a4d;
  --cfa-medium: #e8b93c;
  --cfa-low: rgb(255 255 255 / 0.46);
}
.cfa[data-priority="urgent"] { color: var(--cfa-urgent); }
.cfa[data-priority="high"] { color: var(--cfa-high); }
.cfa[data-priority="medium"] { color: var(--cfa-medium); }
.cfa[data-priority="low"] { color: var(--cfa-low); }
.cfa-clock { color: var(--fdc-blue); }
</style>
