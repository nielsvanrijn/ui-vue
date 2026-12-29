<script lang="ts">
export type { HealthAgent, HealthSlot, HealthState } from './health'

const FOLDED = 80
const ROW = 56
/** Where the rows start, and where a row's strip sits in it */
const TOP = 76
const STRIP = 26
/** Where the one strip of the folded card sits */
const ONE = 48
const MAX_ROWS = 8
const PALETTE = ['var(--ahlc-blue)', '#a651f0', '#13b3a0', '#ee3e9e', '#f28a2e', '#e84855']
const STATE_ICON = { healthy: 'i-lucide-heart-pulse', unstable: 'i-lucide-triangle-exclamation-point', failing: 'i-lucide-triangle-exclamation-point' }
const RANK = { healthy: 0, unstable: 1, failing: 2 }
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import PixelMark from '../_shared/PixelMark.vue'
import { filledPattern } from '../_shared/pixel-patterns'
import { useFold } from '../_shared/fold'
import { duration, percent, plural, stateOf, timeFormat, titleOf, toneOf, totals } from './health'
import type { HealthAgent, HealthBar, HealthSlot, HealthState } from './health'
import HealthStrip from './HealthStrip.vue'

export interface AgentHealthCardProps {
  /** Their slots line up from the newest one back */
  agents: HealthAgent[]
  /** Written from the agents' states by default */
  title?: string
  /** How many bars a strip has, at most 120; older slots are left out, of the numbers too */
  bars?: number
  open?: boolean
  defaultOpen?: boolean
}

const props = withDefaults(defineProps<AgentHealthCardProps>(), {
  title: undefined,
  bars: 40,
  open: undefined,
  defaultOpen: false,
})
const emit = defineEmits<{
  'update:open': [open: boolean]
  'openChange': [open: boolean]
}>()

const bodyId = `${useId()}-agents`
const root = ref<HTMLElement>()
const scroller = ref<HTMLElement>()
const tip = ref<HTMLElement>()

const internalOpen = ref(props.defaultOpen)
const isOpen = computed(() => (props.open ?? internalOpen.value) && props.agents.length > 0)
const { style: foldStyle, moving } = useFold(root, () => isOpen.value)

function toggle() {
  if (!props.agents.length) return
  const next = !isOpen.value
  internalOpen.value = next
  emit('update:open', next)
  emit('openChange', next)
}

const count = computed(() => Math.min(120, Math.max(1, Math.round(props.bars) || 40)))

const rows = computed(() => props.agents.map((agent, i) => {
  const slots = agent.slots.slice(-count.value)
  const sum = totals(slots)
  return {
    agent,
    slots,
    sum,
    state: stateOf(agent),
    rate: percent(sum.runs, sum.failed),
    color: agent.color ?? PALETTE[i % PALETTE.length]!,
    cells: filledPattern(agent.id),
  }
}))

// Strips are as long as the longest agent's history, lined up on the right
const cols = computed(() => Math.max(1, ...rows.value.map(r => r.slots.length)))
const slotAt = (slots: HealthSlot[], col: number): HealthSlot | undefined => slots[col - (cols.value - slots.length)]
const times = computed(() => rows.value.find(r => r.slots.length === cols.value)?.slots.map(s => s.time) ?? [])

function barOf(slot?: HealthSlot): HealthBar | null {
  if (!slot) return null
  const rate = slot.runs ? slot.failed / slot.runs : 0
  return { runs: slot.runs, rate, tone: toneOf(rate) }
}
const strips = computed(() => rows.value.map(r => times.value.map((_, col) => barOf(slotAt(r.slots, col)))))
// The folded strip: every run together, coloured after the agent that did worst
const together = computed(() => times.value.map((_, col): HealthBar | null => {
  let runs = 0
  let failed = 0
  let tone: HealthState = 'healthy'
  rows.value.forEach((r, i) => {
    const bar = strips.value[i]![col]
    if (!bar) return
    runs += bar.runs
    failed += slotAt(r.slots, col)!.failed
    if (RANK[bar.tone] > RANK[tone]) tone = bar.tone
  })
  return { runs, rate: runs ? failed / runs : 0, tone }
}))

