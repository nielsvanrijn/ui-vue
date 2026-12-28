<script setup lang="ts">
import { computed } from 'vue'
import { duration, kilometres, metres, type LoggedHike } from './hikeData'

const props = defineProps<{ hikes: LoggedHike[], fresh?: string }>()
const sum = (key: 'km' | 'climb' | 'minutes') => props.hikes.reduce((n, h) => n + h[key], 0)
const km = computed(() => sum('km'))
</script>

<template>
  <div class="absolute inset-0 overflow-y-auto bg-default px-5 pt-[58px] pb-24">
    <h1 class="text-[28px]/9 font-semibold tracking-tight text-highlighted">Logbook</h1>
    <dl class="hks-stats mt-4 grid grid-cols-3 border-b border-default pb-5">
      <div><dt>This spring</dt><dd>{{ kilometres(km) }} km</dd></div>
      <div><dt>Climb</dt><dd>{{ metres(sum('climb')) }} m</dd></div>
      <div><dt>Walking</dt><dd>{{ duration(sum('minutes')) }}</dd></div>
    </dl>
    <ul class="mt-2">
      <li v-for="h in hikes" :key="h.id" class="hkl-hike -mx-3 flex items-center gap-3 rounded-2xl px-3 py-3.5" :class="{ 'hkl-fresh': h.id === fresh }">
        <span class="hkl-mark grid size-11 shrink-0 place-items-center rounded-full"><UIcon name="i-lucide-mountain" class="size-5" /></span>
        <span class="min-w-0 flex-1">
          <span class="block truncate text-base/5.5 font-semibold text-highlighted">{{ h.trail }}</span>
          <span class="block text-sm/5 text-muted">{{ h.date }}</span>
        </span>
        <span class="text-right tabular-nums">
          <span class="block text-base/5.5 font-medium text-highlighted">{{ kilometres(h.km) }} km</span>
          <span class="block text-sm/5 text-muted">{{ duration(h.minutes) }}</span>
        </span>
      </li>
    </ul>
  </div>
</template>

<style>
.hkl-mark { color: var(--ui-text-toned); background: var(--ui-bg-elevated); }
.hkl-fresh { animation: hkl-in 0.7s 0.15s cubic-bezier(0.2, 0.9, 0.2, 1) both; }
.hkl-fresh .hkl-mark { color: #fff; background: var(--hk-route); }
@keyframes hkl-in { from { opacity: 0; translate: 0 -24px; background: var(--ui-bg-elevated); } }
@media (prefers-reduced-motion: reduce) { .hkl-fresh { animation: none; } }
</style>
