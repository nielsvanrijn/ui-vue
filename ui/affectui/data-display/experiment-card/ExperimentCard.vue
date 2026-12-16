<script lang="ts">
export type ExperimentTone = 'red' | 'amber' | 'green' | 'blue' | 'violet' | 'gray'
export interface ExperimentMetric {
  id: string
  label: string
  format?: (n: number) => string
  /** A drop counts as the lead, e.g. bounce rate or latency */
  lowerIsBetter?: boolean
}
export interface ExperimentVariant {
  id: string
  /** Short letter in the badge, e.g. "B" */
  key: string
  name: string
  /** One number per metric id */
  values: Record<string, number>
  /** The baseline; the first variant when none is marked */
  control?: boolean
  visitors?: number
  /** Per metric id, in percent */
  confidence?: Record<string, number>
  /** Any CSS color */
  color?: string
}
export interface ExperimentAction {
  label: string | ((variant: ExperimentVariant) => string)
  onClick: (variant: ExperimentVariant) => void
}

const TONE: Record<ExperimentTone, string> = {
  red: 'bg-red-500/10 text-red-600 dark:text-red-400',
  amber: 'bg-amber-500/12 text-amber-700 dark:text-amber-400',
  green: 'bg-green-500/10 text-green-700 dark:text-green-400',
  blue: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  violet: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
  gray: 'bg-elevated text-muted',
}
const CONTROL_COLOR = '#a1a1aa'
const PALETTE = ['#3b82f6', '#a855f7', '#f59e0b', '#14b8a6', '#ec4899']

const plain = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 })
function pct(n: number) {
  const s = `${Math.abs(n).toFixed(1)}%`
  return n > 0 ? `+${s}` : n < 0 ? `−${s}` : s
}
const ease = (t: number) => 1 - (1 - t) ** 3
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface ExperimentCardProps {
  title: string
  variants: ExperimentVariant[]
  metrics: ExperimentMetric[]
  /** Controlled metric id, for v-model:metric */
  metric?: string
  defaultMetric?: string
  /** Controlled winner id, for v-model:winner */
  winner?: string | null
  defaultWinner?: string | null
  status?: { label: string, tone?: ExperimentTone }
  /** Short text next to the status, e.g. "Day 9 of 14" */
  note?: string
  /** The button in the last row once a winner is picked */
  action?: ExperimentAction
  /** The last row while nothing is hovered or picked */
  hint?: string
  /** Hover opens under the mouse; taps and the keyboard always toggle */
  trigger?: 'hover' | 'click'
  /** Controlled open state, for v-model:open */
  open?: boolean
  defaultOpen?: boolean
}

const props = withDefaults(defineProps<ExperimentCardProps>(), {
  metric: undefined,
  winner: undefined,
  defaultWinner: null,
  hint: 'Pick a winner',
  trigger: 'hover',
  open: undefined,
  defaultOpen: false,
})
const emit = defineEmits<{
  'update:metric': [id: string]
  'update:winner': [id: string | null]
  'update:open': [open: boolean]
}>()
defineSlots<{ hint?: () => unknown }>()

const id = useId()
const root = ref<HTMLElement>()
const head = ref<HTMLButtonElement>()

// Controlled or not
const metricState = ref(props.defaultMetric ?? props.metrics[0]?.id ?? '')
const metricId = computed(() => props.metric ?? metricState.value)
const metric = computed(() => props.metrics.find(m => m.id === metricId.value) ?? props.metrics[0])
function setMetric(next: string) {
  if (props.metric === undefined) metricState.value = next
  emit('update:metric', next)
}
const winnerState = ref<string | null>(props.defaultWinner)
const winnerId = computed(() => (props.winner === undefined ? winnerState.value : props.winner))
function setWinner(next: string | null) {
  if (props.winner === undefined) winnerState.value = next
  emit('update:winner', next)
}
const openState = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? openState.value)
function setOpen(next: boolean) {
  if (next === isOpen.value) return
  if (props.open === undefined) openState.value = next
  emit('update:open', next)
}

const controlIndex = computed(() => Math.max(0, props.variants.findIndex(v => v.control)))
const colors = computed(() => {
  let k = 0
  return props.variants.map((v, i) => v.color ?? (i === controlIndex.value ? CONTROL_COLOR : PALETTE[k++ % PALETTE.length]!))
})

// Every number rolls in one shared tween when the metric or the data changes
const target = computed(() => props.variants.map(v => v.values[metricId.value] ?? 0))
const shown = ref<number[]>([...target.value])
let raf = 0
watch(target, (to) => {
  const from = shown.value.length === to.length ? [...shown.value] : [...to]
  cancelAnimationFrame(raf)
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    shown.value = [...to]
    return
  }
  const start = performance.now()
  const step = (t: number) => {
    const k = ease(Math.min(1, (t - start) / 420))
    shown.value = to.map((v, i) => from[i]! + (v - from[i]!) * k)
    if (k < 1) raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
})
onBeforeUnmount(() => cancelAnimationFrame(raf))

