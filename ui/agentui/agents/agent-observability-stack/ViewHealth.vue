<script setup lang="ts">
import { computed } from 'vue'
import SignalMark from './SignalMark.vue'
import SignalTip from './SignalTip.vue'
import { usePoint } from './signals'
import type { HealthView, Tip } from './signals'

const props = defineProps<{ view: HealthView }>()
const MAX = 48

const agents = computed(() => props.view.agents.slice(0, 3))
const cols = computed(() => Math.max(1, Math.min(MAX, Math.max(...agents.value.map(a => a.slots.length)))))
// Lined up from the newest one back
const rows = computed(() => agents.value.map((a) => {
  const slots = a.slots.slice(-cols.value)
  return [...Array.from({ length: cols.value - slots.length }, () => null), ...slots]
}))

const { at, on } = usePoint()
const active = computed(() => {
  if (!at.value) return null
  const x = (at.value.x - 26) / (at.value.width - 74)
  return x >= 0 && x <= 1 ? Math.min(cols.value - 1, Math.floor(x * cols.value)) : null
})
const row = computed(() => (at.value ? Math.floor((at.value.y + 1 - ((3 - agents.value.length) / 2) * 26) / 26) : -1))
const tip = computed<Tip | null>(() => (at.value && active.value != null
  ? {
      x: at.value.x,
      width: at.value.width,
      title: props.view.times?.slice(-cols.value)[active.value] ?? `${cols.value - active.value} back`,
      value: 'Failed',
      rows: agents.value.map((a, i) => {
        const failed = rows.value[i]![active.value!]
        return { label: a.name, value: failed == null ? '–' : `${Math.round(failed * 100)}%`, agent: { ...a, working: false }, strong: i === row.value }
      }),
    }
  : null))
</script>

<template>
  <div class="absolute inset-0" v-on="on">
    <div v-for="(a, i) in agents" :key="a.id" class="aobc-health" :style="{ top: `${2 + (i + (3 - agents.length) / 2) * 26}px` }">
      <SignalMark :agent="a" :index="i" />
      <span class="aobc-slots" :style="{ gridTemplateColumns: `repeat(${cols}, 1fr)` }">
        <i
          v-for="(failed, k) in rows[i]"
          :key="k"
          :class="[failed == null && 'invisible', active != null && active !== k && 'opacity-35']"
          :style="{ '--f': `${Math.min(1, Math.max(0, failed ?? 0)) * 100}%`, 'animationDelay': `${100 + k * 9}ms` }"
        />
      </span>
      <span class="w-[38px] shrink-0 text-end text-xs text-(--aobc-text) tabular-nums">{{ a.value }}</span>
    </div>
    <SignalTip :tip="tip" />
  </div>
</template>

<style>
.aobc-health { position: absolute; inset-inline: 0; display: flex; align-items: center; gap: 10px; height: 20px; }
.aobc-slots { display: grid; flex: 1 1 0; gap: 2px; min-width: 0; height: 20px; }
.aobc-slots i { min-width: 0; border-radius: 1.5px; background: linear-gradient(to top, var(--aobc-red) var(--f), var(--aobc-idle) var(--f)); transition: opacity 0.16s ease; animation: aobc-fade 0.2s ease backwards; }
</style>
