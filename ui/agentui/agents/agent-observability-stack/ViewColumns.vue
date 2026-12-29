<script setup lang="ts">
import { computed } from 'vue'
import SignalTip from './SignalTip.vue'
import { tone, usePoint } from './signals'
import type { ColumnsView, Tip } from './signals'

const props = defineProps<{ view: ColumnsView }>()
const columns = computed(() => props.view.columns.slice(-30).map(c => ({ ...c, total: c.values.reduce((sum, v) => sum + Math.max(0, v), 0) })))
const max = computed(() => Math.max(1e-9, ...columns.value.map(c => c.total)))
const color = (i: number) => tone(props.view.series[i]?.color, i)
const format = (v: number) => props.view.format?.(v) ?? v.toLocaleString('en-US')

const { at, on } = usePoint()
const active = computed(() => (at.value && columns.value.length ? Math.min(columns.value.length - 1, Math.max(0, Math.floor((at.value.x / at.value.width) * columns.value.length))) : null))
const tip = computed<Tip | null>(() => {
  const c = active.value == null ? null : columns.value[active.value]
  if (!at.value || !c) return null
  return {
    x: at.value.x,
    width: at.value.width,
    title: c.label,
    value: format(c.total),
    // In the order of the stacked parts, the top one first
    rows: props.view.series.map((s, i) => ({ label: s.label, value: format(c.values[i] ?? 0), color: color(i) })).reverse(),
  }
})
</script>

<template>
  <div class="absolute inset-0" v-on="on">
    <div class="aobc-cols" :style="{ gap: columns.length > 18 ? '3px' : '5px' }">
      <div v-for="(c, i) in columns" :key="i" class="aobc-col" :class="active != null && active !== i && 'opacity-35'" :style="{ height: `${(c.total / max) * 100}%`, animationDelay: `${100 + i * 22}ms` }">
        <template v-for="(v, k) in c.values" :key="k"><i v-if="v > 0" :style="{ background: color(k), flexGrow: v }" /></template>
      </div>
    </div>
    <SignalTip :tip="tip" />
  </div>
</template>

<style>
.aobc-cols { position: absolute; inset: 0; display: flex; align-items: flex-end; }
.aobc-col { display: flex; flex: 1 1 0; flex-direction: column-reverse; gap: 1.5px; min-width: 0; transform-origin: 50% 100%; transition: opacity 0.16s ease; animation: aobc-rise 0.4s cubic-bezier(0.32, 0.72, 0, 1) backwards; }
.aobc-col i { flex: 1 1 0; border-radius: 2.5px; }
@keyframes aobc-rise { from { scale: 1 0; } }
</style>