const all = computed(() => {
  let runs = 0
  let failed = 0
  for (const r of rows.value) {
    runs += r.sum.runs
    failed += r.sum.failed
  }
  return { runs, failed }
})
const worst = computed(() => rows.value.reduce<HealthState>((w, r) => (RANK[r.state] > RANK[w] ? r.state : w), 'healthy'))
const heading = computed(() => props.title ?? titleOf(rows.value.map(r => ({ name: r.agent.name, state: r.state }))))

// ── New bars glide in ──
const newest = computed(() => times.value.at(-1))
const shift = ref(0)
let glide: ReturnType<typeof setTimeout> | undefined
watch(times, (now, before) => {
  const from = before.at(-1)
  if (from == null || newest.value === from) return
  const at = now.indexOf(from)
  const by = at < 0 ? 0 : now.length - 1 - at
  clearTimeout(glide)
  shift.value = by <= 3 && cols.value === before.length ? by : 0
  glide = setTimeout(() => (shift.value = 0), 480)
})

// ── The bar someone is on: a pointer stays on its place, the keyboard on its moment ──
const on = ref<{ col: number } | { time: number } | null>(null)
const active = computed(() => {
  if (!on.value) return undefined
  if ('col' in on.value) return Math.min(on.value.col, cols.value - 1)
  return Math.max(0, times.value.indexOf(on.value.time))
})
const stop = ref(0)

let letGo: ReturnType<typeof setTimeout> | undefined
function colAt(e: PointerEvent) {
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
  return Math.min(cols.value - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * cols.value)))
}
function onPoint(e: PointerEvent) {
  if (moving.value) return
  if (e.type === 'pointermove' && e.pointerType !== 'mouse' && !on.value) return
  clearTimeout(letGo)
  on.value = { col: colAt(e) }
}
function onLeave(e: PointerEvent) {
  clearTimeout(letGo)
  if (e.pointerType === 'mouse') on.value = null
  else letGo = setTimeout(() => (on.value = null), 1600)
}