const fmt = (n: number) => (metric.value?.format ?? plain)(n)
const changeOf = (values: number[], i: number) => {
  const base = values[controlIndex.value] ?? 0
  return base ? ((values[i]! - base) / base) * 100 : 0
}
const good = (change: number) => (metric.value?.lowerIsBetter ? change < 0 : change > 0)

const rows = computed(() => {
  const max = Math.max(...shown.value, 0)
  const min = Math.min(...shown.value)
  return props.variants.map((v, i) => {
    const change = changeOf(shown.value, i)
    return {
      v,
      color: colors.value[i]!,
      control: i === controlIndex.value,
      value: fmt(shown.value[i]!),
      change,
      changeText: pct(change),
      tone: i === controlIndex.value ? 'base' : Math.abs(change) < 0.05 ? 'flat' : good(change) ? 'good' : 'bad',
      share: max > 0 ? Math.max(0, shown.value[i]!) / max : 0,
      // The head chart spreads the values out so small differences still show
      column: max > min ? 0.35 + 0.65 * ((shown.value[i]! - min) / (max - min)) : 1,
    }
  })
})

// The variant ahead of the control on this metric, if any
const leader = computed(() => {
  let best = -1
  let bestScore = 0
  target.value.forEach((_, i) => {
    if (i === controlIndex.value) return
    const c = changeOf(target.value, i)
    const score = metric.value?.lowerIsBetter ? -c : c
    if (score > bestScore) {
      bestScore = score
      best = i
    }
  })
  return best < 0 ? null : rows.value[best]!
})
const control = computed(() => props.variants[controlIndex.value])
const headLabel = computed(() => {
  const lead = leader.value ? `${leader.value.v.name} ahead, ${leader.value.changeText} on ${metric.value?.label}` : `No variant ahead of ${control.value?.name}`
  return [props.title, props.status?.label, props.note, lead].filter(Boolean).join('. ')
})

// Hover links rows and head columns
const hovered = ref<string | null>(null)
const picked = computed(() => props.variants.find(v => v.id === winnerId.value) ?? null)
const hoveredRow = computed(() => rows.value.find(r => r.v.id === hovered.value) ?? null)

function toggleWinner(v: ExperimentVariant) {
  setWinner(winnerId.value === v.id ? null : v.id)
}

const actionLabel = computed(() => {
  if (!picked.value || !props.action) return ''
  const l = props.action.label
  return typeof l === 'function' ? l(picked.value) : l
})

// Last row: hovered variant, the pick, or the hint
const footKey = computed(() => (hoveredRow.value ? `h-${hoveredRow.value.v.id}` : picked.value ? `p-${picked.value.id}` : 'hint'))
const hoverLine = computed(() => {
  const r = hoveredRow.value
  if (!r) return ''
  const parts: string[] = []
  if (r.v.visitors != null) parts.push(`${r.v.visitors.toLocaleString('en-US')} visitors`)
  const conf = r.v.confidence?.[metricId.value]
  if (r.control) parts.push('baseline')
  else if (conf != null) parts.push(`${conf}% confidence`)
  return parts.join(' · ')
})
const announce = computed(() => (picked.value ? `${picked.value.name} picked` : ''))

// Metric switch: a radio group with roving focus
const metricEls = ref<HTMLButtonElement[]>([])
function onMetricKey(e: KeyboardEvent, i: number) {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
  e.preventDefault()
  const n = props.metrics.length
  const next = (i + (e.key === 'ArrowRight' ? 1 : -1) + n) % n
  setMetric(props.metrics[next]!.id)
  nextTick(() => metricEls.value[next]?.focus())
}

// Opening
let leaveTimer: ReturnType<typeof setTimeout> | undefined
function onEnter(e: PointerEvent) {
  if (e.pointerType !== 'mouse' || props.trigger !== 'hover') return
  clearTimeout(leaveTimer)
  setOpen(true)
}
function onLeave(e: PointerEvent) {
  hovered.value = null
  if (e.pointerType !== 'mouse' || props.trigger !== 'hover') return
  leaveTimer = setTimeout(() => {
    if (!root.value?.contains(document.activeElement) || document.activeElement === head.value) setOpen(false)
  }, 160)
}
function onHeadClick(e: MouseEvent) {
  // A mouse already opened it by hovering; taps and keys toggle
  if (props.trigger === 'hover' && (e as PointerEvent).pointerType === 'mouse') setOpen(true)
  else setOpen(!isOpen.value)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && isOpen.value) {
    e.preventDefault()
    setOpen(false)
    head.value?.focus()
  }
}
function onOutside(e: PointerEvent) {
  if (isOpen.value && root.value && !root.value.contains(e.target as Node)) setOpen(false)
}
onMounted(() => document.addEventListener('pointerdown', onOutside))
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onOutside)
  clearTimeout(leaveTimer)
})

