<script lang="ts">
export interface DateRange { start: Date, end: Date }
export type CompareMode = 'off' | 'previous' | 'year'
export interface DateRangePreset { id: string, label: string, range: (today: Date) => DateRange }

const DAY = 86_400_000
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

export function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}
export function addDays(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
}
function addMonths(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth() + n, 1)
}
function addYears(d: Date, n: number) {
  const r = new Date(d.getFullYear() + n, d.getMonth(), d.getDate())
  // Feb 29 lands on Feb 28, not Mar 1
  return r.getMonth() === d.getMonth() ? r : new Date(d.getFullYear() + n, d.getMonth() + 1, 0)
}
const same = (a?: Date | null, b?: Date | null) => !!a && !!b && a.getTime() === b.getTime()
const key = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
const days = (r: DateRange) => Math.round((startOfDay(r.end).getTime() - startOfDay(r.start).getTime()) / DAY) + 1

const short = (d: Date) => `${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}`
const long = (d: Date) => `${short(d)}, ${d.getFullYear()}`
export function formatRange(r: DateRange) {
  if (same(r.start, r.end)) return long(r.start)
  if (r.start.getFullYear() === r.end.getFullYear()) return `${short(r.start)} – ${long(r.end)}`
  return `${long(r.start)} – ${long(r.end)}`
}

export function compareRange(r: DateRange, mode: CompareMode): DateRange | null {
  if (mode === 'off') return null
  if (mode === 'year') return { start: addYears(r.start, -1), end: addYears(r.end, -1) }
  const n = days(r)
  return { start: addDays(r.start, -n), end: addDays(r.start, -1) }
}

export const defaultPresets: DateRangePreset[] = [
  { id: 'today', label: 'Today', range: t => ({ start: t, end: t }) },
  { id: 'yesterday', label: 'Yesterday', range: t => ({ start: addDays(t, -1), end: addDays(t, -1) }) },
  { id: '7d', label: 'Last 7 days', range: t => ({ start: addDays(t, -6), end: t }) },
  { id: '30d', label: 'Last 30 days', range: t => ({ start: addDays(t, -29), end: t }) },
  { id: '90d', label: 'Last 90 days', range: t => ({ start: addDays(t, -89), end: t }) },
  { id: 'month', label: 'This month', range: t => ({ start: new Date(t.getFullYear(), t.getMonth(), 1), end: t }) },
  { id: 'last-month', label: 'Last month', range: t => ({ start: new Date(t.getFullYear(), t.getMonth() - 1, 1), end: new Date(t.getFullYear(), t.getMonth(), 0) }) },
  { id: 'quarter', label: 'This quarter', range: t => ({ start: new Date(t.getFullYear(), Math.floor(t.getMonth() / 3) * 3, 1), end: t }) },
  { id: 'ytd', label: 'Year to date', range: t => ({ start: new Date(t.getFullYear(), 0, 1), end: t }) },
]
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

const props = withDefaults(defineProps<{
  /** Controlled range, for v-model */
  modelValue?: DateRange
  /** Starting range when uncontrolled – the last 30 days by default */
  defaultValue?: DateRange
  /** The list on the left (chips on phones) */
  presets?: DateRangePreset[]
  /** Show "Compare: Off / Previous period / Previous year" */
  compare?: boolean
  defaultCompare?: CompareMode
  /** 0 = Sunday, 1 = Monday */
  weekStartsOn?: 0 | 1
  min?: Date
  /** Days after it can't be picked – today by default */
  max?: Date
  defaultOpen?: boolean
  /** Reference day for the presets */
  today?: Date
}>(), {
  modelValue: undefined,
  presets: () => defaultPresets,
  compare: true,
  defaultCompare: 'previous',
  weekStartsOn: 1,
  defaultOpen: false,
})

const emit = defineEmits<{
  'update:modelValue': [range: DateRange]
  'change': [range: DateRange, compare: DateRange | null, mode: CompareMode]
  'update:open': [open: boolean]
}>()

