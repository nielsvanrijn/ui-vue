<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useKeepInside } from '../_shared/keep-inside'
import PixelMark from '../_shared/PixelMark.vue'
import { indexPattern } from '../_shared/pixel-patterns'
import { colorFor, dayOf, fmtDay, HEALTH, healthOf, todayDay, dateOf, type RoadmapLane } from './roadmap'

export interface AgentRoadmapProps {
  lanes: RoadmapLane[]
  /** On a gray tray above the calendar, with how many lanes run late or need you */
  title?: string
  /** First day shown, YYYY-MM-DD – a week around all lanes when left out */
  from?: string
  /** Last day shown, YYYY-MM-DD */
  to?: string
  /** Where the blue line is, YYYY-MM-DD – the real today when left out */
  today?: string
  /** In a day view, a faint dashed line every this many days */
  grid?: number
  /** Presence shows a button next to what needs you, in a lane's card */
  onAction?: (lane: RoadmapLane) => void
  /** Fixed px per day; the calendar scrolls sideways instead of filling the width */
  dayWidth?: number
  /** `sticky`: a 64px header on a gray band that stays on top; the roadmap fills its parent's height and scrolls itself */
  header?: 'default' | 'sticky'
  /** No card: no radius or shadow, on the colour of `--rmp-surface` (else `--ui-bg`) */
  frameless?: boolean
}

const props = withDefaults(defineProps<AgentRoadmapProps>(), { header: 'default' })
const emit = defineEmits<{ open: [lane: RoadmapLane] }>()

const uid = useId()
const HEADER = 80
const LANE_H = 62
const BAR_TOP = 24
const BAR_H = 24
const PAD = 24
const BAND = 64

const today = computed(() => dayOf(props.today) ?? todayDay())

type Row = { lane: RoadmapLane, start: number, target: number, projected: number | null, i: number }
const rows = computed<Row[]>(() => props.lanes
  .map(lane => ({ lane, start: dayOf(lane.start), target: dayOf(lane.target), projected: dayOf(lane.projected) }))
  .filter((r): r is { lane: RoadmapLane, start: number, target: number, projected: number | null } => r.start != null && r.target != null)
  .map((r, i) => ({ ...r, target: Math.max(r.target, r.start + 1), i })))

const range = computed(() => {
  const starts = rows.value.map(r => r.start)
  const ends = rows.value.map(r => Math.max(r.target, r.projected ?? 0))
  // About a quarter around all lanes, on Mondays (day 0 of the epoch was a Thursday)
  const monday = (d: number) => d - ((d + 3) % 7 + 7) % 7
  const from = dayOf(props.from) ?? monday(Math.min(today.value, ...starts) - 91)
  const to = dayOf(props.to) ?? monday(Math.max(today.value, ...ends) + 91)
  return { from, to: Math.max(to, from + 7) }
})
const days = computed(() => range.value.to - range.value.from)
const dayView = computed(() => days.value <= 56)

// Fill the container's width; below the minimum the calendar scrolls
const viewW = ref(0)
const sticky = computed(() => props.header === 'sticky')
const pxPerDay = computed(() => {
  if (props.dayWidth && props.dayWidth > 0) return props.dayWidth
  const min = dayView.value ? 28 : 36 / 7
  return Math.max(min, (viewW.value - PAD * 2) / days.value)
})
const x = (day: number) => PAD + (day - range.value.from) * pxPerDay.value
const width = computed(() => Math.max(viewW.value, PAD * 2 + days.value * pxPerDay.value))
const height = computed(() => HEADER + rows.value.length * LANE_H + 12)

const scale = computed(() => {
  const months: { x: number, label: string }[] = []
  const ticks: { x: number, label: string, month: boolean }[] = []
  for (let d = range.value.from; d <= range.value.to; d++) {
    const date = dateOf(d)
    if (date.getUTCDate() === 1) months.push({ x: x(d), label: date.toLocaleDateString('en-US', { month: 'short', year: date.getUTCMonth() ? undefined : 'numeric', timeZone: 'UTC' }) })
    if (dayView.value || (d + 3) % 7 === 0) ticks.push({ x: x(d), label: String(date.getUTCDate()), month: date.getUTCDate() === 1 })
  }
  const gridLines: number[] = []
  if (dayView.value && props.grid && props.grid > 0) {
    for (let d = range.value.from + props.grid; d < range.value.to; d += props.grid) {
      if (!months.some(m => Math.abs(m.x - x(d)) < pxPerDay.value * 1.5)) gridLines.push(x(d))
    }
  }
  return { months, ticks, gridLines }
})

