<script setup lang="ts">
import type { InspectorField } from './inspector'

defineProps<{
  fields: InspectorField[]
  /** Values of the last run by key – shown struck through above the changed ones */
  previous?: Record<string, string>
  /** Gray lines with a sheen while the item runs again */
  waiting?: boolean
  /** Glows once, when a new output lands */
  landed?: boolean
}>()
</script>

<template>
  <dl class="ibs-box m-0 grid gap-2 rounded-[10px] px-3.5 py-3" :data-landed="landed || undefined" :aria-busy="waiting || undefined">
    <div v-for="f in fields" :key="f.key" class="grid grid-cols-[88px_minmax(0,1fr)] items-start">
      <dt class="flex h-5 min-w-0 items-center gap-2 text-xs text-(--as-muted)">
        <UIcon v-if="f.icon" :name="f.icon" class="size-3 shrink-0" />
        <span class="truncate">{{ f.key }}</span>
      </dt>
      <dd v-if="waiting" class="m-0 grid gap-2 py-1.5">
        <span class="ibs-wait h-[7px] rounded-full" />
        <span v-if="f.value.length > 60" class="ibs-wait h-[7px] w-3/5 rounded-full" />
      </dd>
      <dd v-else-if="previous && previous[f.key] != null && previous[f.key] !== f.value" class="m-0 grid gap-1.5">
        <del class="ibs-before rounded px-[5px] py-px text-[13px]/5" dir="auto"><span class="sr-only">Before: </span>{{ previous[f.key] }}</del>
        <ins class="ibs-now rounded px-[5px] py-px text-[13px]/5 no-underline" dir="auto"><span class="sr-only">Now: </span>{{ f.value }}</ins>
      </dd>
      <dd v-else class="m-0 min-w-0 text-[13px]/5 break-words text-(--as-ink)" dir="auto">
        {{ f.value === '' ? 'Empty' : f.value }}
      </dd>
    </div>
  </dl>
</template>

<style>
.ibs-box { box-shadow: 0 0 0 0.5px var(--as-line-strong); background: var(--as-card); }
.dark .ibs-box { box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1); }
.ibs-box[data-landed] { animation: ibs-land 1.2s ease-out; }
@keyframes ibs-land {
  0% { box-shadow: 0 0 0 1px color-mix(in srgb, var(--as-accent) 70%, transparent), 0 0 18px -2px color-mix(in srgb, var(--as-accent) 45%, transparent); }
}
.ibs-before { color: #d14343; background: rgba(239, 68, 68, 0.1); text-decoration-color: currentColor; }
.ibs-now { color: #1c8a4d; background: rgba(34, 197, 94, 0.1); }
.dark .ibs-before { color: #f87171; background: rgba(239, 68, 68, 0.16); }
.dark .ibs-now { color: #6fdc9b; background: rgba(34, 197, 94, 0.13); }
.ibs-wait {
  background: linear-gradient(90deg, var(--as-chip-hover) 30%, color-mix(in srgb, var(--as-accent) 22%, var(--as-chip-hover)) 50%, var(--as-chip-hover) 70%) 0 0 / 250% 100%;
  animation: ibs-sheen 1.3s linear infinite;
}
@keyframes ibs-sheen { from { background-position: 100% 0; } to { background-position: -150% 0; } }
@media (prefers-reduced-motion: reduce) {
  .ibs-box[data-landed], .ibs-wait { animation: none; }
}
</style>
