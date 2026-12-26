<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import CalendarCard from './CalendarCard.vue'
import CalendarMini from './CalendarMini.vue'
import {
  type CalendarEvent,
  type CalendarView,
  MONTHS,
  WEEKDAYS,
  addDays,
  addMonths,
  clock,
  dayKey,
  hourLabel,
  initials,
  layout,
  minutes,
  monthGrid,
  parseDay,
  placeAll,
  span,
  weekStart,
} from './calendar'

export interface CalendarProps {
  events: CalendarEvent[]
  /** The day shown (YYYY-MM-DD), for v-model:date – today when left out */
  date?: string
  /** The view shown, for v-model:view – the week when left out */
  view?: CalendarView
  /** The whole week or Monday to Friday */
  days?: 5 | 7
  startHour?: number
  endHour?: number
  /** Where the line for now is, YYYY-MM-DD or YYYY-MM-DDTHH:mm – the real now when left out */
  today?: string
  /** Makes titles buttons in the week view too */
  onEventClick?: (event: CalendarEvent) => void
  /** The bar with the range, the views, ‹ › and Today */
  bar?: boolean
  /** Height in px of the week and day views; month and year grow to fit */
  height?: number
  /** Week view for a full page: day-view cards (13px titles, times on short meetings, full join labels) and a 30px day header with plain ‹ › */
  detailed?: boolean
}

const props = withDefaults(defineProps<CalendarProps>(), {
  date: undefined,
  view: undefined,
  days: 7,
  startHour: 8,
  endHour: 18,
  today: undefined,
  bar: true,
  height: 644,
})
const emit = defineEmits<{ 'update:date': [date: string], 'update:view': [view: CalendarView] }>()

const HOUR = 120
const VIEWS: CalendarView[] = ['day', 'week', 'month', 'year']

// "Now" – fixed when given, otherwise ticks on the client
const realNow = ref<Date | null>(null)
let tick: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  realNow.value = new Date()
  tick = setInterval(() => (realNow.value = new Date()), 60_000)
})
onBeforeUnmount(() => clearInterval(tick))
const todayKey = computed(() => props.today?.slice(0, 10) ?? (realNow.value ? dayKey(realNow.value) : ''))
const nowMin = computed(() => {
  if (props.today) return props.today.length > 10 ? minutes(props.today) : null
  return realNow.value ? realNow.value.getHours() * 60 + realNow.value.getMinutes() : null
})

const dateState = ref<string>(props.date ?? props.today?.slice(0, 10) ?? '')
const viewState = ref<CalendarView>(props.view ?? 'week')
const cur = computed(() => props.date ?? (dateState.value || todayKey.value || dayKey(new Date(2026, 0, 1))))
const view = computed(() => props.view ?? viewState.value)
const curDate = computed(() => parseDay(cur.value))

const dir = ref<1 | -1>(1)
function setDate(k: string) {
  dir.value = k >= cur.value ? 1 : -1
  dateState.value = k
  emit('update:date', k)
}
function setView(v: CalendarView) {
  viewState.value = v
  emit('update:view', v)
}
function step(n: 1 | -1) {
  const d = curDate.value
  const next = view.value === 'day' ? addDays(d, n) : view.value === 'week' ? addDays(d, 7 * n) : view.value === 'month' ? addMonths(d, n) : addMonths(d, 12 * n)
  setDate(dayKey(next))
}
function openDay(k: string) {
  setDate(k)
  setView('day')
}

const placed = computed(() => placeAll(props.events))
const count = (k: string) => placed.value.get(k)?.length ?? 0

