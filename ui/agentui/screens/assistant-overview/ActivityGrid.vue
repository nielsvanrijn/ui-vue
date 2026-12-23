<script lang="ts">
export interface ActivityDay {
  date: Date
  count: number
}

const LEVELS = [0, 1, 4, 7, 10]
export function level(count: number) {
  return LEVELS.reduce((l, min, i) => (count >= min ? i : l), 0)
}

/** Sample data: 40 weeks (Sunday to Saturday) up to a fixed date, busier towards the end and on weekdays */
export function sampleActivity(weeks = 40, end = new Date(2026, 10, 7)): ActivityDay[] {
  let seed = 7
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const days: ActivityDay[] = []
  const first = new Date(end)
  first.setDate(end.getDate() - weeks * 7 + 1)
  for (let i = 0; i < weeks * 7; i++) {
    const date = new Date(first)
    date.setDate(first.getDate() + i)
    const trend = (0.15 + (i / (weeks * 7)) * 0.85) * (i % 7 === 0 || i % 7 === 6 ? 0.45 : 1)
    const count = rand() < 0.3 - trend * 0.25 ? 0 : Math.round(trend * 9 * rand() + trend * 2.5)
    days.push({ date, count })
  }
  return days
}
</script>

<script setup lang="ts">
import { computed, ref } from 'vue'

// Activity as a week-by-week grid: one image for screen readers, a tip per day on hover or from the keyboard
const props = defineProps<{
  days: ActivityDay[]
}>()

const weeks = computed(() => {
  const out: ActivityDay[][] = []
  for (let i = 0; i < props.days.length; i += 7) out.push(props.days.slice(i, i + 7))
  return out
})
const total = computed(() => props.days.reduce((s, d) => s + d.count, 0))
const label = computed(() => `${total.value} chats over the last ${weeks.value.length} weeks, more of them lately – arrow keys go through the days`)

const at = ref<number>()
const fmt = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const tip = computed(() => {
  const d = at.value === undefined ? undefined : props.days[at.value]
  return d && `${d.count === 0 ? 'No chats' : `${d.count} chat${d.count === 1 ? '' : 's'}`} · ${fmt.format(d.date)}`
})
const tipPos = computed(() => {
  if (at.value === undefined) return {}
  const w = Math.floor(at.value / 7)
  const d = at.value % 7
  return { left: `${((w + 0.5) / weeks.value.length) * 100}%`, top: `${(d / 7) * 100}%` }
})

function onKey(e: KeyboardEvent) {
  const n = props.days.length
  const cur = at.value ?? n - 1
  let next: number | undefined
  if (e.key === 'ArrowLeft') next = cur - 7
  else if (e.key === 'ArrowRight') next = cur + 7
  else if (e.key === 'ArrowUp') next = cur - 1
  else if (e.key === 'ArrowDown') next = cur + 1
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = n - 1
  else if (e.key === 'Escape') {
    at.value = undefined
    return
  }
  if (next === undefined) return
  e.preventDefault()
  at.value = Math.min(n - 1, Math.max(0, next))
}
</script>

<template>
  <div class="relative">
    <div
      class="asoa-grid grid gap-0.5 rounded outline-none"
      :style="{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }"
      role="img"
      tabindex="0"
      :aria-label="label"
      @keydown="onKey"
      @blur="at = undefined"
      @mouseleave="at = undefined"
    >
      <span v-for="(w, wi) in weeks" :key="wi" class="grid gap-0.5">
        <i
          v-for="(d, di) in w"
          :key="di"
          class="asoa-cell block aspect-square rounded-[2px]"
          :data-level="level(d.count)"
          :data-on="at === wi * 7 + di || undefined"
          @mouseenter="at = wi * 7 + di"
        />
      </span>
    </div>
    <span
      v-if="tip"
      class="asoa-tip pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+5px)] rounded-md px-2 py-[3px] text-[11px]/4 whitespace-nowrap"
      :style="tipPos"
      aria-hidden="true"
    >{{ tip }}</span>
    <span class="sr-only" aria-live="polite">{{ tip }}</span>
  </div>
</template>

<style>
.asoa-cell[data-level="0"] { background: rgba(0, 0, 0, 0.04); }
.asoa-cell[data-level="1"] { background: #c7e7ff; }
.asoa-cell[data-level="2"] { background: #8dcdfe; }
.asoa-cell[data-level="3"] { background: #4db1fe; }
.asoa-cell[data-level="4"] { background: #0190fe; }
:where(.dark, [data-theme="dark"]) .asoa-cell[data-level="0"] { background: rgba(255, 255, 255, 0.06); }
:where(.dark, [data-theme="dark"]) .asoa-cell[data-level="1"] { background: #102f49; }
:where(.dark, [data-theme="dark"]) .asoa-cell[data-level="2"] { background: #0b4c7e; }
:where(.dark, [data-theme="dark"]) .asoa-cell[data-level="3"] { background: #076bb8; }
:where(.dark, [data-theme="dark"]) .asoa-cell[data-level="4"] { background: #4fb0fe; }
.asoa-cell[data-on] {
  box-shadow: 0 0 0 1.5px var(--as-main), 0 0 0 2.5px var(--as-ink);
}
.asoa-grid:focus-visible {
  outline: 2px solid var(--as-focus);
  outline-offset: 2px;
}
.asoa-tip {
  background: var(--as-ink);
  box-shadow: 0 4px 12px -4px rgba(0, 0, 0, 0.25);
  color: var(--as-main);
}
</style>