const uid = useId()
// Fixed at setup so server and client render the same day
const todayDay = computed(() => startOfDay(props.today ?? new Date()))
const maxDay = computed(() => startOfDay(props.max ?? todayDay.value))
const minDay = computed(() => (props.min ? startOfDay(props.min) : null))
const disabled = (d: Date) => d > maxDay.value || (!!minDay.value && d < minDay.value)

const inner = ref<DateRange>(props.defaultValue ?? defaultPresets[3]!.range(todayDay.value))
const value = computed(() => props.modelValue ?? inner.value)
const mode = ref<CompareMode>(props.compare ? props.defaultCompare : 'off')
const appliedMode = ref<CompareMode>(mode.value)

// Draft inside the panel
const draftStart = ref<Date>(value.value.start)
const draftEnd = ref<Date | null>(value.value.end)
const hover = ref<Date | null>(null)
const pending = computed(() => draftEnd.value === null)
const previewEnd = computed(() => (pending.value ? hover.value : draftEnd.value))
const shown = computed<DateRange | null>(() => {
  const e = previewEnd.value
  if (!e) return null
  return e < draftStart.value ? { start: e, end: draftStart.value } : { start: draftStart.value, end: e }
})
const compared = computed(() => (shown.value ? compareRange(shown.value, mode.value) : null))
const activePreset = computed(() => {
  if (pending.value || !draftEnd.value) return null
  return props.presets.find((p) => {
    const r = p.range(todayDay.value)
    return same(startOfDay(r.start), draftStart.value) && same(startOfDay(r.end), draftEnd.value)
  })?.id ?? null
})

// Months on screen: the right one holds the range's end
const view = ref<Date>(addMonths(value.value.end, -1))
const dir = ref<1 | -1>(1)
const months = computed(() => [view.value, addMonths(view.value, 1)])
function go(n: number) {
  dir.value = n > 0 ? 1 : -1
  view.value = addMonths(view.value, n)
}
function reveal(d: Date) {
  const first = view.value
  const lastEnd = addMonths(view.value, 2)
  if (d < first) go((d.getFullYear() - first.getFullYear()) * 12 + d.getMonth() - first.getMonth())
  else if (d >= lastEnd) go((d.getFullYear() - lastEnd.getFullYear()) * 12 + d.getMonth() - lastEnd.getMonth() + 1)
}

