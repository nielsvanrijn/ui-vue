<script lang="ts">
// Fixed English names, so the grid reads the same in every browser and language
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** "2026-01-01" → a UTC date; falls back to today */
export function parseISO(s: string | undefined) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '')
  if (m) return new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!))
  const n = new Date()
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()))
}
export function toISO(d: Date) {
  return d.toISOString().slice(0, 10)
}
export function formatDay(d: Date) {
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]!.slice(0, 3)} ${d.getUTCFullYear()}`
}
function addDays(d: Date, n: number) {
  return new Date(d.getTime() + n * 86_400_000)
}
export function addMonths(d: Date, n: number) {
  const y = d.getUTCFullYear()
  const m = d.getUTCMonth() + n
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last)))
}
const weekday = (d: Date) => (d.getUTCDay() + 6) % 7
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useKeepInside } from '../../agents/_shared/keep-inside'

const props = defineProps<{ modelValue: string, label: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const id = useId()
const open = ref(false)
const panel = ref<HTMLElement>()
const root = ref<HTMLElement>()
const button = ref<HTMLButtonElement>()
useKeepInside(panel, open, { anchor: () => button.value })
const grid = ref<HTMLElement>()

const selected = computed(() => parseISO(props.modelValue))
const focus = ref(selected.value)
const view = computed(() => new Date(Date.UTC(focus.value.getUTCFullYear(), focus.value.getUTCMonth(), 1)))

// Six weeks from the Monday on or before the 1st
const weeks = computed(() => {
  const first = addDays(view.value, -weekday(view.value))
  return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)))
})
const same = (a: Date, b: Date) => a.getTime() === b.getTime()
const dayLabel = (d: Date) => `${DAYS[weekday(d)]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`

function focusCell() {
  nextTick(() => grid.value?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true }))
}
function show() {
  focus.value = selected.value
  open.value = true
  focusCell()
}
function close(refocus = true) {
  open.value = false
  if (refocus) button.value?.focus({ preventScroll: true })
}
function pick(d: Date) {
  emit('update:modelValue', toISO(d))
  close()
}
function move(d: Date) {
  focus.value = d
  focusCell()
}
function shiftMonth(n: number) {
  focus.value = addMonths(focus.value, n)
}

function onKey(e: KeyboardEvent) {
  const f = focus.value
  const map: Record<string, () => Date> = {
    ArrowLeft: () => addDays(f, -1),
    ArrowRight: () => addDays(f, 1),
    ArrowUp: () => addDays(f, -7),
    ArrowDown: () => addDays(f, 7),
    Home: () => addDays(f, -weekday(f)),
    End: () => addDays(f, 6 - weekday(f)),
    PageUp: () => addMonths(f, e.shiftKey ? -12 : -1),
    PageDown: () => addMonths(f, e.shiftKey ? 12 : 1),
  }
  if (map[e.key]) move(map[e.key]!())
  else if (e.key === 'Enter' || e.key === ' ') pick(f)
  else if (e.key === 'Escape') close()
  else return
  e.preventDefault()
  e.stopPropagation()
}
function onPanelKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    close()
  }
}

function onDocDown(e: PointerEvent) {
  if (!root.value?.contains(e.target as Node)) close(false)
}
watch(open, (o) => {
  if (typeof document === 'undefined') return
  if (o) document.addEventListener('pointerdown', onDocDown)
  else document.removeEventListener('pointerdown', onDocDown)
})
onBeforeUnmount(() => typeof document !== 'undefined' && document.removeEventListener('pointerdown', onDocDown))
</script>

<template>
  <div ref="root" class="relative w-full">
    <button
      ref="button"
      type="button"
      class="bsc-field"
      :aria-label="`${label}, ${dayLabel(selected)}`"
      aria-haspopup="dialog"
      :aria-expanded="open"
      @click="open ? close() : show()"
    >
      <span class="truncate tabular-nums">{{ formatDay(selected) }}</span>
      <UIcon name="i-lucide-calendar" class="bsc-icon ms-auto size-4 shrink-0" />
    </button>
    <Transition name="bsc-pop">
      <div
        v-if="open"
        ref="panel"
        role="dialog"
        :aria-label="`Choose ${label.toLowerCase()}`"
        class="bsc-panel absolute start-0 top-full z-30 mt-1.5 w-[272px] origin-top p-2.5"
        @keydown="onPanelKey"
      >
        <div class="mb-1.5 flex items-center justify-between ps-1.5">
          <span :id="`${id}-m`" class="text-[13px]/5 font-medium text-highlighted" aria-live="polite">{{ MONTHS[view.getUTCMonth()] }} {{ view.getUTCFullYear() }}</span>
          <span class="flex">
            <button type="button" class="bsc-nav" aria-label="Previous month" @click="shiftMonth(-1)"><UIcon name="i-lucide-chevron-left" class="size-4" /></button>
            <button type="button" class="bsc-nav" aria-label="Next month" @click="shiftMonth(1)"><UIcon name="i-lucide-chevron-right" class="size-4" /></button>
          </span>
        </div>
        <table ref="grid" role="grid" :aria-labelledby="`${id}-m`" class="w-full border-collapse" @keydown="onKey">
          <thead>
            <tr>
              <th v-for="d in DAYS" :key="d" scope="col" :abbr="d" class="h-8 text-[11px]/5 font-normal text-muted">
                {{ d.slice(0, 2) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(w, wi) in weeks" :key="wi">
              <td v-for="d in w" :key="d.getTime()" class="p-0 text-center">
                <button
                  type="button"
                  class="bsc-day"
                  :tabindex="same(d, focus) ? 0 : -1"
                  :aria-label="dayLabel(d)"
                  :aria-selected="same(d, selected)"
                  :data-out="d.getUTCMonth() !== view.getUTCMonth() || undefined"
                  :data-selected="same(d, selected) || undefined"
                  @click="pick(d)"
                  @focus="focus = d"
                >
                  {{ d.getUTCDate() }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </Transition>
  </div>
</template>

<style>
/* Shared by the start date and the duration fields */
.bsc-field {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  height: 2rem;
  padding: 0 0.5rem 0 0.625rem;
  border-radius: 0.5rem;
  background: var(--bsc-surface, var(--ui-bg));
  box-shadow: var(--bsc-ring, inset 0 0 0 1px var(--ui-border));
  font-size: 13px;
  color: var(--ui-text-default);
  text-align: start;
  cursor: pointer;
  transition: box-shadow 140ms ease;
}
.bsc-field:hover, .bsc-field[aria-expanded='true'] { box-shadow: var(--bsc-ring, none), inset 0 0 0 1px var(--ui-border-accented); }
.bsc-field:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.bsc-nav {
  display: grid;
  place-items: center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 0.375rem;
  color: var(--ui-text-muted);
  cursor: pointer;
}
.bsc-nav:hover { background: var(--ui-bg-elevated); color: var(--ui-text-highlighted); }
.bsc-day {
  width: 2.25rem;
  height: 2.125rem;
  border-radius: 0.5rem;
  font-size: 12.5px;
  color: var(--ui-text-highlighted);
  cursor: pointer;
  font-variant-numeric: tabular-nums;
  outline: none;
}
.bsc-day:hover { background: var(--ui-bg-elevated); }
.bsc-day:focus-visible { box-shadow: inset 0 0 0 2px var(--ui-primary); }
.bsc-day[data-out] { color: var(--ui-text-dimmed); opacity: 0.7; }
.bsc-day[data-selected] { background: var(--ui-bg-inverted); color: var(--ui-text-inverted); opacity: 1; }
</style>