const late = (r: Row) => r.projected != null && r.projected > r.target
const healthFor = (r: Row) => healthOf(r.lane, today.value)
const top = (r: Row) => HEADER + r.i * LANE_H
const end = (r: Row) => Math.max(r.target, r.projected ?? 0)
const progressOf = (r: Row) => Math.min(1, Math.max(0, r.lane.progress))

// Bar geometry relative to the lane's start; progress runs over the whole lane, tail included
function geo(r: Row) {
  const full = x(end(r)) - x(r.start)
  const targetW = x(r.target) - x(r.start)
  const fillW = progressOf(r) * full
  const tailL = Math.max(targetW, fillW)
  return { full, targetW, fillW, tailL, tailW: late(r) ? full - tailL : 0 }
}
// The agent's mark: lit while working, otherwise a glyph for the state
const MARKS: Record<string, number[]> = { waiting: [0, 2, 4, 6, 8], done: [1, 4, 6, 7, 8], idle: [0, 1, 2, 6, 7, 8] }
function markOf(r: Row) {
  if (r.lane.working) return undefined
  const h = healthFor(r)
  return indexPattern(MARKS[h === 'waiting' || h === 'done' ? h : 'idle']!)
}

// Lines from each lane this one waits on into its start
const links = computed(() => {
  const byId = new Map(rows.value.map(r => [r.lane.id, r]))
  const out: { d: string, late: boolean, key: string }[] = []
  for (const r of rows.value) {
    const after = r.lane.after == null ? [] : Array.isArray(r.lane.after) ? r.lane.after : [r.lane.after]
    for (const id of after) {
      const p = byId.get(id)
      if (!p) continue
      const toX = x(r.start)
      const toY = top(r) + BAR_TOP + BAR_H / 2
      const endX = x(end(p))
      const rad = 8
      let d: string
      if (toX > endX + 24) {
        const fromY = top(p) + BAR_TOP + BAR_H / 2
        const midX = toX - 20
        const dir = toY > fromY ? 1 : -1
        d = `M${endX},${fromY}H${midX - rad}Q${midX},${fromY} ${midX},${fromY + rad * dir}V${toY - rad * dir}Q${midX},${toY} ${midX + rad},${toY}H${toX}`
      }
      else {
        const fromX = Math.max(x(p.start) + 6, toX - 24)
        const fromY = top(p) + BAR_TOP + BAR_H
        d = `M${fromX},${fromY}V${toY - rad}Q${fromX},${toY} ${fromX + rad},${toY}H${toX}`
      }
      out.push({ d, late: late(p), key: `${p.lane.id}-${r.lane.id}` })
    }
  }
  return out
})

const summary = computed(() => {
  const lateN = rows.value.filter(r => ['at-risk', 'off-track'].includes(healthFor(r))).length
  const needs = rows.value.filter(r => healthFor(r) === 'waiting').length
  const parts = [`${rows.value.length} ${rows.value.length === 1 ? 'lane' : 'lanes'}`]
  if (lateN) parts.push(`${lateN} running late`)
  if (needs) parts.push(`${needs} ${needs === 1 ? 'needs' : 'need'} you`)
  return parts.join(' · ')
})

function laneLabel(r: Row) {
  const h = HEALTH[healthFor(r)].label
  const lateBy = late(r) ? `, ${r.projected! - r.target} days late` : ''
  return `${r.lane.name}: ${h}, ${Math.round(r.lane.progress * 100)}% done, by ${r.lane.agent.name}, target ${fmtDay(r.target)}${lateBy}`
}

// --- Scrolling, opening on today
const scroller = ref<HTMLElement>()
const fade = ref({ left: false, right: false })
// Today stays at 55% through resizes until the user scrolls away
let auto: { left: number, w: number } | null = null
function onScroll() {
  const el = scroller.value
  if (!el) return
  if (auto && el.clientWidth === auto.w && Math.abs(el.scrollLeft - auto.left) > 2) auto = null
  fade.value = { left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 }
}
function centre() {
  const el = scroller.value
  if (!el || !auto) return
  el.scrollLeft = Math.max(0, x(today.value) - el.clientWidth * 0.55)
  auto = { left: el.scrollLeft, w: el.clientWidth }
  onScroll()
}
let ro: ResizeObserver | undefined
const entered = ref(false)
onMounted(() => {
  const el = scroller.value!
  viewW.value = el.clientWidth
  auto = { left: 0, w: el.clientWidth }
  ro = new ResizeObserver(() => {
    viewW.value = el.clientWidth
    if (auto) nextTick(centre)
    else onScroll()
  })
  ro.observe(el)
  nextTick(() => {
    centre()
    requestAnimationFrame(() => (entered.value = true))
  })
})
onBeforeUnmount(() => ro?.disconnect())

