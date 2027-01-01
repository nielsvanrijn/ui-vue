<script setup lang="ts">
import { computed } from 'vue'

/** A count whose digits roll to their next value */
const props = defineProps<{ count: number, active: boolean }>()
// Counted from the right, so that digits keep their column when one joins in front
const digits = computed(() => [...String(props.count)].map((char, i, all) => ({ value: Number(char), roll: /\d/.test(char), char, id: all.length - i })))
</script>

<template>
  <span class="arc-ltb-badge flex h-4 min-w-4.25 items-center justify-center rounded-full px-1.25 text-[11px]/4 tabular-nums" :data-active="active || undefined" aria-hidden="true">
    <template v-for="d in digits" :key="d.id">
      <span v-if="d.roll" class="arc-ltb-reel"><span :style="{ transform: `translateY(${d.value * -10}%)` }"><span v-for="n in 10" :key="n">{{ n - 1 }}</span></span></span>
      <span v-else>{{ d.char }}</span>
    </template>
  </span>
</template>

<style>
.arc-ltb-badge {
  background: var(--arc-accent);
  color: white;
  box-shadow: 0 0 0 2px var(--arc-ltb-surface);
  transition: background-color 0.14s var(--arc-ease-standard), color 0.14s var(--arc-ease-standard), box-shadow 0.14s var(--arc-ease-standard);
}
.arc-ltb-badge[data-active] { background: var(--ui-bg); color: var(--arc-link); box-shadow: 0 0 0 2px var(--arc-accent); }
.arc-ltb-reel { display: block; height: 16px; overflow: hidden; mask-image: linear-gradient(transparent, #000 12%, #000 88%, transparent); }
.arc-ltb-reel > span { display: grid; transition: transform 0.24s var(--arc-ease-spring); }
@media (prefers-reduced-motion: reduce) {
  .arc-ltb-badge, .arc-ltb-reel > span { transition: none; }
}
</style>