function goTo(row: number) {
  const next = Math.min(rows.value.length - 1, Math.max(0, row))
  stop.value = next
  const box = scroller.value
  if (box && scrolls.value) {
    if (next * ROW < box.scrollTop) box.scrollTop = next * ROW
    else if ((next + 1) * ROW > box.scrollTop + box.clientHeight) box.scrollTop = (next + 1) * ROW - box.clientHeight
    scrolled.value = box.scrollTop
  }
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-row="${next}"]`)?.focus({ preventScroll: true }))
}
function onKey(e: KeyboardEvent, row: number) {
  const end = cols.value - 1
  const col = active.value
  const to: Record<string, number> = {
    ArrowLeft: col == null ? end : Math.max(0, col - 1),
    ArrowRight: col == null ? end : Math.min(end, col + 1),
    Home: 0,
    End: end,
  }
  if (e.key in to) on.value = { time: times.value[to[e.key]!]! }
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') goTo(row + (e.key === 'ArrowUp' ? -1 : 1))
  else if (e.key === 'Escape' && on.value) on.value = null
  else return
  e.preventDefault()
  e.stopPropagation()
}
function onBlur(e: FocusEvent) {
  const to = e.relatedTarget as HTMLElement | null
  if (on.value && 'time' in on.value && !to?.hasAttribute('data-row')) on.value = null
}
watch(isOpen, () => (on.value = null))
watch(() => rows.value.length, n => (stop.value = Math.min(stop.value, Math.max(0, n - 1))))

// ── Times: written on the client only, as the server may live in another time zone ──
const mounted = ref(false)
const when = computed(() => timeFormat(times.value))
const activeNote = computed(() => {
  if (active.value == null) return ''
  const notes = rows.value.map(r => slotAt(r.slots, active.value!)?.note).filter(Boolean)
  return [...new Set(notes)].join(', ')
})
const tipText = computed(() => {
  if (active.value == null || !mounted.value) return ''
  const time = when.value(times.value[active.value]!)
  return activeNote.value ? `${time} · ${activeNote.value}` : time
})
const tipLeft = ref(0)
watch([tipText, active], () => {
  if (active.value == null || !tip.value) return
  const middle = ((active.value + 0.5) / cols.value) * inner.value
  tipLeft.value = Math.max(0, Math.min(inner.value - tip.value.offsetWidth, middle - tip.value.offsetWidth / 2))
}, { flush: 'post' })

function runsText(slot?: HealthSlot) {
  if (!slot?.runs) return 'No runs'
  return slot.failed ? `${slot.failed.toLocaleString('en-US')} of ${slot.runs.toLocaleString('en-US')} failed` : plural(slot.runs, 'run')
}
function valueText(slots: HealthSlot[]) {
  if (active.value == null || !mounted.value) return 'Now'
  const slot = slotAt(slots, active.value)
  const time = when.value(times.value[active.value]!)
  return [time, slot?.failed ? `${slot.failed} of ${slot.runs} runs failed` : slot?.runs ? `${plural(slot.runs, 'run')}, none failed` : 'no runs', slot?.note].filter(Boolean).join(', ')
}

// ── Size, and the rows in sight ──
const inner = ref(336)
const scrolls = computed(() => rows.value.length > MAX_ROWS)
const scrolled = ref(0)
const shown = computed(() => {
  const list = rows.value.map((row, i) => ({ row, i }))
  if (!scrolls.value) return list
  const first = Math.max(0, Math.floor(scrolled.value / ROW) - 1)
  return list.slice(first, first + MAX_ROWS + 3)
})
const listHeight = computed(() => Math.min(MAX_ROWS, rows.value.length) * ROW)
const more = computed(() => TOP - FOLDED + listHeight.value + 18)

let ro: ResizeObserver | undefined
onMounted(() => {
  mounted.value = true
  ro = new ResizeObserver(([entry]) => {
    if (entry) inner.value = Math.max(40, Math.round((entry.target as HTMLElement).clientWidth) - 24)
  })
  if (root.value) ro.observe(root.value)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  clearTimeout(glide)
  clearTimeout(letGo)
})
</script>

<template>
  <div
    ref="root"
    class="ahlc"
    :data-open="isOpen || undefined"
    :data-moving="moving || undefined"
    :data-scrolls="scrolls || undefined"
    :style="{ ...foldStyle(), '--ahlc-more': `${more}px` }"
  >
    <button
      type="button"
      class="ahlc-head"
      :aria-expanded="agents.length ? isOpen : undefined"
      :aria-controls="bodyId"
      :disabled="!agents.length"
      @click="toggle"
    >
      <span class="ahlc-line">
        <span class="ahlc-tile" :data-state="worst" aria-hidden="true">
          <UIcon :name="STATE_ICON[worst]" class="size-4" />
        </span>
        <span class="ahlc-title" :title="heading" dir="auto"><span :key="heading" class="ahlc-in">{{ heading }}</span></span>
        <span v-if="agents.length" class="ahlc-total">{{ percent(all.runs, all.failed) }}</span>
        <UIcon v-if="agents.length" name="i-lucide-chevron-down" class="ahlc-chev size-3.5" />
      </span>
      <span v-if="agents.length" class="ahlc-facts">
        <span class="ahlc-fact">
          <UIcon name="i-lucide-circle-play" class="mx-[5px] size-3.5" />
          <bdi>{{ plural(all.runs, 'run') }}</bdi>
        </span>
        <span class="ahlc-fact">
          <PixelMark cells="101010101" :size="16" />
          <bdi>{{ plural(agents.length, 'agent') }}</bdi>
        </span>
      </span>
    </button>

    <div v-if="agents.length" class="ahlc-one" aria-hidden="true">
      <HealthStrip :bars="together" :width="inner" :shift="shift" :newest="newest" />
    </div>

    <div v-if="agents.length" :id="bodyId" class="ahlc-body" :inert="!isOpen || undefined">
      <div ref="scroller" class="ahlc-scroll" :style="{ height: `${listHeight}px` }" @scroll="scrolled = ($event.target as HTMLElement).scrollTop">
        <ul class="ahlc-rows" :style="{ height: `${rows.length * ROW}px` }">
          <li
            v-for="{ row, i } in shown"
            :key="row.agent.id"
            class="ahlc-row"
            :aria-setsize="rows.length"
            :aria-posinset="i + 1"
            :style="{ 'top': `${i * ROW}px`, '--ahlc-up': `${ONE - TOP - STRIP - i * ROW + scrolled}px` }"
          >
            <div class="ahlc-text">
              <UIcon v-if="row.agent.logo" :name="row.agent.logo" class="ms-px me-[9px] size-3.5 shrink-0" />
              <PixelMark v-else :cells="row.cells" :color="row.color" :size="16" class="me-2" />
              <span class="ahlc-name" :title="row.agent.name" dir="auto">{{ row.agent.name }}</span>
              <span v-if="row.state !== 'healthy'" class="ahlc-tag" :data-state="row.state">{{ row.state === 'failing' ? 'Failing' : 'Unstable' }}</span>
              <span class="ahlc-nums">
                <span v-if="active != null">{{ runsText(slotAt(row.slots, active)) }}</span>
                <template v-else>
                  <span v-if="row.sum.ms != null">{{ duration(row.sum.ms) }}</span>
                  <b>{{ row.rate }}</b>
                </template>
              </span>
            </div>
            <div
              class="ahlc-strip"
              role="slider"
              :data-row="i"
              :tabindex="i === stop ? 0 : -1"
              :aria-label="`${row.agent.name}, over time`"
              aria-valuemin="0"
              :aria-valuemax="cols - 1"
              :aria-valuenow="active ?? cols - 1"
              :aria-valuetext="valueText(row.slots)"
              @pointerdown="onPoint"
              @pointermove="onPoint"
              @pointerup="$event.pointerType !== 'mouse' && onLeave($event)"
              @pointercancel="onLeave"
              @pointerleave="onLeave"
              @focus="stop = i"
              @blur="onBlur"
              @keydown="onKey($event, i)"
            >
              <HealthStrip :bars="strips[i]!" :width="inner" :active="active" :shift="shift" :newest="newest" />
            </div>
          </li>
        </ul>
      </div>
      <div class="ahlc-foot" dir="ltr" aria-hidden="true">
        <span :class="active != null && 'opacity-0'">{{ mounted && times.length ? when(times[0]!) : '&nbsp;' }}</span>
        <span :class="active != null && 'opacity-0'">Now</span>
        <span ref="tip" class="ahlc-tip" :data-on="active != null || undefined" :style="{ transform: `translateX(${tipLeft}px)` }">{{ tipText }}</span>
      </div>
    </div>

    <span class="sr-only" role="status">{{ heading }}</span>
  </div>
</template>

<style>
.ahlc {
  --ahlc-bg: #fff;
  --ahlc-fg: rgb(0 0 0 / 0.88);
  --ahlc-dim: rgb(0 0 0 / 0.45);
  --ahlc-bar: #efefef;
  --ahlc-lit: rgb(0 0 0 / 0.3);
  --ahlc-blue: rgb(0 96 226 / 0.78);
  --ahlc-green: #5fc88a;
  --ahlc-amber: #f28a2e;
  --ahlc-red: #f04438;
  --ahlc-amber-text: #b45309;
  --ahlc-red-text: #c4320a;
  --ahlc-tint: 10%;
  --ahlc-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --ahlc-lift: 0 0 0 0.5px rgb(0 0 0 / 0.07), 0 1px 2px rgb(0 0 0 / 0.05), 0 8px 20px -10px rgb(0 0 0 / 0.14);
  position: relative;
  width: 360px;
  max-width: 100%;
  height: calc(80px + var(--fold) * var(--ahlc-more));
  margin-inline: auto;
  overflow: hidden;
  border-radius: 16px;
  background: var(--ahlc-bg);
  box-shadow: var(--ahlc-shadow);
  color: var(--ahlc-fg);
  font-size: 13px;
  line-height: 20px;
  transition: box-shadow 0.2s ease;
}
.dark .ahlc, [data-theme="dark"] .ahlc {
  --ahlc-bg: #1c1c1e;
  --ahlc-fg: rgb(255 255 255 / 0.9);
  --ahlc-dim: rgb(255 255 255 / 0.46);
  --ahlc-bar: #2e2e30;
  --ahlc-lit: rgb(255 255 255 / 0.32);
  --ahlc-blue: rgb(77 141 255 / 0.85);
  --ahlc-green: #7dcf9f;
  --ahlc-amber: #f2a15c;
  --ahlc-red: #ff6b5f;
  --ahlc-amber-text: #f2a15c;
  --ahlc-red-text: #ff8a7a;
  --ahlc-tint: 14%;
  --ahlc-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --ahlc-lift: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4), 0 10px 24px -10px rgb(0 0 0 / 0.6);
}
.ahlc:not([data-open]):has(.ahlc-head:enabled:hover) { box-shadow: var(--ahlc-lift); }

.ahlc-head {
  position: absolute;
  inset: 0 0 auto;
  z-index: 1;
  display: block;
  width: 100%;
  height: 80px;
  padding: 12px;
  border-radius: 16px;
  text-align: start;
  cursor: pointer;
  outline: none;
}
.ahlc-head:disabled { cursor: default; }
.ahlc-head:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -2px; }
.ahlc-line {
  display: flex;
  align-items: center;
  height: 24px;
}
.ahlc-tile {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 24px;
  height: 24px;
  margin-inline-end: 10px;
  border-radius: 7px;
  color: var(--ahlc-tone);
  background: color-mix(in srgb, var(--ahlc-tone) var(--ahlc-tint), transparent);
  transition: color 0.3s ease, background-color 0.3s ease;
}
[data-state="healthy"].ahlc-tile { --ahlc-tone: var(--ahlc-green); }
[data-state="unstable"].ahlc-tile { --ahlc-tone: var(--ahlc-amber); }
[data-state="failing"].ahlc-tile { --ahlc-tone: var(--ahlc-red); }
/* The outline icons filled in, with their inner stroke cut out in the tile's colour */
.ahlc-tile path { fill: currentColor; }
.ahlc-tile[data-state="healthy"] path:nth-child(2) { fill: none; stroke: color-mix(in srgb, var(--ahlc-tone) var(--ahlc-tint), var(--ahlc-bg)); }
.ahlc-tile > * { grid-area: 1 / 1; }
.ahlc-tile:not([data-state="healthy"])::after {
  content: '';
  grid-area: 1 / 1;
  width: 1.75px;
  height: 7px;
  margin-top: 2px;
  border-radius: 1px;
  background: linear-gradient(var(--ahlc-bg) 4.25px, transparent 4.25px 5.25px, var(--ahlc-bg) 5.25px);
}
.ahlc-title {
  flex: 1 1 0;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}
.ahlc-total {
  flex-shrink: 0;
  margin-inline-start: 10px;
  font-size: 12px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.ahlc-chev {
  flex-shrink: 0;
  margin-inline-start: 6px;
  color: var(--ahlc-dim);
  transition: rotate 0.3s cubic-bezier(0.22, 1, 0.36, 1), color 0.15s ease;
}
.ahlc[data-open] .ahlc-chev { rotate: 180deg; }
.ahlc-head:hover .ahlc-chev { color: var(--ahlc-fg); }
/* Names read in their own direction, but line up with the card */
.ahlc [dir="auto"] { text-align: -webkit-match-parent; text-align: match-parent; }
.ahlc-in { animation: ahlc-in 0.3s cubic-bezier(0.22, 1, 0.36, 1); }

.ahlc-facts {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  height: 24px;
  align-items: center;
  font-size: 12px;
  color: var(--ahlc-dim);
  opacity: clamp(0, (var(--fold) - 0.4) * 2, 1);
}
.ahlc-fact { display: flex; align-items: center; gap: 5px; white-space: nowrap; font-variant-numeric: tabular-nums; }

.ahlc-one {
  position: absolute;
  top: 48px;
  left: 12px;
  pointer-events: none;
  opacity: clamp(0, 1 - var(--fold) * 9, 1);
}
.ahlc[data-open]:not([data-moving]) .ahlc-one { visibility: hidden; }

.ahlc-body { position: absolute; inset: 76px 0 auto; }
.ahlc:not([data-open], [data-moving]) .ahlc-body { visibility: hidden; }
.ahlc[data-scrolls] .ahlc-scroll { overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: thin; }
.ahlc-rows { position: relative; margin: 0; padding: 0; list-style: none; }
.ahlc-row { position: absolute; inset-inline: 12px; height: 56px; }
.ahlc-text {
  display: flex;
  align-items: center;
  height: 20px;
  margin-top: 0;
}
.ahlc-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ahlc-tag {
  flex-shrink: 0;
  height: 18px;
  margin-inline-start: 8px;
  padding-inline: 6px;
  border-radius: 5px;
  font-size: 11px;
  line-height: 18px;
  font-weight: 500;
  color: var(--ahlc-tone);
}
.ahlc-tag[data-state="unstable"] { --ahlc-tone: var(--ahlc-amber-text); background: color-mix(in srgb, var(--ahlc-amber) var(--ahlc-tint), transparent); }
.ahlc-tag[data-state="failing"] { --ahlc-tone: var(--ahlc-red-text); background: color-mix(in srgb, var(--ahlc-red) var(--ahlc-tint), transparent); }
.ahlc-nums {
  display: flex;
  flex-shrink: 0;
  gap: 10px;
  margin-inline-start: auto;
  padding-inline-start: 10px;
  font-size: 12px;
  color: var(--ahlc-dim);
  font-variant-numeric: tabular-nums;
}
.ahlc-nums b { font-weight: 500; color: var(--ahlc-fg); }
.ahlc-strip {
  position: relative;
  height: 16px;
  margin-top: 6px;
  border-radius: 2px;
  outline: none;
  touch-action: pan-y;
  -webkit-user-select: none;
  user-select: none;
}
/* A little more to hit than the bars show */
.ahlc-strip::after { content: ''; position: absolute; inset: -4px 0; }
.ahlc-strip:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 3px; }
.ahlc-svg { display: block; overflow: visible; pointer-events: none; }
.ahlc-idle { fill: var(--ahlc-bar); }
.ahlc-lit { fill: var(--ahlc-lit); }
.ahlc-unstable { fill: var(--ahlc-amber); }
.ahlc-failing { fill: var(--ahlc-red); }
.ahlc-bad { transition: opacity 0.14s ease; }
.ahlc-bad[data-back] { opacity: 0.42; }

.ahlc-foot {
  position: relative;
  display: flex;
  justify-content: space-between;
  height: 14px;
  margin: -8px 12px 0;
  font-size: 11px;
  line-height: 14px;
  white-space: nowrap;
  color: var(--ahlc-dim);
}
.ahlc-foot > span { transition: opacity 0.12s ease; }
.ahlc-foot > .ahlc-tip {
  position: absolute;
  top: 0;
  left: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  color: color-mix(in srgb, var(--ahlc-fg) 75%, transparent);
  opacity: 0;
}
.ahlc-foot > .ahlc-tip[data-on] { opacity: 1; }

/* On the way: strips glide between the one strip and their rows, out of focus while they are fast */
.ahlc[data-moving] .ahlc-strip {
  transform: translateY(calc((1 - var(--fold)) * var(--ahlc-up)));
  opacity: clamp(0, var(--fold) * 9, 1);
  filter: blur(var(--fold-blur));
}
.ahlc[data-moving] :is(.ahlc-text, .ahlc-foot) {
  opacity: clamp(0, (var(--fold) - 0.5) * 2.2, 1);
  transform: translateY(calc((1 - var(--fold)) * -10px));
  filter: blur(calc((1 - var(--fold)) * 8px));
}
.ahlc[data-moving] .ahlc-facts { filter: blur(calc((1 - var(--fold)) * 5px)); }

.ahlc-glide { animation: ahlc-glide 0.42s cubic-bezier(0.22, 1, 0.36, 1); }
.ahlc-fresh { transform-box: fill-box; transform-origin: 50% 100%; animation: ahlc-grow 0.42s cubic-bezier(0.22, 1, 0.36, 1); }
@keyframes ahlc-glide { from { transform: translateX(var(--ahlc-shift)); } }
@keyframes ahlc-grow { from { transform: scaleY(0); opacity: 0; } }
@keyframes ahlc-in { from { opacity: 0; filter: blur(3px); } }

@media (prefers-reduced-motion: reduce) {
  .ahlc, .ahlc * { animation: none !important; transition: none !important; }
}
</style>
