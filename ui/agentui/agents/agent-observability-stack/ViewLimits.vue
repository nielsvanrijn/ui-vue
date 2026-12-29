<script setup lang="ts">
import { computed } from 'vue'
import SignalTip from './SignalTip.vue'
import { usePoint } from './signals'
import type { LimitsView, Tip } from './signals'

const props = defineProps<{ view: LimitsView }>()

const limits = computed(() => props.view.limits.slice(0, 6).map((l) => {
  const share = l.max > 0 ? Math.min(1, Math.max(0, l.used / l.max)) : 0
  const format = l.format ?? ((v: number) => v.toLocaleString('en-US'))
  return {
    ...l,
    share,
    now: format(l.used),
    of: format(l.max),
    left: format(Math.max(0, l.max - l.used)),
    color: share >= 0.9 ? 'var(--aobc-red)' : share >= 0.75 ? 'var(--aobc-amber)' : 'var(--aobc-blue)',
  }
}))

const { at, on } = usePoint()
const active = computed(() => {
  if (!at.value) return null
  const i = Math.min(2, Math.max(0, Math.floor((at.value.y + 4) / 28))) * 2 + (at.value.x > at.value.width / 2 ? 1 : 0)
  return i < limits.value.length ? i : null
})
const tip = computed<Tip | null>(() => {
  const l = active.value == null ? null : limits.value[active.value]
  if (!at.value || !l) return null
  // Beside the limit it is about, so that one stays readable
  const right = active.value! % 2 === 1
  return {
    x: at.value.width / 2 + (right ? -8 : 8),
    width: at.value.width,
    title: l.label,
    value: `${Math.round(l.share * 100)}%`,
    rows: [{ label: 'Used', value: l.now, color: l.color }, { label: 'Left', value: l.left, color: 'var(--aobc-idle)' }],
  }
})
</script>

<template>
  <div class="absolute inset-0" v-on="on">
    <div class="grid grid-cols-2 gap-x-4 gap-y-2">
      <div v-for="(l, i) in limits" :key="l.label" class="aobc-limit" :class="active != null && active !== i && 'opacity-35'">
        <p>
          <span class="min-w-0 truncate">{{ l.label }}</span>
          <span class="ms-auto shrink-0 ps-2 text-(--aobc-dim) tabular-nums"><b>{{ l.now }}</b> / {{ l.of }}</span>
        </p>
        <span class="aobc-track"><i :style="{ '--c': l.color, 'width': `${l.share * 100}%`, 'animationDelay': `${100 + i * 30}ms` }" /></span>
      </div>
    </div>
    <SignalTip :tip="tip" />
  </div>
</template>

<style>
.aobc-limit { height: 20px; font-size: 11px; line-height: 12px; transition: opacity 0.16s ease; }
.aobc-limit p { display: flex; height: 12px; white-space: nowrap; }
.aobc-limit b { font-weight: 500; color: var(--aobc-fg); }
.aobc-track { display: block; height: 5px; margin-top: 3px; overflow: hidden; border-radius: 2.5px; background: repeating-linear-gradient(135deg, var(--aobc-idle) 0 1.5px, transparent 1.5px 3.5px); }
/* The end fades out over the hatching */
.aobc-track i { display: block; height: 100%; background: linear-gradient(90deg, var(--c) calc(100% - 22px), transparent); transform-origin: 0 50%; animation: aobc-grow 0.48s cubic-bezier(0.32, 0.72, 0, 1) backwards; }
@keyframes aobc-grow { from { scale: 0 1; } }
</style>