function grid(month: Date) {
  const offset = (month.getDay() - props.weekStartsOn + 7) % 7
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cells: (Date | null)[] = Array.from({ length: offset }, () => null)
  for (let i = 1; i <= count; i++) cells.push(new Date(month.getFullYear(), month.getMonth(), i))
  while (cells.length % 7) cells.push(null)
  const weeks: (Date | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}
const weekdays = computed(() => Array.from({ length: 7 }, (_, i) => WEEKDAYS[(i + props.weekStartsOn) % 7]!))

const inR = (d: Date, r: DateRange | null) => !!r && d >= r.start && d <= r.end
function band(d: Date, col: number, week: (Date | null)[]) {
  const r = shown.value
  const c = compared.value
  const inMain = inR(d, r)
  const inCmp = !inMain && inR(d, c)
  if (!inMain && !inCmp) return null
  const rr = (inMain ? r : c)!
  const prev = col > 0 ? week[col - 1] : null
  const next = col < 6 ? week[col + 1] : null
  return {
    kind: inMain ? 'main' : 'cmp',
    l: !prev || !inR(prev, rr),
    r: !next || !inR(next, rr),
  }
}
const isEnd = (d: Date) => !!shown.value && (same(d, shown.value.start) || same(d, shown.value.end))
const isCmpEnd = (d: Date) => !!compared.value && !inR(d, shown.value) && (same(d, compared.value.start) || same(d, compared.value.end))

// Open state
const open = ref(props.defaultOpen)
const root = ref<HTMLElement>()
const trigger = ref<HTMLButtonElement>()
const focusDay = ref<Date>(value.value.end)
const announce = ref('')

function resetDraft() {
  draftStart.value = value.value.start
  draftEnd.value = value.value.end
  hover.value = null
  mode.value = appliedMode.value
  view.value = addMonths(value.value.end, -1)
  focusDay.value = value.value.end
}
function setOpen(next: boolean, restore = true) {
  if (open.value === next) return
  if (next) resetDraft()
  open.value = next
  emit('update:open', next)
  if (next) nextTick(() => focusButton())
  else if (restore) nextTick(() => trigger.value?.focus())
}
function apply() {
  if (pending.value || !shown.value) return
  const r = { ...shown.value }
  inner.value = r
  appliedMode.value = mode.value
  emit('update:modelValue', r)
  emit('change', r, compareRange(r, mode.value), mode.value)
  setOpen(false)
}

function pickPreset(p: DateRangePreset) {
  const r = p.range(todayDay.value)
  draftStart.value = startOfDay(r.start)
  draftEnd.value = startOfDay(r.end)
  hover.value = null
  focusDay.value = draftEnd.value
  const target = addMonths(draftEnd.value, -1)
  if (!same(target, view.value)) {
    dir.value = target > view.value ? 1 : -1
    view.value = target
  }
}

function pick(d: Date) {
  if (disabled(d)) return
  focusDay.value = d
  if (pending.value) {
    if (d < draftStart.value) {
      draftEnd.value = draftStart.value
      draftStart.value = d
    }
    else draftEnd.value = d
    hover.value = null
  }
  else {
    draftStart.value = d
    draftEnd.value = null
    hover.value = null
  }
}

const panel = ref<HTMLElement>()
function focusButton() {
  nextTick(() => panel.value?.querySelector<HTMLElement>(`[data-day="${key(focusDay.value)}"]`)?.focus({ preventScroll: true }))
}
function moveFocus(d: Date) {
  focusDay.value = d
  reveal(d)
  if (pending.value && !disabled(d)) hover.value = d
  focusButton()
}
function onDayKey(e: KeyboardEvent, d: Date) {
  const offset = (d.getDay() - props.weekStartsOn + 7) % 7
  const map: Record<string, () => Date> = {
    ArrowLeft: () => addDays(d, -1),
    ArrowRight: () => addDays(d, 1),
    ArrowUp: () => addDays(d, -7),
    ArrowDown: () => addDays(d, 7),
    Home: () => addDays(d, -offset),
    End: () => addDays(d, 6 - offset),
    PageUp: () => {
      const m = new Date(d.getFullYear(), d.getMonth() - 1, 1)
      return new Date(m.getFullYear(), m.getMonth(), Math.min(d.getDate(), new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()))
    },
    PageDown: () => {
      const m = new Date(d.getFullYear(), d.getMonth() + 1, 1)
      return new Date(m.getFullYear(), m.getMonth(), Math.min(d.getDate(), new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()))
    },
  }
  if (map[e.key]) {
    e.preventDefault()
    moveFocus(map[e.key]!())
  }
}

function onPanelKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    setOpen(false)
  }
}
function onOutside(e: PointerEvent) {
  if (open.value && !root.value?.contains(e.target as Node)) setOpen(false, false)
}

watch(months, (m) => {
  announce.value = `${MONTHS[m[0]!.getMonth()]} ${m[0]!.getFullYear()} – ${MONTHS[m[1]!.getMonth()]} ${m[1]!.getFullYear()}`
})

// Calendars glide to their new height
const calInner = ref<HTMLElement>()
const calHeight = ref<number>()
let ro: ResizeObserver | undefined
watch(calInner, (el) => {
  ro?.disconnect()
  if (!el) return
  ro = new ResizeObserver(() => (calHeight.value = el.offsetHeight))
  ro.observe(el)
})
onMounted(() => {
  document.addEventListener('pointerdown', onOutside)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onOutside)
  ro?.disconnect()
})

const dayLabel = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
const summary = computed(() => {
  if (pending.value && !hover.value) return { text: `${long(draftStart.value)} – pick an end`, n: 1 }
  return shown.value ? { text: formatRange(shown.value), n: days(shown.value) } : { text: '', n: 0 }
})
const MODES: { id: CompareMode, label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'previous', label: 'Previous period' },
  { id: 'year', label: 'Previous year' },
]
</script>