// Ranges
const weekDays = computed(() => {
  const s = weekStart(curDate.value)
  return Array.from({ length: props.days }, (_, i) => addDays(s, i))
})
const gridDays = computed(() => (view.value === 'day' ? [curDate.value] : weekDays.value))
const title = computed(() => {
  const d = curDate.value
  if (view.value === 'day') return `${WEEKDAYS[(d.getDay() + 6) % 7]}, ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
  if (view.value === 'month') return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
  if (view.value === 'year') return String(d.getFullYear())
  const a = weekDays.value[0]!
  const b = weekDays.value.at(-1)!
  const mon = (x: Date) => MONTHS[x.getMonth()]!.slice(0, 3)
  if (a.getFullYear() !== b.getFullYear()) return `${mon(a)} ${a.getDate()}, ${a.getFullYear()} – ${mon(b)} ${b.getDate()}, ${b.getFullYear()}`
  return a.getMonth() === b.getMonth() ? `${mon(a)} ${a.getDate()} – ${b.getDate()}, ${b.getFullYear()}` : `${mon(a)} ${a.getDate()} – ${mon(b)} ${b.getDate()}, ${b.getFullYear()}`
})
const onToday = computed(() => cur.value === todayKey.value)
const rangeKey = computed(() => `${view.value}:${view.value === 'week' ? dayKey(weekDays.value[0]!) : view.value === 'month' ? cur.value.slice(0, 7) : view.value === 'year' ? cur.value.slice(0, 4) : cur.value}`)
// A new range: a new date slides in from its side; a new view on the same date replays the meetings' entrance
const slide = ref(false)
watch([rangeKey, cur], ([k, c], [pk, pc]) => {
  if (k !== pk) slide.value = c !== pc
})
const slideClass = computed(() => (slide.value ? (dir.value > 0 ? 'cal-from-right' : 'cal-from-left') : undefined))

// Time grid
const hours = computed(() => Array.from({ length: props.endHour - props.startHour }, (_, i) => props.startHour + i))
const gridH = computed(() => hours.value.length * HOUR)
const startMin = computed(() => props.startHour * 60)
const endMin = computed(() => props.endHour * 60)
function cards(k: string) {
  const list = (placed.value.get(k) ?? [])
    .map(p => ({ ...p, from: Math.max(p.from, startMin.value), to: Math.min(p.to, endMin.value) }))
    .filter(p => p.to > p.from)
  return layout(list)
}
const isCompact = (from: number, to: number) => to - from <= 30
function cardStyle(c: { p: { from: number, to: number }, i: number, n: number }) {
  const compact = isCompact(c.p.from, c.p.to)
  const top = ((c.p.from - startMin.value) / 60) * HOUR + (compact ? 3 : 6)
  const h = compact ? 28 : ((c.p.to - c.p.from) / 60) * HOUR - 12
  const base = { top: `${top}px`, height: `${Math.max(20, h)}px`, zIndex: String(1 + c.i) }
  if (c.n === 2) return { ...base, left: c.i ? 'calc(50% + 1px)' : '6px', right: c.i ? '6px' : 'calc(50% + 1px)' }
  if (c.n > 2) return { ...base, left: `${6 + c.i * 16}px`, right: '6px' }
  return { ...base, left: '6px', right: '6px' }
}
const nowTop = computed(() => (nowMin.value == null || nowMin.value < startMin.value || nowMin.value > endMin.value ? null : ((nowMin.value - startMin.value) / 60) * HOUR))

// Day view: the picked meeting in the side panel
const picked = ref<string | null>(null)
const dayEvents = computed(() => placed.value.get(cur.value) ?? [])
const pickedEvent = computed(() => {
  const list = dayEvents.value
  const hit = list.find(p => p.ev.id === picked.value)
  if (hit) return hit
  const n = cur.value === todayKey.value ? nowMin.value ?? 0 : 0
  return list.find(p => p.to > n) ?? list[0]
})
watch(cur, () => (picked.value = null))
const miniMonth = ref<{ y: number, m: number }>({ y: 0, m: 0 })
watch(curDate, d => (miniMonth.value = { y: d.getFullYear(), m: d.getMonth() }), { immediate: true })
function miniStep(n: number) {
  const d = new Date(miniMonth.value.y, miniMonth.value.m + n, 1)
  miniMonth.value = { y: d.getFullYear(), m: d.getMonth() }
}

// Scroll the hours to the first meeting of the range
const scroller = ref<HTMLElement>()
function scrollToFirst() {
  const el = scroller.value
  if (!el) return
  let first = Infinity
  for (const d of gridDays.value) for (const p of placed.value.get(dayKey(d)) ?? []) first = Math.min(first, p.from)
  const h = first === Infinity ? props.startHour : Math.max(props.startHour, Math.floor(first / 60))
  el.scrollTop = Math.max(0, (h - props.startHour) * HOUR - 16.5)
}
onMounted(() => nextTick(scrollToFirst))
watch([rangeKey], () => nextTick(scrollToFirst))

// Month view
const monthDays = computed(() => monthGrid(curDate.value.getFullYear(), curDate.value.getMonth()).filter(d => props.days === 7 || (d.getDay() + 6) % 7 < 5))
const MAX_ROWS = 4

// Views radio group – arrows move and pick
function onViewsKey(e: KeyboardEvent) {
  const i = VIEWS.indexOf(view.value)
  const n = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? i - 1 : null
  if (n == null) return
  e.preventDefault()
  const v = VIEWS[(n + VIEWS.length) % VIEWS.length]!
  setView(v)
  nextTick(() => (e.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>(`[data-view="${v}"]`)?.focus())
}

const isWeekend = (d: Date) => (d.getDay() + 6) % 7 >= 5
const dayName = (d: Date) => WEEKDAYS[(d.getDay() + 6) % 7]!.slice(0, 3)
const pad2 = (n: number) => String(n).padStart(2, '0')
</script>

<template>
  <div class="cal @container flex w-full min-w-0 flex-col overflow-hidden bg-default text-default tabular-nums" :style="{ height: view === 'week' || view === 'day' ? `${height}px` : undefined }">
    <!-- Bar -->
    <div v-if="bar" class="flex h-11 shrink-0 items-center gap-2 pr-2 pl-4">
      <h2 class="m-0 min-w-0 flex-1 truncate text-[13px]/5 font-medium text-highlighted" aria-live="polite">
        {{ title }}
      </h2>
      <div class="flex shrink-0 rounded-[9px] bg-elevated p-0.5" role="radiogroup" aria-label="View" @keydown="onViewsKey">
        <button
          v-for="v in VIEWS"
          :key="v"
          type="button"
          role="radio"
          :data-view="v"
          :aria-checked="view === v"
          :tabindex="view === v ? 0 : -1"
          class="cal-seg"
          :class="view === v && 'cal-seg-on'"
          @click="setView(v)"
        >
          {{ v[0]!.toUpperCase() + v.slice(1) }}
        </button>
      </div>
      <div class="flex shrink-0 items-center gap-1">
        <button type="button" class="cal-nav w-7" :aria-label="`Previous ${view}`" @click="step(-1)">
          <UIcon name="i-lucide-chevron-left" class="size-[18px]" />
        </button>
        <button type="button" class="cal-nav px-2.5" :disabled="onToday" @click="todayKey && setDate(todayKey)">
          Today
        </button>
        <button type="button" class="cal-nav w-7" :aria-label="`Next ${view}`" @click="step(1)">
          <UIcon name="i-lucide-chevron-right" class="size-[18px]" />
        </button>
      </div>
    </div>

    <div class="relative min-h-0 flex-1 overflow-hidden">
      <!-- Week and day -->
      <div v-if="view === 'week' || view === 'day'" :key="rangeKey" class="absolute inset-0 flex" :class="slideClass">
        <div ref="scroller" class="cal-scroll relative min-w-0 flex-1 overflow-auto overscroll-contain">
          <div class="relative" :style="{ minWidth: view === 'week' ? `calc(var(--cal-gutter) + ${gridDays.length * 124}px)` : undefined }">
            <div v-if="view === 'week'" class="sticky top-0 z-20 flex border-b border-default bg-default" :class="detailed ? 'h-[30px]' : 'h-9'">
              <div class="sticky left-0 z-10 w-(--cal-gutter) shrink-0 bg-default">
                <div v-if="!bar" class="flex h-full items-center gap-0.5" :class="detailed ? 'pl-[15px]' : 'pl-2'">
                  <button type="button" :class="detailed ? 'cal-icon cal-corner' : 'cal-nav w-7'" aria-label="Previous week" @click="step(-1)">
                    <UIcon name="i-lucide-chevron-left" :class="detailed ? 'size-4' : 'size-[18px]'" />
                  </button>
                  <button type="button" :class="detailed ? 'cal-icon cal-corner' : 'cal-nav w-7'" aria-label="Next week" @click="step(1)">
                    <UIcon name="i-lucide-chevron-right" :class="detailed ? 'size-4' : 'size-[18px]'" />
                  </button>
                </div>
              </div>
              <button
                v-for="d in gridDays"
                :key="dayKey(d)"
                type="button"
                class="cal-dayhead flex min-w-0 flex-1 items-center justify-center gap-1 overflow-hidden text-xs whitespace-nowrap tabular-nums"
                :class="dayKey(d) === todayKey ? 'text-highlighted' : isWeekend(d) ? 'cal-faint' : 'text-dimmed'"
                :aria-label="`${WEEKDAYS[(d.getDay() + 6) % 7]}, ${MONTHS[d.getMonth()]} ${d.getDate()}, ${count(dayKey(d))} meetings`"
                @click="openDay(dayKey(d))"
              >
                <span>{{ pad2(d.getDate()) }}</span>{{ dayName(d) }}
              </button>
            </div>

            <div class="grid" :style="{ height: `${gridH}px`, gridTemplateColumns: `var(--cal-gutter) repeat(${gridDays.length}, minmax(0, 1fr))` }">
              <div class="sticky left-0 z-10 w-(--cal-gutter) shrink-0 border-r border-default bg-default" aria-hidden="true">
                <div class="relative h-full">
                  <template v-for="(h, i) in hours" :key="h">
                    <span v-if="i" class="cal-hour absolute -translate-y-1/2 whitespace-nowrap text-dimmed tabular-nums" :style="{ top: `${i * HOUR}px` }">{{ hourLabel(h) }}</span>
                  </template>
                </div>
              </div>
              <div
                v-for="(d, di) in gridDays"
                :key="dayKey(d)"
                class="relative min-w-0"
                :class="[di > 0 && 'border-l border-default', view === 'week' && isWeekend(d) && 'bg-muted']"
              >
                <div class="absolute inset-x-0 top-0" :style="{ height: `${gridH}px` }">
                  <template v-for="(h, i) in hours" :key="h">
                    <span v-if="i" class="absolute inset-x-0 border-t border-default" :style="{ top: `${i * HOUR}px` }" aria-hidden="true" />
                  </template>
                  <CalendarCard
                    v-for="(c, ci) in cards(dayKey(d))"
                    :key="c.p.ev.id"
                    :p="c.p"
                    :compact="isCompact(c.p.from, c.p.to)"
                    :wide="view === 'day' || detailed"
                    :selected="view === 'day' && pickedEvent?.ev.id === c.p.ev.id"
                    :pickable="view === 'day'"
                    :title-button="view === 'week' && !!onEventClick"
                    :class="!slide && 'cal-in'"
                    :style="{ ...cardStyle(c), animationDelay: `${(di + ci) * 30}ms` }"
                    @pick="picked = c.p.ev.id; onEventClick?.(c.p.ev)"
                    @title="onEventClick?.(c.p.ev)"
                  />
                  <div v-if="dayKey(d) === todayKey && nowTop != null" class="cal-now pointer-events-none absolute inset-x-0 z-30" :style="{ top: `${nowTop}px` }" aria-hidden="true">
                    <span class="absolute -top-[3.75px] -left-[3px] size-1.5 rounded-full" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Side panel -->
        <aside v-if="view === 'day'" class="w-[264px] shrink-0 overflow-y-auto border-l border-default px-4 pt-1 pb-4 @max-[660px]:hidden" aria-label="Day details">
          <div class="mb-1 flex h-7 items-center justify-between">
            <span class="text-[13px]/5 font-medium text-highlighted">{{ MONTHS[miniMonth.m] }} {{ miniMonth.y }}</span>
            <span class="flex gap-0.5">
              <button type="button" class="cal-icon" aria-label="Previous month" @click="miniStep(-1)"><UIcon name="i-lucide-chevron-left" class="size-4" /></button>
              <button type="button" class="cal-icon" aria-label="Next month" @click="miniStep(1)"><UIcon name="i-lucide-chevron-right" class="size-4" /></button>
            </span>
          </div>
          <CalendarMini class="gap-y-0.5" :year="miniMonth.y" :month="miniMonth.m" :today="todayKey" :selected="cur" :count="count" @pick="setDate" />

          <div v-if="pickedEvent" :key="pickedEvent.ev.id" class="cal-panel cal-fade relative mt-4 rounded-[10px] p-3 pl-[19px]" :class="`cal-t-${pickedEvent.ev.tone ?? 'blue'}`">
            <span class="cal-bar" aria-hidden="true" />
            <p class="m-0 text-[13px]/[18px] font-medium text-highlighted" dir="auto">
              {{ pickedEvent.ev.title }}
            </p>
            <p class="m-0 mt-0.5 text-xs/[18px] text-muted">
              {{ dayName(curDate) }}, {{ MONTHS[curDate.getMonth()]!.slice(0, 3) }} {{ curDate.getDate() }} · {{ span(pickedEvent.from, pickedEvent.to) }}
            </p>
            <ul v-if="pickedEvent.ev.people?.length" class="m-0 mt-3 grid list-none gap-1.5 p-0">
              <li v-for="x in pickedEvent.ev.people" :key="x.name" class="flex min-w-0 items-center gap-2 text-xs/[18px] text-highlighted">
                <img v-if="x.avatar" :src="x.avatar" alt="" class="size-[22px] shrink-0 rounded-full object-cover">
                <span v-else class="cal-ini grid size-[22px] shrink-0 place-items-center rounded-full text-[9px] font-semibold">{{ initials(x.name) }}</span>
                <bdi class="truncate">{{ x.name }}</bdi>
              </li>
            </ul>
            <a v-if="pickedEvent.ev.link" :href="pickedEvent.ev.link.href" target="_blank" rel="noopener" class="cal-joinbtn mt-3.5 flex h-7 items-center justify-center gap-1.5 rounded-lg bg-default px-2.5 text-xs font-medium text-highlighted ring ring-default">
              <UIcon v-if="!pickedEvent.ev.link.icon || typeof pickedEvent.ev.link.icon === 'string'" :name="(pickedEvent.ev.link.icon as string) || 'i-lucide-video'" class="size-3.5" />
              <component :is="pickedEvent.ev.link.icon" v-else class="size-3.5" />
              <span class="truncate">{{ pickedEvent.ev.link.label ?? 'Join' }}</span>
            </a>
          </div>
          <p v-else class="m-0 mt-4 text-[13px] text-dimmed">
            No meetings this day
          </p>
        </aside>
      </div>

      <!-- Month -->
      <div v-else-if="view === 'month'" :key="rangeKey" class="flex flex-col" :class="slideClass">
        <div class="grid shrink-0 border-b border-default" :style="{ gridTemplateColumns: `repeat(${days}, minmax(0, 1fr))` }" aria-hidden="true">
          <span v-for="d in monthDays.slice(0, days)" :key="dayKey(d)" class="truncate py-[9.5px] pr-2.5 pl-2.5 text-right text-xs" :class="isWeekend(d) ? 'cal-faint' : 'text-dimmed'">{{ dayName(d) }}</span>
        </div>
        <div class="grid auto-rows-[120px]" :style="{ gridTemplateColumns: `repeat(${days}, minmax(0, 1fr))` }">
          <div
            v-for="(d, i) in monthDays"
            :key="dayKey(d)"
            class="flex min-w-0 flex-col border-default p-1.5"
            :class="[i % days !== 0 && 'border-l', i >= days && 'border-t', isWeekend(d) && 'bg-muted', d.getMonth() !== curDate.getMonth() && 'cal-out']"
          >
            <button
              type="button"
              class="cal-mnum self-end rounded-md px-1 text-xs/5 tabular-nums"
              :class="dayKey(d) === todayKey ? 'cal-today-txt font-semibold' : 'cal-strong'"
              :aria-label="`${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}, ${count(dayKey(d))} meetings`"
              @click="openDay(dayKey(d))"
            >
              {{ d.getDate() === 1 ? `${MONTHS[d.getMonth()]!.slice(0, 3)} 1` : d.getDate() }}
            </button>
            <ul class="m-0 mt-0.5 grid list-none gap-0.5 p-0">
              <li
                v-for="(p, pi) in (placed.get(dayKey(d)) ?? []).slice(0, (placed.get(dayKey(d))?.length ?? 0) > MAX_ROWS ? MAX_ROWS - 1 : MAX_ROWS)"
                :key="p.ev.id"
                class="flex h-[18px] min-w-0 items-center gap-1.5 pr-0.5 pl-1 text-[11px]"
                :class="`cal-t-${p.ev.tone ?? 'blue'}`"
              >
                <span class="cal-mbar h-[11px] w-[3px] shrink-0 rounded-[2px]" aria-hidden="true" />
                <span class="cal-strong min-w-0 flex-1 truncate" dir="auto">{{ p.ev.title }}</span>
                <span class="shrink-0 text-dimmed tabular-nums @max-[750px]:hidden">{{ clock(p.from) }}</span>
              </li>
              <li v-if="(placed.get(dayKey(d))?.length ?? 0) > MAX_ROWS" class="pl-[13px] text-[11px]/4 text-dimmed">
                {{ (placed.get(dayKey(d))?.length ?? 0) - MAX_ROWS + 1 }} more
              </li>
            </ul>
          </div>
        </div>
      </div>

      <!-- Year -->
      <div v-else :key="rangeKey" class="px-5 pt-3 pb-6" :class="slideClass">
        <div class="grid grid-cols-4 gap-x-7 gap-y-6 @max-[750px]:grid-cols-2">
          <section v-for="(m, mi) in MONTHS" :key="m" class="min-w-0">
            <button
              type="button"
              class="cal-mnum mb-1.5 ml-1.5 block rounded-md px-1 text-[13px]/[22px] font-medium"
              :class="curDate.getFullYear() === Number(todayKey.slice(0, 4)) && mi === Number(todayKey.slice(5, 7)) - 1 ? 'cal-today-soft' : 'text-highlighted'"
              @click="setDate(`${curDate.getFullYear()}-${pad2(mi + 1)}-01`); setView('month')"
            >
              {{ m }}
            </button>
            <CalendarMini class="gap-y-0.5" :year="curDate.getFullYear()" :month="mi" :today="todayKey" :count="count" dots @pick="openDay" />
          </section>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.cal-scroll { --cal-gutter: 80px; }
.cal-hour { left: 16px; font-size: 12px; line-height: 16px; }
@container (max-width: 520px) {
  .cal-scroll { --cal-gutter: 64px; }
  .cal-hour { left: 10px; font-size: 11px; }
}
/* Neutrals as white or black alpha over the card, scoped to the calendar */
.cal {
  --ui-bg: #fff;
  --ui-bg-muted: rgb(0 0 0 / 0.02);
  --ui-bg-elevated: rgb(0 0 0 / 0.05);
  --ui-text-muted: rgb(0 0 0 / 0.61);
  --ui-text-dimmed: rgb(0 0 0 / 0.45);
  --ui-border: rgb(0 0 0 / 0.07);
  --cal-faint: rgb(0 0 0 / 0.27);
  --cal-strong: rgb(0 0 0 / 0.88);
  --cal-raise: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.06);
  --cal-nav-hover: color-mix(in srgb, var(--ui-bg), #000 4%);
  --cal-corner-hover: rgb(0 0 0 / 0.03);
  --ui-cal-now: #f0529c;
  --ui-cal-today: #f0529c;
  border-radius: 14px;
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
}
.dark .cal {
  --ui-bg: #1c1c1e;
  --ui-bg-muted: rgb(255 255 255 / 0.02);
  --ui-bg-elevated: rgb(255 255 255 / 0.07);
  --ui-text-muted: rgb(255 255 255 / 0.62);
  --ui-text-dimmed: rgb(255 255 255 / 0.45);
  --ui-border: rgb(255 255 255 / 0.08);
  --cal-faint: rgb(255 255 255 / 0.28);
  --cal-strong: rgb(255 255 255 / 0.9);
  --cal-raise: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 1px 2px rgb(0 0 0 / 0.4);
  --cal-nav-hover: color-mix(in srgb, var(--ui-bg), #fff 4%);
  --cal-corner-hover: rgb(255 255 255 / 0.05);
  --ui-cal-now: #f799c8;
  --ui-cal-today: #f799c8;
  box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
}
.cal-faint { color: var(--cal-faint); }
.cal-strong { color: var(--cal-strong); }
.cal-scroll { scrollbar-width: thin; }

/* Per tone: tint laid over the card, bar and text colour */
.cal-t-blue { --c-tint: rgb(1 144 254 / 0.1); --c-bar: #0190fe; --c-fg: #0062c4; }
.cal-t-violet { --c-tint: rgb(124 92 240 / 0.11); --c-bar: #7c5cf0; --c-fg: #5a3dcc; }
.cal-t-teal { --c-tint: rgb(19 179 160 / 0.11); --c-bar: #13b3a0; --c-fg: #0b7a6d; }
.cal-t-red { --c-tint: rgb(229 62 88 / 0.1); --c-bar: #e53e58; --c-fg: #b32640; }
.cal-t-orange { --c-tint: rgb(242 115 36 / 0.11); --c-bar: #f07324; --c-fg: #b4500f; }
.cal-t-gray { --c-tint: rgb(0 0 0 / 0.043); --c-bar: rgb(0 0 0 / 0.35); --c-fg: rgb(0 0 0 / 0.6); }
.dark .cal-t-blue { --c-tint: rgb(1 120 230 / 0.26); --c-bar: #3ba6ff; --c-fg: #6cbcff; }
.dark .cal-t-violet { --c-tint: rgb(124 92 240 / 0.28); --c-bar: #a58bff; --c-fg: #bba6ff; }
.dark .cal-t-teal { --c-tint: rgb(16 150 134 / 0.28); --c-bar: #2ccbb7; --c-fg: #5edccc; }
.dark .cal-t-red { --c-tint: rgb(214 40 70 / 0.28); --c-bar: #ff5a74; --c-fg: #ff8496; }
.dark .cal-t-orange { --c-tint: rgb(214 72 18 / 0.3); --c-bar: #ff7a30; --c-fg: #ff9a5c; }
.dark .cal-t-gray { --c-tint: rgb(255 255 255 / 0.07); --c-bar: rgb(255 255 255 / 0.4); --c-fg: rgb(255 255 255 / 0.7); }
.cal-t-blue, .cal-t-violet, .cal-t-teal, .cal-t-red, .cal-t-orange, .cal-t-gray {
  --c-bg: linear-gradient(var(--c-tint), var(--c-tint)), var(--ui-bg);
  --c-sel: linear-gradient(color-mix(in srgb, var(--c-tint), var(--c-bar) 14%), color-mix(in srgb, var(--c-tint), var(--c-bar) 14%)), var(--ui-bg);
  --c-hover: linear-gradient(color-mix(in srgb, var(--c-tint), var(--c-bar) 7%), color-mix(in srgb, var(--c-tint), var(--c-bar) 7%)), var(--ui-bg);
}

.cal-card { border-radius: 8px; background: var(--c-bg); transition: background 160ms, box-shadow 160ms; }
.cal-card:hover { z-index: 40 !important; }
.cal-card.cal-selected { background: var(--c-sel); }
.cal-card[role='button']:hover:not(.cal-selected) { background: var(--c-hover); }
.cal-card.cal-compact { background: linear-gradient(color-mix(in srgb, var(--c-tint) 60%, transparent), color-mix(in srgb, var(--c-tint) 60%, transparent)), var(--ui-bg); }
.cal-card.cal-compact.cal-selected { background: var(--c-sel); }
.cal-card:focus-visible, .cal-card :focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.cal-bar { position: absolute; left: 6px; top: 6px; bottom: 6px; width: 3px; border-radius: 2px; background: var(--c-bar); }
.cal-compact { outline: 1px dashed color-mix(in srgb, var(--c-bar) 70%, transparent); color: var(--c-fg); }
.cal-av { width: 22px; height: 22px; flex-shrink: 0; border-radius: 9999px; background: var(--ui-bg); box-shadow: 0 0 0 1.5px var(--ui-bg); }
.cal-ini { display: grid; place-items: center; font-size: 9px; font-weight: 600; line-height: 1; background: color-mix(in srgb, var(--c-bar) 16%, var(--ui-bg)); color: var(--c-fg); }
.cal-join { color: var(--c-fg); }
.cal-join:hover { text-decoration: underline; text-underline-offset: 2px; }
.cal-title-btn { cursor: pointer; }
.cal-title-btn:hover { text-decoration: underline; text-underline-offset: 2px; }
.cal-panel { background: var(--c-bg); }
.cal-panel .cal-bar { top: 10px; bottom: 10px; left: 8px; }
.cal-joinbtn:hover { background: var(--ui-bg-elevated); }
.cal-mbar { background: var(--c-bar); }
.cal-out .cal-mnum { color: var(--cal-faint); }
.cal-out ul { opacity: 0.5; }
.cal-today-txt { color: var(--ui-cal-today) !important; }
.cal-today-soft { color: var(--ui-cal-today); }
.cal-dot { background: var(--ui-text-dimmed); }
.cal-today-txt .cal-dot { background: var(--ui-cal-today); }
.cal-now { border-top: 1px solid var(--ui-cal-now); }
.cal-now > span { background: var(--ui-cal-now); box-shadow: 0 0 0 2px var(--ui-bg); }
.cal-seg {
  height: 24px;
  padding: 0 10px;
  border-radius: 7px;
  font-size: 13px;
  font-weight: 500;
  color: var(--ui-text-muted);
  cursor: pointer;
  transition: background-color 160ms, color 160ms, box-shadow 160ms;
}
.cal-seg:hover { color: var(--ui-text-highlighted); }

.cal-seg-on { background: var(--ui-bg); color: var(--ui-text-highlighted); box-shadow: var(--cal-raise); }
.cal-nav {
  display: inline-grid;
  place-items: center;
  height: 28px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  color: var(--ui-text-muted);
  background: var(--ui-bg);
  box-shadow: var(--cal-raise);
  cursor: pointer;
  transition: background-color 140ms, color 140ms;
}
.cal-nav:hover:not(:disabled) { background: var(--cal-nav-hover); color: var(--ui-text-highlighted); }
.cal-nav:disabled { color: var(--ui-text-dimmed); cursor: default; }
.cal-icon { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 6px; color: var(--ui-text-muted); cursor: pointer; }
.cal-icon:hover, .cal-mday:hover, .cal-mnum:hover { background: var(--ui-bg-elevated); }
.cal-corner { transition: background-color 120ms, color 120ms; }
.cal-corner:hover { background: var(--cal-corner-hover); color: var(--cal-strong); }
.cal-dayhead { cursor: pointer; }
.cal-dayhead:hover { color: var(--ui-text-highlighted); }
.cal-seg:focus-visible, .cal-nav:focus-visible, .cal-icon:focus-visible, .cal-mday:focus-visible, .cal-mnum:focus-visible, .cal-dayhead:focus-visible, .cal-join:focus-visible, .cal-joinbtn:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: -2px;
}
.cal-in { animation: cal-in 420ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.cal-fade { animation: cal-in 320ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.cal-from-right { animation: cal-from-right 380ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.cal-from-left { animation: cal-from-left 380ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
@keyframes cal-in { from { opacity: 0; transform: translateY(4px); } }
@keyframes cal-from-right { from { opacity: 0; transform: translateX(24px); } }
@keyframes cal-from-left { from { opacity: 0; transform: translateX(-24px); } }
@media (prefers-reduced-motion: reduce) {
  .cal-in, .cal-fade, .cal-from-right, .cal-from-left { animation: none; }
}
</style>