// --- Lanes: roving focus and the open card
const openId = ref<string | null>(null)
const focusId = ref<string | null>(null)
const tabStop = computed(() => (rows.value.some(r => r.lane.id === focusId.value) ? focusId.value : rows.value[0]?.lane.id ?? null))
const laneEls = new Map<string, HTMLElement>()
function setEl(id: string, el: unknown) {
  if (el instanceof HTMLElement) laneEls.set(id, el)
  else laneEls.delete(id)
}
function focusLane(id: string) {
  focusId.value = id
  const el = laneEls.get(id)
  el?.focus({ preventScroll: true })
  const r = rows.value.find(r => r.lane.id === id)
  const sc = scroller.value
  if (r && sc) {
    const sx = x(r.start)
    if (sx < sc.scrollLeft + 8 || sx > sc.scrollLeft + sc.clientWidth - 40) sc.scrollTo({ left: Math.max(0, sx - 24), behavior: 'smooth' })
    // Sticky: the roadmap scrolls itself, so keep the lane below the header
    const ty = top(r)
    if (sticky.value && (ty < sc.scrollTop + BAND + 8 || ty + LANE_H > sc.scrollTop + sc.clientHeight)) sc.scrollTo({ top: Math.max(0, ty - HEADER), behavior: 'smooth' })
  }
  if (openId.value) openId.value = id
}
function toggle(r: Row) {
  focusId.value = r.lane.id
  openId.value = openId.value === r.lane.id ? null : r.lane.id
  if (openId.value) emit('open', r.lane)
}
function close() {
  const id = openId.value
  openId.value = null
  if (id) laneEls.get(id)?.focus({ preventScroll: true })
}
function onKey(e: KeyboardEvent) {
  const list = rows.value
  const at = list.findIndex(r => r.lane.id === tabStop.value)
  let next: number
  if (e.key === 'ArrowDown') next = Math.min(list.length - 1, at + 1)
  else if (e.key === 'ArrowUp') next = Math.max(0, at - 1)
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = list.length - 1
  else if (e.key === 'Escape' && openId.value) {
    e.preventDefault()
    close()
    return
  }
  else return
  e.preventDefault()
  const id = list[next]?.lane.id
  if (id) focusLane(id)
}

const openRow = computed(() => rows.value.find(r => r.lane.id === openId.value))
const CARD_W = 288
const cardPos = ref({ left: 0, top: 0, above: false })
const cardEl = ref<HTMLElement>()
useKeepInside(cardEl, cardPos, { anchor: () => (openId.value ? laneEls.get(openId.value) : null), gap: 4 })
watch([openRow, viewW], () => {
  const r = openRow.value
  const sc = scroller.value
  if (!r || !sc) return
  const left = Math.min(Math.max(x(r.start), sc.scrollLeft + 8), sc.scrollLeft + sc.clientWidth - CARD_W - 8)
  const above = r.i >= Math.max(2, rows.value.length - 2)
  cardPos.value = { left: Math.max(8, left), top: above ? top(r) + BAR_TOP - 6 : top(r) + BAR_TOP + BAR_H + 8, above }
}, { flush: 'post' })