<template>
  <div ref="root" class="drpc relative inline-block text-[13px]/5">
    <button
      ref="trigger"
      type="button"
      class="drpc-trigger"
      aria-haspopup="dialog"
      :aria-expanded="open"
      :aria-controls="open ? `${uid}-panel` : undefined"
      @click="setOpen(!open)"
    >
      <span class="drpc-ico-box"><UIcon name="i-lucide-calendar" mode="svg" class="drpc-ico drpc-ico--cal size-3.5" /></span>
      <span class="font-medium text-(--drpc-fg)">{{ formatRange(value) }}</span>
      <span class="drpc-ico-box drpc-chev" :class="open && 'rotate-180'"><UIcon name="i-lucide-chevron-down" mode="svg" class="drpc-ico size-[10.67px]" /></span>
    </button>

    <Transition name="drpc-pop">
      <div
        v-if="open"
        :id="`${uid}-panel`"
        ref="panel"
        role="dialog"
        aria-modal="false"
        :aria-label="`Choose a date range`"
        class="drpc-panel @container absolute top-full left-0 z-50 mt-1.5 overflow-hidden"
        @keydown="onPanelKey"
      >
        <span class="sr-only" aria-live="polite">{{ announce }}</span>
        <div class="flex @max-[600px]:flex-col">
          <!-- Presets -->
          <div
            class="drpc-presets w-[140px] shrink-0 p-1 @max-[600px]:w-auto @max-[600px]:p-2"
            role="listbox"
            aria-label="Presets"
          >
            <div class="flex flex-col gap-0.5 @max-[600px]:flex-row @max-[600px]:gap-1 @max-[600px]:overflow-x-auto @max-[600px]:[scrollbar-width:none]">
              <button
                v-for="p in presets"
                :key="p.id"
                type="button"
                role="option"
                :aria-selected="activePreset === p.id"
                class="drpc-preset"
                :class="activePreset === p.id && 'is-active'"
                @click="pickPreset(p)"
              >
                {{ p.label }}
              </button>
              <span role="option" :aria-selected="!activePreset" aria-disabled="true" class="drpc-preset drpc-custom cursor-default" :class="activePreset ? 'is-dim' : 'is-active'">Custom</span>
            </div>
          </div>

          <!-- Calendars -->
          <div class="relative min-w-0 flex-1 px-3 pt-2.5 pb-9 @max-[600px]:pb-2.5" @mouseleave="hover = null">
            <button type="button" class="drpc-nav left-3" aria-label="Previous month" @click="go(-1)">
              <UIcon name="i-lucide-chevron-left" mode="svg" class="drpc-ico size-4 -translate-x-[0.33px]" />
            </button>
            <button type="button" class="drpc-nav right-3" aria-label="Next month" @click="go(1)">
              <UIcon name="i-lucide-chevron-right" mode="svg" class="drpc-ico size-4 translate-x-[0.33px]" />
            </button>
            <!-- Compact: room for six weeks, so the footer stays put between months -->
            <div class="drpc-height relative @max-[600px]:min-h-[260px]" :style="calHeight ? { height: `${calHeight}px` } : undefined">
              <Transition :name="dir > 0 ? 'drpc-next' : 'drpc-prev'">
                <div :key="key(view)" ref="calInner" class="flex w-full justify-center gap-6 @max-[600px]:[&>*:first-child]:hidden">
                  <div v-for="m in months" :key="key(m)" class="w-56 min-w-0">
                    <div :id="`${uid}-m${key(m)}`" class="text-center text-[13px]/7 font-medium text-(--drpc-strong)">
                      {{ MONTHS[m.getMonth()] }} {{ m.getFullYear() }}
                    </div>
                    <table role="grid" :aria-labelledby="`${uid}-m${key(m)}`" class="-mb-0.5 mt-0.5 w-full table-fixed border-separate border-spacing-x-0 border-spacing-y-0.5">
                      <thead>
                        <tr>
                          <th v-for="w in weekdays" :key="w" scope="col" class="h-6 p-0 text-[10px]/6 font-medium tracking-[0.5px] text-(--drpc-subtle) uppercase" :abbr="w">
                            {{ w }}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr v-for="(week, wi) in grid(m)" :key="wi">
                          <td v-for="(d, ci) in week" :key="ci" class="p-0" :role="d ? 'gridcell' : undefined" :aria-selected="d ? inR(d, shown) : undefined">
                            <template v-if="d">
                              <div
                                class="drpc-cell"
                                :class="[
                                  band(d, ci, week)?.kind === 'main' && (pending ? 'drpc-band-preview' : 'drpc-band'),
                                  band(d, ci, week)?.kind === 'cmp' && 'drpc-band-cmp',
                                  band(d, ci, week)?.l && 'is-l',
                                  band(d, ci, week)?.r && 'is-r',
                                ]"
                              >
                                <button
                                  type="button"
                                  class="drpc-day"
                                  :class="[
                                    isEnd(d) && 'is-end',
                                    isCmpEnd(d) && 'is-cmp-end',
                                    same(d, todayDay) && 'is-today',
                                  ]"
                                  :data-day="key(d)"
                                  :tabindex="same(d, focusDay) ? 0 : -1"
                                  :disabled="disabled(d)"
                                  :aria-label="dayLabel(d)"
                                  :aria-current="same(d, todayDay) ? 'date' : undefined"
                                  :aria-pressed="isEnd(d)"
                                  @click="pick(d)"
                                  @mouseenter="pending && !disabled(d) && (hover = d)"
                                  @focus="focusDay = d"
                                  @keydown="onDayKey($event, d)"
                                >
                                  {{ d.getDate() }}
                                </button>
                              </div>
                            </template>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </Transition>
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div class="drpc-footer flex items-end gap-3 pt-2.5 pr-2.5 pb-2.5 pl-3.5 @max-[600px]:flex-col @max-[600px]:items-stretch @max-[600px]:pl-3">
          <div class="min-w-0 flex-1">
            <p class="m-0 flex items-baseline gap-2 truncate">
              <span class="font-medium text-(--drpc-strong)">{{ summary.text }}</span>
              <span class="text-xs text-(--drpc-subtle) tabular-nums">{{ summary.n }} {{ summary.n === 1 ? 'day' : 'days' }}</span>
            </p>
            <div v-if="compare" class="mt-2 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Compare">
              <span class="w-13 text-xs text-(--drpc-subtle)">Compare</span>
              <div class="flex flex-wrap gap-1">
                <button
                  v-for="o in MODES"
                  :key="o.id"
                  type="button"
                  role="radio"
                  :aria-checked="mode === o.id"
                  class="drpc-seg"
                  :class="mode === o.id && 'is-on'"
                  @click="mode = o.id"
                >
                  {{ o.label }}
                </button>
              </div>
            </div>
            <p v-if="compared" class="m-0 mt-2 flex items-center gap-1.5 text-xs text-(--drpc-subtle)">
              <span class="drpc-swatch" aria-hidden="true" />vs. {{ formatRange(compared) }}
            </p>
            <div v-else class="h-2" aria-hidden="true" />
          </div>
          <div class="flex shrink-0 justify-end gap-2">
            <button type="button" class="drpc-btn drpc-cancel" @click="setOpen(false)">
              Cancel
            </button>
            <button type="button" class="drpc-btn drpc-apply" :disabled="pending" @click="apply">
              Apply
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style>
/* Own greys and shadows, measured from the original */
.drpc {
  --drpc-surface: #fff;
  --drpc-fg: rgb(0 0 0 / 0.88);
  --drpc-strong: #000;
  --drpc-muted: rgb(0 0 0 / 0.61);
  --drpc-subtle: rgb(0 0 0 / 0.45);
  --drpc-icon: rgb(0 0 0 / 0.447);
  --drpc-faint: rgb(0 0 0 / 0.27);
  --drpc-fill: rgb(0 0 0 / 0.06);
  --drpc-line: rgb(0 0 0 / 0.06);
  --drpc-ink: rgb(0 0 0 / 0.88);
  --drpc-on-ink: #fcfcfc;
  --drpc-today: #0070d6;
  --drpc-today-on-ink: #4fb0fe;
  --drpc-cmp: rgb(0 96 226 / 0.08);
  --drpc-cmp-line: rgb(0 96 226 / 0.4);
  --drpc-raised: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --drpc-float: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.16), 0 1px 2px rgb(0 0 0 / 0.05);
  color: var(--drpc-fg);
}
.dark .drpc {
  --drpc-surface: #1c1c1e;
  --drpc-fg: rgb(255 255 255 / 0.9);
  --drpc-strong: #fff;
  --drpc-muted: rgb(255 255 255 / 0.62);
  --drpc-subtle: rgb(255 255 255 / 0.46);
  --drpc-icon: rgb(255 255 255 / 0.5);
  --drpc-faint: rgb(255 255 255 / 0.3);
  --drpc-fill: rgb(255 255 255 / 0.08);
  --drpc-line: rgb(255 255 255 / 0.08);
  --drpc-ink: rgb(255 255 255 / 0.9);
  --drpc-on-ink: #111113;
  --drpc-today-on-ink: #0070d6;
  --drpc-cmp: rgb(77 141 255 / 0.14);
  --drpc-cmp-line: rgb(77 141 255 / 0.55);
  --drpc-raised: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --drpc-float: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 12px 28px -10px rgb(0 0 0 / 0.6), 0 1px 2px rgb(0 0 0 / 0.4);
}
.drpc-trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 200px;
  height: 32px;
  padding: 0 8px;
  border-radius: 8px;
  background: var(--drpc-surface);
  color: var(--drpc-icon);
  box-shadow: var(--drpc-raised);
  transition: background-color 150ms;
}
.drpc-trigger:hover { background: color-mix(in oklab, var(--drpc-surface), var(--drpc-strong) 3%); }
.drpc-trigger:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.drpc-panel {
  width: var(--ui-drpc-panel-width, min(652px, calc(100vw - 32px)));
  border-radius: 10px;
  background: var(--drpc-surface);
  box-shadow: var(--drpc-float);
  transform-origin: top left;
}
.drpc-presets { border-right: 1px solid var(--drpc-line); }
.drpc-footer { border-top: 1px solid var(--drpc-line); }
@container (max-width: 600px) {
  .drpc-presets { border-right: 0; border-bottom: 1px solid var(--drpc-line); }
  .drpc-preset { height: auto; padding: 4px 10px; box-shadow: inset 0 0 0 0.5px var(--drpc-line); }
  .drpc-custom { display: none; }
}
.drpc-ico-box { display: grid; place-items: center; width: 16px; height: 16px; flex-shrink: 0; }
/* The original strokes 1.65 at 16px; the smaller trigger glyphs scale it up to keep the same line weight */
.drpc-ico { --icon-stroke: 1.65; }
.drpc-ico--cal { --icon-stroke: 1.9; }
.drpc-chev .drpc-ico { --icon-stroke: 2.48; }
.drpc-chev { transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1); }
.drpc-preset {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  color: var(--drpc-muted);
  text-align: left;
  white-space: nowrap;
  transition: background-color 150ms, color 150ms;
}
button.drpc-preset:hover { color: var(--drpc-fg); background: color-mix(in oklab, var(--drpc-fill) 60%, transparent); }
.drpc-preset.is-dim { color: var(--drpc-faint); }
.drpc-preset.is-active { background: var(--drpc-fill); color: var(--drpc-fg); }
.drpc-preset:focus-visible,
.drpc-nav:focus-visible,
.drpc-seg:focus-visible,
.drpc-btn:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.drpc-nav {
  position: absolute;
  top: 10px;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--drpc-icon);
  transition: background-color 150ms, color 150ms;
}
.drpc-nav:hover { background: var(--drpc-fill); color: var(--drpc-fg); }
.drpc-cell { position: relative; display: flex; align-items: center; justify-content: center; height: 32px; }
.drpc-cell::before { content: ''; position: absolute; inset: 2px 0; }
.drpc-cell.is-l::before { left: 2px; border-top-left-radius: 6px; border-bottom-left-radius: 6px; }
.drpc-cell.is-r::before { right: 2px; border-top-right-radius: 6px; border-bottom-right-radius: 6px; }
.drpc-band::before { background: var(--drpc-fill); }
.drpc-band-preview::before { background: color-mix(in oklab, var(--drpc-fill) 70%, transparent); }
.drpc-band-cmp::before { background: var(--drpc-cmp); }
.drpc-swatch { width: 14px; height: 8px; border-radius: 3px; background: var(--drpc-cmp); box-shadow: inset 0 0 0 0.5px var(--drpc-cmp-line); }
.drpc-day {
  position: relative;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: var(--drpc-fg);
  cursor: pointer;
  transition: background-color 120ms, color 120ms;
}
.drpc-day:hover:not(:disabled):not(.is-end) { background: var(--drpc-fill); }
.drpc-day:disabled { color: var(--drpc-faint); cursor: default; }
.drpc-day.is-today:not(.is-end) { color: var(--drpc-today); }
.drpc-day.is-today::after {
  content: '';
  position: absolute;
  bottom: 3px;
  left: 50%;
  width: 4px;
  height: 4px;
  margin-left: -2px;
  border-radius: 9999px;
  background: var(--drpc-today);
}
.drpc-day.is-end::after { background: var(--drpc-today-on-ink); }
.drpc-day.is-end { background: var(--drpc-ink); color: var(--drpc-on-ink); font-weight: 500; transition: none; animation: drpc-pick 380ms cubic-bezier(0.22, 1, 0.36, 1); }
@keyframes drpc-pick {
  0% { transform: scale(0.9); }
  50% { transform: scale(1.05); }
  100% { transform: scale(1); }
}
.drpc-day.is-cmp-end { box-shadow: inset 0 0 0 0.5px var(--drpc-cmp-line); }
.drpc-day:focus-visible { outline: 2px solid var(--color-blue-500); outline-offset: 0; }
.drpc-seg {
  height: 28px;
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  color: var(--drpc-muted);
  box-shadow: inset 0 0 0 0.5px var(--drpc-line);
  transition: background-color 150ms, color 150ms;
}
.drpc-seg:hover { color: var(--drpc-fg); }
.drpc-seg.is-on { background: var(--drpc-fill); color: var(--drpc-fg); }
.drpc-btn {
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  transition: background-color 150ms, opacity 150ms, transform 150ms;
}
.drpc-cancel { background: var(--drpc-surface); color: var(--drpc-strong); box-shadow: var(--drpc-raised); }
.drpc-cancel:hover { background: color-mix(in oklab, var(--drpc-surface), var(--drpc-strong) 4%); }
.drpc-apply { background: var(--drpc-ink); color: var(--drpc-on-ink); }
.drpc-apply:hover:not(:disabled) { opacity: 0.9; }
.drpc-apply:disabled { opacity: 0.3; }
.drpc-btn:active:not(:disabled) { transform: scale(0.97); }
.drpc-btn:disabled { cursor: default; }
.drpc-height { transition: height 260ms cubic-bezier(0.22, 1, 0.36, 1); }
.drpc-pop-enter-active { transition: opacity 160ms, transform 180ms cubic-bezier(0.22, 1, 0.36, 1); }
.drpc-pop-leave-active { transition: opacity 120ms, transform 120ms; }
.drpc-pop-enter-from,
.drpc-pop-leave-to { opacity: 0; transform: scale(0.97) translateY(-4px); }
.drpc-next-enter-active, .drpc-next-leave-active,
.drpc-prev-enter-active, .drpc-prev-leave-active { transition: opacity 220ms, transform 260ms cubic-bezier(0.22, 1, 0.36, 1); }
.drpc-next-leave-active, .drpc-prev-leave-active { position: absolute; top: 0; left: 0; }
.drpc-next-enter-from, .drpc-prev-leave-to { opacity: 0; transform: translateX(24px); }
.drpc-next-leave-to, .drpc-prev-enter-from { opacity: 0; transform: translateX(-24px); }
@media (pointer: coarse) {
  .drpc-cell { height: 38px; }
  .drpc-day { width: 34px; height: 34px; }
  .drpc-btn, .drpc-seg, .drpc-preset { height: 2.25rem; }
}
@media (prefers-reduced-motion: reduce) {
  .drpc-day.is-end { animation: none; }
  .drpc-chev, .drpc-height, .drpc-pop-enter-active, .drpc-pop-leave-active,
  .drpc-next-enter-active, .drpc-next-leave-active, .drpc-prev-enter-active, .drpc-prev-leave-active { transition: none; }
}
</style>