const chipClass = (tone: string) => ({
  base: 'bg-elevated text-muted',
  flat: 'bg-elevated text-muted',
  good: 'bg-green-500/10 text-green-700 dark:text-green-400',
  bad: 'bg-red-500/10 text-red-600 dark:text-red-400',
}[tone])
const tint = (c: string, p = 14) => `color-mix(in oklab, ${c} ${p}%, transparent)`
</script>

<template>
  <div
    ref="root"
    class="exc @container w-full max-w-[340px] overflow-hidden rounded-xl bg-default text-[13px]/5 text-default shadow-xs ring ring-default"
    @pointerenter="onEnter"
    @pointerleave="onLeave"
    @keydown="onKey"
  >
    <button
      ref="head"
      type="button"
      class="flex w-full items-center gap-2.5 p-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ui-border-inverted)/40"
      :aria-expanded="isOpen"
      :aria-controls="`${id}-body`"
      :aria-label="headLabel"
      @click="onHeadClick"
    >
      <span class="flex size-9 shrink-0 items-end justify-center gap-[3px] rounded-lg bg-elevated/50 pb-[7px] ring ring-default" aria-hidden="true">
        <span
          v-for="r in rows"
          :key="r.v.id"
          class="exc-col rounded-[1.5px]"
          :style="{
            height: `${Math.round(r.column * 20)}px`,
            width: hovered === r.v.id ? '9px' : '6px',
            background: r.color,
            opacity: hovered && hovered !== r.v.id ? 0.35 : 1,
          }"
          @pointerenter="hovered = r.v.id"
          @pointerleave="hovered = null"
        />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block truncate text-[13px]/5 font-medium text-highlighted">{{ title }}</span>
        <span class="mt-0.5 flex min-w-0 items-center gap-2 text-xs">
          <span v-if="status" class="inline-flex h-5 shrink-0 items-center gap-1.5 rounded-md px-1.5 font-medium" :class="TONE[status.tone ?? 'gray']">
            <span class="size-1.5 rounded-full bg-current" />{{ status.label }}
          </span>
          <span v-if="note" class="truncate text-muted @max-[300px]:hidden">{{ note }}</span>
        </span>
      </span>
      <span
        class="inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium tabular-nums"
        :class="leader ? chipClass('good') : chipClass('flat')"
      >
        <template v-if="leader">
          {{ leader.v.key }}
          <UIcon :name="leader.change >= 0 ? 'i-lucide-trending-up' : 'i-lucide-trending-down'" class="size-3.5" />
          {{ leader.changeText }}
        </template>
        <template v-else>{{ control?.key }} leads</template>
      </span>
    </button>

    <div :id="`${id}-body`" class="exc-body grid" :data-open="isOpen ? '' : undefined" :inert="!isOpen">
      <div class="min-h-0 overflow-hidden">
        <div
          v-if="metrics.length > 1"
          role="radiogroup"
          aria-label="Metric"
          class="flex gap-1 px-3 pt-1 @max-[300px]:gap-0.5"
        >
          <button
            v-for="(m, i) in metrics"
            :key="m.id"
            ref="metricEls"
            type="button"
            role="radio"
            :aria-checked="m.id === metricId"
            :tabindex="m.id === metricId ? 0 : -1"
            class="exc-chip h-7 rounded-md px-3 text-[13px] font-medium outline-none ring ring-inset focus-visible:ring-2 focus-visible:ring-(--ui-border-inverted)/40 pointer-coarse:h-9 @max-[300px]:px-2"
            :class="m.id === metricId ? 'bg-elevated font-medium text-highlighted ring-accented/70' : 'text-muted ring-default hover:text-default'"
            @click="setMetric(m.id)"
            @keydown="onMetricKey($event, i)"
          >
            {{ m.label }}
          </button>
        </div>

        <div role="radiogroup" aria-label="Pick a winner" class="grid gap-0 px-1.5 pt-2 pb-2.5">
          <div
            v-for="r in rows"
            :key="r.v.id"
            role="radio"
            tabindex="0"
            :aria-checked="winnerId === r.v.id"
            :aria-label="`${r.v.name}: ${r.value}, ${r.control ? 'baseline' : `${r.changeText} against ${control?.name}`}`"
            class="exc-row cursor-pointer rounded-lg px-1.5 pt-1.5 pb-[7px] outline-none ring-inset focus-visible:ring-2 focus-visible:ring-(--ui-border-inverted)/40 pointer-coarse:py-2.5"
            :class="[
              winnerId === r.v.id ? 'bg-blue-500/8 ring ring-blue-500/40 dark:bg-blue-500/15' : hovered === r.v.id && 'bg-elevated/70',
              hovered && hovered !== r.v.id && winnerId !== r.v.id && 'opacity-40',
            ]"
            @pointerenter="hovered = r.v.id"
            @pointerleave="hovered = null"
            @click="toggleWinner(r.v)"
            @keydown.space.prevent="toggleWinner(r.v)"
            @keydown.enter.prevent="toggleWinner(r.v)"
          >
            <div class="flex h-6 items-center gap-2">
              <span
                class="exc-key grid size-5 shrink-0 place-items-center rounded-[5px] text-[11px] leading-none font-medium"
                :style="winnerId === r.v.id ? { background: '#3b82f6', color: '#fff' } : r.control ? undefined : { background: tint(r.color), color: r.color }"
                :class="winnerId !== r.v.id && r.control && 'bg-elevated text-dimmed'"
                aria-hidden="true"
              >
                <svg v-if="winnerId === r.v.id" viewBox="0 0 12 12" class="exc-check size-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.8 6.3 5 8.4 9.3 3.8" /></svg>
                <template v-else>{{ r.v.key }}</template>
              </span>
              <span class="min-w-0 flex-1 truncate text-highlighted">{{ r.v.name }}</span>
              <span class="shrink-0 font-medium tabular-nums text-highlighted">{{ r.value }}</span>
              <span class="inline-flex h-5 min-w-12 shrink-0 items-center justify-center rounded-md px-1.5 text-[11px]/5 font-medium tabular-nums" :class="chipClass(r.tone)">
                {{ r.control ? 'Base' : r.changeText }}
              </span>
            </div>
            <div class="mt-[7px] ml-7 h-[3px] overflow-hidden rounded-full bg-elevated">
              <div class="exc-bar h-full origin-left rounded-full" :style="{ transform: `scaleX(${r.share})`, background: r.color }" />
            </div>
          </div>
        </div>

        <div class="flex min-h-11 items-center gap-2 border-t border-default py-2 pr-2 pl-3 text-xs">
          <Transition name="exc-swap" mode="out-in">
            <span v-if="hoveredRow" :key="footKey" class="min-w-0 flex-1 truncate text-dimmed">
              <span class="font-medium text-muted">{{ hoveredRow.v.key }}</span><template v-if="hoverLine"> · {{ hoverLine }}</template>
            </span>
            <span v-else-if="picked" :key="footKey" class="min-w-0 flex-1 truncate text-muted">
              <span class="font-medium text-highlighted">{{ picked.name }}</span> picked
            </span>
            <span v-else key="hint" class="min-w-0 flex-1 truncate text-dimmed"><slot name="hint">{{ hint }}</slot></span>
          </Transition>
          <Transition name="exc-pop">
            <button
              v-if="picked && action"
              type="button"
              class="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md bg-inverted px-2.5 text-[13px] font-medium text-inverted outline-none focus-visible:ring-2 focus-visible:ring-(--ui-border-inverted)/40 focus-visible:ring-offset-1"
              @click="action.onClick(picked)"
            >
              {{ actionLabel }}
              <UIcon name="i-lucide-arrow-right" class="size-3.5" />
            </button>
          </Transition>
        </div>
      </div>
    </div>
    <span class="sr-only" aria-live="polite">{{ isOpen ? announce : '' }}</span>
  </div>