function pace(r: Row) {
  const h = r.lane.history ?? []
  if (h.length < 2) return null
  const weeks = Math.max(h.length - 1, Math.ceil(((r.projected ?? r.target) - r.start) / 7))
  const px = (i: number) => (i / weeks) * 100
  const py = (v: number) => 36 - v * 34
  const line = h.map((v, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join('')
  const last = h.length - 1
  const proj = `M${px(last)},${py(h[last]!)}L100,${py(1)}`
  const targetX = Math.min(100, (((r.target - r.start) / 7) / weeks) * 100)
  return { line, proj, targetX }
}
</script>

<template>
  <div class="rmp min-w-0 text-[13px] text-default tabular-nums" :class="sticky && 'flex h-full min-h-0 flex-col'" :data-frameless="frameless || undefined">
    <div v-if="title" class="mb-2 flex items-baseline gap-2 rounded-xl bg-muted px-3 py-2">
      <span class="font-medium text-highlighted">{{ title }}</span>
      <span class="text-muted">{{ summary }}</span>
    </div>

    <div class="rmp-frame relative overflow-hidden" :class="[!frameless && 'rounded-[14px]', sticky && 'min-h-0 flex-1']">
      <div
        ref="scroller"
        class="relative [scrollbar-width:none]"
        :class="sticky ? 'h-full overflow-auto' : 'overflow-x-auto overflow-y-hidden'"
        role="group"
        :aria-label="title ?? 'Roadmap'"
        :aria-describedby="`${uid}-hint`"
        @scroll.passive="onScroll"
        @keydown="onKey"
      >
        <div class="relative" :class="entered && 'rmp-in'" :style="{ width: `${width}px`, height: `${height}px` }">
          <!-- Calendar -->
          <div aria-hidden="true" class="pointer-events-none absolute inset-0 select-none">
            <span
              v-for="m in scale.months"
              :key="`ml-${m.x}`"
              class="rmp-dash absolute w-px"
              :style="{ left: `${m.x}px`, top: '18px', bottom: 0 }"
            />
            <span
              v-for="g in scale.gridLines"
              :key="`g-${g}`"
              class="rmp-dash absolute w-px opacity-60"
              :style="{ left: `${g}px`, top: '18px', bottom: 0 }"
            />
            <!-- Today -->
            <span class="absolute w-px bg-[var(--rmp-today)]" :style="{ left: `${x(today) - 0.5}px`, top: '55px', bottom: 0 }" />
            <!-- Labels: on the calendar, or on a band that stays on top -->
            <div :class="sticky ? 'rmp-band sticky top-0 z-[3]' : 'absolute inset-0'" :style="sticky ? { height: `${BAND}px` } : undefined">
              <template v-for="t in scale.ticks" :key="`t-${t.x}`">
                <span v-if="!dayView || (sticky && !t.month)" class="absolute h-1.5 w-px rounded-[0.5px] bg-[var(--rmp-tick)] opacity-70" :style="{ left: `${t.x - 0.5}px`, top: '22px' }" />
                <span
                  class="absolute -translate-x-1/2 bg-[var(--rmp-card)] px-0.5 text-[11px] leading-4 text-[var(--rmp-day)] tabular-nums"
                  :style="{ left: `${t.x}px`, top: '38px' }"
                >{{ t.label }}</span>
              </template>
              <span
                v-for="m in scale.months"
                :key="`m-${m.x}`"
                class="absolute bg-[var(--rmp-card)] text-[11px] leading-[18px] font-medium tracking-[0.04em] whitespace-nowrap text-[var(--rmp-month)] uppercase shadow-[4px_0_0_var(--rmp-card)]"
                :style="{ left: `${m.x}px`, top: '16px' }"
              >{{ m.label }}</span>
              <span v-if="sticky" class="absolute w-px bg-[var(--rmp-today)]" :style="{ left: `${x(today) - 0.5}px`, top: '55px', bottom: 0 }" />
              <span
                class="absolute z-[1] -translate-x-1/2 rounded-[5px] bg-[var(--rmp-today-pill)] px-1.5 text-[11px] leading-[18px] font-medium whitespace-nowrap text-[var(--rmp-today-ink)]"
                :style="{ left: `${x(today)}px`, top: '37px' }"
              >{{ fmtDay(today) }}</span>
            </div>
          </div>

          <!-- Dependencies -->
          <svg class="pointer-events-none absolute inset-0 overflow-visible" :width="width" :height="height" aria-hidden="true">
            <path
              v-for="l in links"
              :key="l.key"
              class="rmp-link"
              :d="l.d"
              :style="{ d: `path('${l.d}')` }"
              fill="none"
              :stroke="l.late ? 'var(--rmp-pink-line)' : 'var(--rmp-violet-line)'"
              stroke-width="1.25"
              pathLength="1"
            />
          </svg>

          <!-- Lanes -->
          <div
            v-for="r in rows"
            :key="r.lane.id"
            class="rmp-row absolute"
            :class="openId && openId !== r.lane.id && 'opacity-35'"
            :style="{ left: `${x(r.start)}px`, top: `${top(r)}px`, width: `${geo(r).full}px`, height: `${BAR_TOP + BAR_H}px` }"
          >
            <span class="rmp-name absolute top-0 left-0 flex h-5 items-center whitespace-nowrap" :style="{ animationDelay: `${Math.min(r.i, 8) * 70 + 200}ms` }">
              <UIcon
                v-if="r.lane.icon"
                :name="r.lane.icon"
                class="mr-1.5 size-[13px] shrink-0"
                :class="!r.lane.iconColor && 'text-[var(--rmp-icon)]'"
                :style="r.lane.iconColor ? { color: r.lane.iconColor } : undefined"
              />
              <bdi class="text-xs leading-5 font-medium text-[var(--rmp-name)]">{{ r.lane.name }}</bdi>
              <span
                class="ml-2 grid size-4 shrink-0 place-items-center rounded-full"
                :style="{ color: `var(--rmp-${healthFor(r)})`, background: `var(--rmp-${healthFor(r)}-bg)` }"
                :title="HEALTH[healthFor(r)].label"
              >
                <UIcon :name="HEALTH[healthFor(r)].icon" :class="healthFor(r) === 'waiting' || healthFor(r) === 'done' ? 'size-2' : 'size-[9px]'" />
              </span>
              <PixelMark class="ml-1.5" :color="r.lane.agent.color ?? colorFor(r.lane.agent.id)" :cells="markOf(r)" :size="16" :twinkle="r.lane.working" twinkle-all />
            </span>

            <!-- Bar -->
            <span class="rmp-bar absolute left-0" :style="{ top: `${BAR_TOP}px`, height: `${BAR_H}px`, width: `${geo(r).full}px`, animationDelay: `${Math.min(r.i, 8) * 70 + 100}ms` }">
              <span
                class="rmp-rest absolute inset-y-0 left-0"
                :class="late(r) ? 'rounded-l-[4px]' : 'rounded-[4px]'"
                :style="{ width: `${geo(r).targetW}px` }"
              />
              <span v-if="late(r)" class="rmp-tail absolute inset-y-0 rounded-r-[4px]" :style="{ left: `${geo(r).tailL}px`, width: `${geo(r).tailW}px` }">
                <svg class="absolute inset-0 overflow-visible" :width="geo(r).tailW" :height="BAR_H" aria-hidden="true">
                  <path
                    :d="`M0 0.75H${geo(r).tailW - 4.75}Q${geo(r).tailW - 0.75} 0.75 ${geo(r).tailW - 0.75} 4.75V${BAR_H - 4.75}Q${geo(r).tailW - 0.75} ${BAR_H - 0.75} ${geo(r).tailW - 4.75} ${BAR_H - 0.75}H0`"
                    fill="none"
                    stroke="var(--rmp-pink)"
                    stroke-width="1.5"
                    stroke-dasharray="4 3"
                  />
                </svg>
              </span>
              <span v-if="progressOf(r) > 0" class="rmp-done absolute inset-y-0 left-0 rounded-[4px]" :class="r.lane.working && 'rmp-working'" :style="{ width: `${geo(r).fillW}px` }" />
              <span
                v-if="progressOf(r) > 0 && progressOf(r) < 1"
                class="absolute inset-y-0 w-0.5 rounded-[1px]"
                :class="r.lane.working && 'rmp-halo'"
                :style="{ left: `${geo(r).fillW - 1}px`, background: r.lane.working ? 'var(--rmp-pink)' : 'var(--rmp-ink)' }"
              />
            </span>
            <span
              v-for="m in r.lane.milestones ?? []"
              :key="m.date"
              class="rmp-mark absolute size-2 rotate-45 rounded-[1.5px]"
              :class="m.done && 'rmp-mark-done'"
              :style="{ left: `${x(dayOf(m.date) ?? r.start) - x(r.start) - 4}px`, top: `${BAR_TOP + BAR_H / 2 - 4}px`, animationDelay: `${Math.min(r.i, 8) * 70 + 700}ms` }"
              :title="`${m.label} – ${fmtDay(dayOf(m.date) ?? r.start)}`"
            />
            <button
              :ref="el => setEl(r.lane.id, el)"
              type="button"
              class="rmp-lane absolute -inset-x-1 -top-0.5 h-[54px] cursor-pointer rounded-lg outline-none"
              :tabindex="tabStop === r.lane.id ? 0 : -1"
              :aria-label="laneLabel(r)"
              :aria-expanded="openId === r.lane.id"
              @click="toggle(r)"
              @focus="focusId = r.lane.id"
            />
          </div>

          <!-- Card -->
          <div
            v-if="openRow"
            ref="cardEl"
            role="dialog"
            :aria-label="openRow.lane.name"
            class="rmp-card absolute z-10 rounded-xl bg-[var(--rmp-card)] p-3 shadow-lg ring ring-default"
            :class="cardPos.above && '-translate-y-full'"
            :style="{ left: `${cardPos.left}px`, top: `${cardPos.top}px`, width: `${CARD_W}px` }"
            @keydown.esc.stop="close"
          >
            <div class="flex items-start gap-2">
              <p class="m-0 min-w-0 flex-1 font-medium text-highlighted" dir="auto">
                {{ openRow.lane.name }}
              </p>
              <span
                class="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium"
                :style="{ color: `var(--rmp-${healthFor(openRow)})`, background: `var(--rmp-${healthFor(openRow)}-bg)` }"
              >{{ HEALTH[healthFor(openRow)].label }}</span>
            </div>
            <p class="mt-1 mb-0 flex items-center gap-1.5 text-xs text-muted">
              <PixelMark :color="openRow.lane.agent.color ?? colorFor(openRow.lane.agent.id)" :cells="markOf(openRow)" :twinkle="openRow.lane.working" twinkle-all :size="12" />
              {{ openRow.lane.agent.name }}
            </p>
            <div class="mt-3 flex items-end justify-between gap-3">
              <div>
                <p class="m-0 text-xl leading-none font-medium text-highlighted tabular-nums">
                  {{ Math.round(openRow.lane.progress * 100) }}%
                </p>
                <p v-if="openRow.lane.progressLabel" class="mt-1 mb-0 text-xs text-muted">
                  {{ openRow.lane.progressLabel }}
                </p>
              </div>
              <svg v-if="pace(openRow)" class="h-10 w-28 shrink-0 overflow-visible" viewBox="0 0 100 38" preserveAspectRatio="none" aria-hidden="true">
                <line :x1="pace(openRow)!.targetX" :x2="pace(openRow)!.targetX" y1="0" y2="38" stroke="var(--ui-border-accented)" stroke-dasharray="2 2" vector-effect="non-scaling-stroke" />
                <path :d="pace(openRow)!.proj" fill="none" :stroke="late(openRow) ? 'var(--rmp-pink)' : 'var(--rmp-violet)'" stroke-width="1.4" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" />
                <path :d="pace(openRow)!.line" fill="none" stroke="var(--rmp-violet)" stroke-width="1.6" vector-effect="non-scaling-stroke" />
              </svg>
            </div>
            <dl class="mt-3 mb-0 grid grid-cols-3 gap-2 text-xs">
              <div>
                <dt class="text-dimmed">
                  Start
                </dt><dd class="m-0 text-highlighted">
                  {{ fmtDay(openRow.start) }}
                </dd>
              </div>
              <div>
                <dt class="text-dimmed">
                  Target
                </dt><dd class="m-0 text-highlighted">
                  {{ fmtDay(openRow.target) }}
                </dd>
              </div>
              <div v-if="openRow.projected != null">
                <dt class="text-dimmed">
                  Projected
                </dt><dd class="m-0" :class="late(openRow) ? 'text-[var(--rmp-pink)]' : 'text-highlighted'">
                  {{ fmtDay(openRow.projected) }}<template v-if="late(openRow)">
                    · +{{ openRow.projected - openRow.target }}d
                  </template>
                </dd>
              </div>
            </dl>
            <p v-if="openRow.lane.status" class="mt-3 mb-0 truncate text-xs" :class="openRow.lane.working ? 'rmp-shimmer' : 'text-muted'" dir="auto">
              {{ openRow.lane.status }}
            </p>
            <div v-if="openRow.lane.needs" class="mt-3 flex items-center gap-2 rounded-lg bg-[var(--rmp-waiting-bg)] py-1.5 pr-1.5 pl-2.5">
              <span class="min-w-0 flex-1 text-xs text-highlighted" dir="auto">{{ openRow.lane.needs }}</span>
              <UButton v-if="onAction" label="Open" color="neutral" variant="outline" size="xs" @click="onAction(openRow.lane)" />
            </div>
          </div>
        </div>
      </div>
      <div class="pointer-events-none absolute inset-y-0 left-0 z-[4] w-12 bg-gradient-to-r from-[var(--rmp-card)] to-transparent transition-opacity" :class="fade.left ? 'opacity-100' : 'opacity-0'" />
      <div class="pointer-events-none absolute inset-y-0 right-0 z-[4] w-12 bg-gradient-to-l from-[var(--rmp-card)] to-transparent transition-opacity" :class="fade.right ? 'opacity-100' : 'opacity-0'" />
    </div>
    <span :id="`${uid}-hint`" class="sr-only">Arrow keys move between lanes, Enter opens a lane's card.</span>
  </div>
</template>

<style>
.rmp {
  --rmp-card: var(--ui-bg);
  --rmp-frame-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --rmp-name: rgb(0 0 0 / 0.7);
  --rmp-icon: rgb(0 0 0 / 0.27);
  --rmp-month: rgb(0 0 0 / 0.61);
  --rmp-day: rgb(0 0 0 / 0.45);
  --rmp-tick: rgb(0 0 0 / 0.27);
  --rmp-dash: rgb(0 0 0 / 0.09);
  --rmp-violet: #5e3ee0;
  --rmp-violet-line: rgb(94 62 224 / 0.24);
  --rmp-pink: #f0529c;
  --rmp-pink-line: rgb(240 82 156 / 0.4);
  --rmp-ink: #5b5585;
  --rmp-rest: rgb(0 0 0 / 0.024);
  --rmp-rest-ring: rgb(0 0 0 / 0.08);
  --rmp-done-ring: rgb(94 62 224 / 0.28);
  --rmp-hatch: rgb(94 62 224 / 0.16);
  --rmp-done-top: rgb(94 62 224 / 0.08);
  --rmp-done-bottom: rgb(94 62 224 / 0.047);
  --rmp-tail-bg: rgb(240 82 156 / 0.1);
  --rmp-sheen: rgb(255 255 255 / 0.9);
  --rmp-today: rgb(94 62 224 / 0.28);
  --rmp-today-pill: #2b2552;
  --rmp-today-ink: #fff;
  --rmp-off-track: #c4320a;
  --rmp-off-track-bg: rgb(229 72 77 / 0.12);
  --rmp-at-risk: #d9650b;
  --rmp-at-risk-bg: rgb(242 138 46 / 0.16);
  --rmp-on-track: #1e8a4f;
  --rmp-on-track-bg: rgb(95 200 138 / 0.18);
  --rmp-waiting: #0070d6;
  --rmp-waiting-bg: rgb(1 144 254 / 0.1);
  --rmp-done: #5b5bd6;
  --rmp-done-bg: rgb(91 91 214 / 0.14);
  --rmp-band: color-mix(in srgb, var(--rmp-card), #000 4.3%);
  --rmp-band-line: rgb(0 0 0 / 0.06);
}
.dark .rmp, [data-theme="dark"] .rmp {
  --rmp-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --rmp-frame-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --rmp-name: rgb(255 255 255 / 0.72);
  --rmp-icon: rgb(255 255 255 / 0.28);
  --rmp-month: rgb(255 255 255 / 0.62);
  --rmp-day: rgb(255 255 255 / 0.42);
  --rmp-tick: rgb(255 255 255 / 0.28);
  --rmp-dash: rgb(255 255 255 / 0.08);
  --rmp-violet: #a78bfa;
  --rmp-violet-line: rgb(167 139 250 / 0.22);
  --rmp-pink: #f799c8;
  --rmp-pink-line: rgb(247 153 200 / 0.4);
  --rmp-ink: #c4c1f0;
  --rmp-rest: rgb(255 255 255 / 0.035);
  --rmp-rest-ring: rgb(255 255 255 / 0.09);
  --rmp-done-ring: rgb(167 139 250 / 0.32);
  --rmp-hatch: rgb(167 139 250 / 0.2);
  --rmp-done-top: rgb(167 139 250 / 0.1);
  --rmp-done-bottom: rgb(167 139 250 / 0.061);
  --rmp-tail-bg: rgb(247 153 200 / 0.12);
  --rmp-sheen: rgb(255 255 255 / 0.16);
  --rmp-today: rgb(167 139 250 / 0.26);
  --rmp-today-pill: #b9b6f2;
  --rmp-today-ink: #1c1c1e;
  --rmp-off-track: #ff7a6b;
  --rmp-off-track-bg: rgb(255 99 105 / 0.16);
  --rmp-at-risk: #f5a35c;
  --rmp-at-risk-bg: rgb(242 138 46 / 0.18);
  --rmp-on-track: #5fc88a;
  --rmp-on-track-bg: rgb(95 200 138 / 0.16);
  --rmp-waiting: #4fb0fe;
  --rmp-waiting-bg: rgb(79 176 254 / 0.14);
  --rmp-done: #9d9dff;
  --rmp-done-bg: rgb(140 140 255 / 0.16);
  --rmp-band: color-mix(in srgb, var(--rmp-card), #fff 4%);
  --rmp-band-line: rgb(255 255 255 / 0.08);
}
.rmp[data-frameless] { --rmp-card: var(--rmp-surface, var(--ui-bg)); --rmp-frame-shadow: none; }
.rmp-frame { background: var(--rmp-card); box-shadow: var(--rmp-frame-shadow); }
.rmp-band {
  --rmp-card: var(--rmp-band);
  background: var(--rmp-card);
  box-shadow: inset 0 -0.5px 0 var(--rmp-band-line), 0 -0.5px 0 var(--rmp-band-line);
}
.rmp-row { transition: top 450ms cubic-bezier(0.32, 0.72, 0.24, 1), opacity 300ms; }
.rmp-dash { background: repeating-linear-gradient(var(--rmp-dash) 0 3px, transparent 3px 7px); }
.rmp-rest { background: var(--rmp-rest); box-shadow: inset 0 0 0 0.5px var(--rmp-rest-ring); }
.rmp-tail { background: linear-gradient(90deg, transparent, var(--rmp-tail-bg)); }
.rmp-done { overflow: hidden; box-shadow: inset 0 0 0 1px var(--rmp-done-ring); }
.rmp-done::before {
  content: "";
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(-45deg, var(--rmp-hatch) 0 1px, transparent 1px 6px), linear-gradient(var(--rmp-done-top), var(--rmp-done-bottom));
  mask-image: linear-gradient(90deg, rgb(0 0 0 / 0.3), #000 55%);
}
.rmp-working::after {
  content: "";
  position: absolute;
  inset: 0 60% 0 0;
  opacity: 0.5;
  background: linear-gradient(90deg, transparent, var(--rmp-sheen) 50%, transparent);
  transform: translateX(-90%);
  animation: rmp-sheen 2.6s ease-in-out infinite;
}
.rmp-halo::before {
  content: "";
  position: absolute;
  inset: -6px;
  border-radius: 3.5px;
  background: color-mix(in oklab, var(--rmp-pink) 40%, transparent);
  opacity: 0;
  animation: rmp-halo 2.4s ease-out 1.2s infinite;
}
.rmp-mark { background: var(--rmp-card); box-shadow: inset 0 0 0 1.5px var(--rmp-ink), 0 0 0 2px var(--rmp-card); }
.rmp-mark-done { background: var(--rmp-ink); }
.rmp-lane:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 0; }
.rmp-bar { clip-path: inset(0 100% 0 0); }
.rmp-name, .rmp-mark { opacity: 0; }
.rmp-link { stroke-dasharray: 1; stroke-dashoffset: 1; transition: d 450ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.rmp-in .rmp-bar { animation: rmp-grow 800ms cubic-bezier(0.32, 0.72, 0.24, 1) both; clip-path: inset(0); }
.rmp-in .rmp-name { animation: rmp-fade 500ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; opacity: 1; }
.rmp-in .rmp-mark { animation: rmp-show 400ms ease backwards; opacity: 1; }
.rmp-in .rmp-link { animation: rmp-draw 700ms cubic-bezier(0.32, 0.72, 0.24, 1) 700ms both; stroke-dashoffset: 0; }
.rmp-card { animation: rmp-fade 220ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.rmp-shimmer {
  background: linear-gradient(90deg, var(--ui-text-muted) 40%, var(--ui-text-highlighted) 50%, var(--ui-text-muted) 60%) 0 0 / 300% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: rmp-shimmer 2.4s linear infinite;
}
@keyframes rmp-grow { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0); } }
@keyframes rmp-show { from { opacity: 0; } }
@keyframes rmp-fade { from { opacity: 0; transform: translateY(3px); } }
@keyframes rmp-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes rmp-sheen { 60%, 100% { transform: translateX(240%); } }
@keyframes rmp-halo {
  from { opacity: 1; transform: scale(0.1429, 0.7); }
  70%, to { opacity: 0; transform: none; }
}
@keyframes rmp-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
@media (prefers-reduced-motion: reduce) {
  .rmp *, .rmp *::before, .rmp *::after { animation: none !important; transition: none !important; }
  .rmp-bar { clip-path: none; }
  .rmp-name, .rmp-mark { opacity: 1; }
  .rmp-link { stroke-dashoffset: 0; }
}
</style>
