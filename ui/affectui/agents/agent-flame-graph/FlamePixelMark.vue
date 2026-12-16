<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ seed: string, pattern?: string, running?: boolean }>()

// A 3×3 mark per agent: the given pattern, or one from a hash of its id with at least five cells on
const cells = computed(() => {
  if (props.pattern && /^[01]{9}$/.test(props.pattern)) return [...props.pattern].map(c => c === '1')
  let h = 2166136261
  for (const ch of props.seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  const on = Array.from({ length: 9 }, (_, i) => ((h >>> i) & 1) === 1)
  for (let i = 0; on.filter(Boolean).length < 5; i += 2) on[i % 9] = true
  return on
})
</script>

<template>
  <span class="fpm relative size-3 shrink-0" :data-running="running || undefined" aria-hidden="true">
    <template v-for="(on, i) in cells" :key="i">
      <i
        v-if="on"
        class="absolute size-[3px] rounded-[0.75px]"
        :style="{ left: `${(i % 3) * 4.5}px`, top: `${Math.floor(i / 3) * 4.5}px`, animationDelay: `${((i % 3) + Math.floor(i / 3)) * 120}ms` }"
      />
    </template>
  </span>
</template>

<style>
.fpm i {
  background: var(--fpm-color, rgb(0 96 226 / 0.78));
}
.dark .fpm i {
  background: var(--fpm-color, rgb(77 141 255 / 0.85));
}
.fpm[data-running] i {
  animation: fpm-pixel 1.2s ease-in-out infinite both;
}
@keyframes fpm-pixel {
  50% { opacity: 0.2; }
}
@media (prefers-reduced-motion: reduce) {
  .fpm[data-running] i { animation: none; }
}
</style>