</template>

<style>
.exc-body { grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease; }
.exc-body[data-open] { grid-template-rows: 1fr; opacity: 1; }
.exc-col { transition: height 420ms cubic-bezier(0.22, 1, 0.36, 1), width 200ms ease, opacity 200ms ease; }
.exc-bar { transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1); }
.exc-row { transition: opacity 180ms ease, background-color 160ms ease; }
.exc-chip { transition: background-color 120ms steps(2, end), color 120ms ease; }
.exc-check path { stroke-dasharray: 12; stroke-dashoffset: 12; animation: exc-draw 260ms cubic-bezier(0.22, 1, 0.36, 1) forwards; }
.exc-swap-enter-active, .exc-swap-leave-active { transition: opacity 140ms ease; }
.exc-swap-enter-from, .exc-swap-leave-to { opacity: 0; }
.exc-pop-enter-active { transition: opacity 200ms ease, transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.exc-pop-leave-active { transition: opacity 120ms ease, transform 120ms ease; }
.exc-pop-enter-from, .exc-pop-leave-to { opacity: 0; transform: scale(0.85); }
@keyframes exc-draw { to { stroke-dashoffset: 0; } }
@media (prefers-reduced-motion: reduce) {
  .exc *, .exc-body, .exc-swap-enter-active, .exc-swap-leave-active, .exc-pop-enter-active, .exc-pop-leave-active { transition: none !important; }
  .exc-check path { animation: none; stroke-dashoffset: 0; }
}
</style>
