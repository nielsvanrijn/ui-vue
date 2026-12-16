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

const CONTROL_COLOR = 'var(--exc-control)'
const PALETTE = ['var(--exc-c1)', 'var(--exc-c2)', 'var(--exc-c3)', 'var(--exc-c4)', 'var(--exc-c5)']

const plain = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 })
function pct(n: number) {
  const s = `${Math.abs(n).toFixed(1)}%`
  return n > 0 ? `+${s}` : n < 0 ? `−${s}` : s
}
const ease = (t: number) => 1 - (1 - t) ** 4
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

// The numbers roll in one shared tween; bars and columns glide by CSS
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
    const k = ease(Math.min(1, (t - start) / 600))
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
  const vals = target.value
  const max = Math.max(...vals, 0)
  const min = Math.min(...vals)
  return props.variants.map((v, i) => {
    const change = changeOf(vals, i)
    return {
      v,
      color: colors.value[i]!,
      control: i === controlIndex.value,
      value: fmt(shown.value[i] ?? vals[i]!),
      change,
      changeText: pct(change),
      tone: i === controlIndex.value ? 'base' : Math.abs(change) < 0.05 ? 'base' : good(change) ? 'good' : 'bad',
      share: max > 0 ? Math.max(0, vals[i]!) / max : 0,
      // The head chart spreads the values out so small differences still show
      column: max > min ? 0.38 + 0.62 * ((vals[i]! - min) / (max - min)) : 1,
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
// Head columns dim around the hovered or picked variant
const focusId = computed(() => hovered.value ?? winnerId.value)

function toggleWinner(v: ExperimentVariant) {
  setWinner(winnerId.value === v.id ? null : v.id)
}

const actionLabel = computed(() => {
  if (!picked.value || !props.action) return ''
  const l = props.action.label
  return typeof l === 'function' ? l(picked.value) : l
})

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

// Metric switch: a radio group with roving focus and one sliding fill
const metricEls = ref<HTMLButtonElement[]>([])
const fill = ref({ x: 0, w: 0 })
function placeFill() {
  const i = props.metrics.findIndex(m => m.id === metricId.value)
  const el = metricEls.value[i]
  if (el) fill.value = { x: el.offsetLeft, w: el.offsetWidth }
}
watch(metricId, () => nextTick(placeFill))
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
let ro: ResizeObserver | undefined
onMounted(() => {
  document.addEventListener('pointerdown', onOutside)
  placeFill()
  ro = new ResizeObserver(placeFill)
  if (metricEls.value[0]?.parentElement) ro.observe(metricEls.value[0].parentElement)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onOutside)
  clearTimeout(leaveTimer)
  ro?.disconnect()
})

const tint = (c: string, p = 14) => `color-mix(in srgb, ${c} ${p}%, transparent)`
const keyInk = (c: string) => `color-mix(in srgb, ${c} var(--exc-key-p), var(--exc-key-to))`
</script>

<template>
  <div
    ref="root"
    class="exc w-full max-w-[340px] rounded-[10px] text-[13px]/5"
    @pointerenter="onEnter"
    @pointerleave="onLeave"
    @keydown="onKey"
  >
    <button
      ref="head"
      type="button"
      class="exc-head flex w-full items-center gap-2.5 rounded-[10px] p-3 text-left outline-none"
      :aria-expanded="isOpen"
      :aria-controls="`${id}-body`"
      :aria-label="headLabel"
      @click="onHeadClick"
    >
      <span class="exc-tile flex size-9 shrink-0 items-end gap-[3px] overflow-hidden rounded-lg pt-[7px] pr-1.5 pb-1.5 pl-1.5" aria-hidden="true">
        <span
          v-for="r in rows"
          :key="r.v.id"
          class="exc-col w-1.5 rounded-[1.5px]"
          :style="{
            height: `${r.column * 23}px`,
            background: r.color,
            opacity: focusId && focusId !== r.v.id ? (hovered ? 0.3 : 0.35) : 1,
            transform: hovered === r.v.id ? 'scaleX(1.25)' : undefined,
          }"
          @pointerenter="hovered = r.v.id"
          @pointerleave="hovered = null"
        />
      </span>
      <span class="grid min-w-0 flex-1 grid-rows-[20px_20px]">
        <span class="exc-strong truncate font-medium">{{ title }}</span>
        <span class="exc-dim flex min-w-0 items-center gap-1.5 overflow-hidden text-xs/4">
          <span v-if="status" class="inline-flex h-5 shrink-0 items-center gap-[5px] rounded-[5px] pr-1.5 pl-[5px] font-medium" :class="`exc-tone-${status.tone ?? 'gray'}`">
            <svg viewBox="0 0 10 10" class="size-2.5" aria-hidden="true"><circle cx="5" cy="5" r="4.5" fill="currentColor" opacity=".22" /><circle cx="5" cy="5" r="2.25" fill="currentColor" /></svg>
            <span class="truncate">{{ status.label }}</span>
          </span>
          <span v-if="note" class="exc-note truncate">{{ note }}</span>
        </span>
      </span>
      <span
        :key="`${metricId}-${leader?.v.id ?? ''}`"
        class="exc-lead inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-[7px] text-xs/4 font-medium tabular-nums"
        :class="leader ? 'exc-tone-good' : 'exc-tone-base'"
      >
        <template v-if="leader">
          <b class="font-medium">{{ leader.v.key }}</b>
          <UIcon :name="leader.change >= 0 ? 'i-lucide-trending-up' : 'i-lucide-trending-down'" class="size-3" />
          {{ leader.changeText }}
        </template>
        <template v-else>{{ control?.key }} leads</template>
      </span>
    </button>

    <div :id="`${id}-body`" class="exc-fold grid" :data-open="isOpen ? '' : undefined" :inert="!isOpen">
      <div class="min-h-0 overflow-hidden">
        <div class="-mt-[3px] px-3 pb-2.5">
          <div
            v-if="metrics.length > 1"
            role="radiogroup"
            aria-label="Metric"
            class="exc-switch relative -mx-[3px] flex gap-1 overflow-auto p-[3px]"
          >
            <span class="exc-fill absolute top-[3px] left-0 h-7 rounded-md" :style="{ width: `${fill.w}px`, transform: `translateX(${fill.x}px)` }" aria-hidden="true" />
            <button
              v-for="(m, i) in metrics"
              :key="m.id"
              ref="metricEls"
              type="button"
              role="radio"
              :aria-checked="m.id === metricId"
              :tabindex="m.id === metricId ? 0 : -1"
              class="exc-metric relative h-7 shrink-0 rounded-md px-2.5 py-1 text-[13px]/5 font-medium outline-none pointer-coarse:h-9"
              :data-on="m.id === metricId ? '' : undefined"
              @click="setMetric(m.id)"
              @keydown="onMetricKey($event, i)"
            >
              {{ m.label }}
            </button>
          </div>

          <div role="radiogroup" aria-label="Pick a winner" class="mt-[5px] grid gap-0.5">
            <div
              v-for="r in rows"
              :key="r.v.id"
              role="radio"
              tabindex="0"
              :aria-checked="winnerId === r.v.id"
              :aria-label="`${r.v.name}: ${r.value}, ${r.control ? 'baseline' : `${r.changeText} against ${control?.name}`}`"
              class="exc-row -mx-1.5 grid cursor-pointer grid-cols-[20px_minmax(0,1fr)_auto_auto] grid-rows-[20px_3px] items-center gap-x-2 gap-y-1.5 rounded-md px-1.5 pt-[7px] pb-2 outline-none pointer-coarse:py-2.5"
              :data-picked="winnerId === r.v.id ? '' : undefined"
              :data-hover="hovered === r.v.id ? '' : undefined"
              :data-dim="hovered && hovered !== r.v.id ? '' : undefined"
              @pointerenter="hovered = r.v.id"
              @pointerleave="hovered = null"
              @click="toggleWinner(r.v)"
              @keydown.space.prevent="toggleWinner(r.v)"
              @keydown.enter.prevent="toggleWinner(r.v)"
            >
              <span
                class="exc-key relative grid size-5 place-items-center rounded-[5px] px-1 text-[11px]/[11px] font-medium"
                :style="winnerId === r.v.id ? { background: r.color, color: 'var(--exc-on-pick)' } : { background: tint(r.color), color: keyInk(r.color) }"
                aria-hidden="true"
              >
                <span class="exc-key-l" :data-off="winnerId === r.v.id ? '' : undefined">{{ r.v.key }}</span>
                <svg viewBox="0 0 12 12" class="exc-key-c absolute size-3" :data-on="winnerId === r.v.id ? '' : undefined" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6.2 5 8.2 9 3.8" /></svg>
              </span>
              <span class="truncate">{{ r.v.name }}</span>
              <span class="exc-strong font-medium tabular-nums">{{ r.value }}</span>
              <span class="exc-chip inline-flex h-5 min-w-[50px] items-center justify-center rounded-[5px] px-1.5 text-[11px]/5 font-medium tabular-nums" :class="`exc-tone-${r.tone}`">
                {{ r.control ? 'Base' : r.changeText }}
              </span>
              <span class="exc-track col-span-3 col-start-2 h-[3px] overflow-hidden rounded-[1.5px]">
                <span class="exc-bar block h-full origin-left rounded-[1.5px]" :style="{ transform: `scaleX(${r.share})`, background: r.color }" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="exc-fold grid" :data-open="isOpen ? '' : undefined" :inert="!isOpen">
      <div class="min-h-0 overflow-hidden">
        <div class="exc-foot flex h-11 items-center gap-2 border-t pr-2 pl-3">
          <span class="exc-dim min-w-0 flex-1 truncate text-xs/4 tabular-nums">
            <span :key="footKey" class="exc-in inline-block max-w-full truncate align-top">
              <template v-if="hoveredRow"><b class="exc-fg font-medium">{{ hoveredRow.v.key }}</b><template v-if="hoverLine"> · {{ hoverLine }}</template></template>
              <template v-else-if="picked"><b class="exc-fg font-medium">{{ picked.name }}</b> picked</template>
              <slot v-else name="hint">{{ hint }}</slot>
            </span>
          </span>
          <Transition name="exc-pop">
            <button
              v-if="picked && action"
              type="button"
              class="exc-ship inline-flex h-7 shrink-0 items-center gap-1 rounded-md pr-[7px] pl-2.5 text-[13px]/5 font-medium outline-none"
              @click="action.onClick(picked)"
            >
              <span>{{ actionLabel }}</span>
              <UIcon name="i-lucide-arrow-right" class="size-4" />
            </button>
          </Transition>
        </div>
      </div>
    </div>
    <span class="sr-only" aria-live="polite">{{ isOpen ? announce : '' }}</span>
  </div>
</template>

<style>
.exc {
  --exc-card: #fff;
  --exc-fg: rgb(0 0 0 / 0.88);
  --exc-strong: #000;
  --exc-muted: rgb(0 0 0 / 0.61);
  --exc-dim: rgb(0 0 0 / 0.45);
  --exc-line: rgb(0 0 0 / 0.06);
  --exc-tile: rgb(0 0 0 / 0.03);
  --exc-soft: rgb(0 0 0 / 0.06);
  --exc-chip-bg: rgb(0 0 0 / 0.05);
  --exc-hover: rgb(0 0 0 / 0.03);
  --exc-pick-bg: rgb(0 96 226 / 0.05);
  --exc-pick-ring: rgb(0 96 226 / 0.35);
  --exc-on-pick: #fff;
  --exc-btn: rgb(0 0 0 / 0.88);
  --exc-btn-fg: #fcfcfc;
  --exc-key-p: 80%;
  --exc-key-to: #000;
  --exc-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --exc-control: rgb(0 0 0 / 0.22);
  --exc-c1: rgb(0 96 226 / 0.765);
  --exc-c2: #a651f0;
  --exc-c3: #d97706;
  --exc-c4: #0d9488;
  --exc-c5: #db2777;
  --exc-good: #1e8a4f;
  --exc-good-bg: rgb(95 200 138 / 0.08);
  --exc-bad: #f04438;
  --exc-bad-bg: rgb(240 68 56 / 0.08);
  --exc-amber: #b45309;
  --exc-amber-bg: rgb(245 158 11 / 0.1);
  --exc-blue: #0060e2;
  --exc-blue-bg: rgb(0 96 226 / 0.08);
  --exc-violet: #8b3fd6;
  --exc-violet-bg: rgb(166 81 240 / 0.1);
  container-type: inline-size;
  background: var(--exc-card);
  color: var(--exc-fg);
  box-shadow: var(--exc-shadow);
}
.dark .exc {
  --exc-card: #1c1c1e;
  --exc-fg: rgb(255 255 255 / 0.9);
  --exc-strong: #fff;
  --exc-muted: rgb(255 255 255 / 0.62);
  --exc-dim: rgb(255 255 255 / 0.46);
  --exc-line: rgb(255 255 255 / 0.08);
  --exc-tile: rgb(255 255 255 / 0.04);
  --exc-soft: rgb(255 255 255 / 0.08);
  --exc-chip-bg: rgb(255 255 255 / 0.08);
  --exc-hover: rgb(255 255 255 / 0.04);
  --exc-pick-bg: rgb(77 141 255 / 0.14);
  --exc-pick-ring: rgb(77 141 255 / 0.4);
  --exc-on-pick: #1c1c1e;
  --exc-btn: rgb(255 255 255 / 0.9);
  --exc-btn-fg: #1c1c1e;
  --exc-key-p: 75%;
  --exc-key-to: #fff;
  --exc-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --exc-control: rgb(255 255 255 / 0.3);
  --exc-c1: #4fb0fe;
  --exc-c2: #b98af0;
  --exc-c3: #f5b452;
  --exc-c4: #4fd1c0;
  --exc-c5: #f47fb6;
  --exc-good: #5fc88a;
  --exc-good-bg: rgb(125 207 159 / 0.14);
  --exc-bad: #ff8a7a;
  --exc-bad-bg: rgb(255 107 95 / 0.14);
  --exc-amber: #f5b452;
  --exc-amber-bg: rgb(245 180 82 / 0.14);
  --exc-blue: #6fb8ff;
  --exc-blue-bg: rgb(79 176 254 / 0.14);
  --exc-violet: #c9a3f5;
  --exc-violet-bg: rgb(185 138 240 / 0.14);
}
.exc-strong { color: var(--exc-strong); }
.exc-fg { color: var(--exc-fg); }
.exc-dim { color: var(--exc-dim); }
.exc-tile { background: var(--exc-tile); box-shadow: inset 0 0 0 0.5px var(--exc-soft); }
.exc-head:focus-visible, .exc-metric:focus-visible, .exc-row:focus-visible, .exc-ship:focus-visible { box-shadow: 0 0 0 2px var(--exc-pick-ring); }
.exc-tone-good, .exc-tone-green { color: var(--exc-good); background: var(--exc-good-bg); }
.exc-tone-bad, .exc-tone-red { color: var(--exc-bad); background: var(--exc-bad-bg); }
.exc-tone-amber { color: var(--exc-amber); background: var(--exc-amber-bg); }
.exc-tone-blue { color: var(--exc-blue); background: var(--exc-blue-bg); }
.exc-tone-violet { color: var(--exc-violet); background: var(--exc-violet-bg); }
.exc-tone-base, .exc-tone-gray { color: var(--exc-muted); background: var(--exc-chip-bg); }
.exc-col { transition: height 620ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms, transform 260ms cubic-bezier(0.22, 1, 0.36, 1); }
.exc-lead { animation: exc-pop 360ms cubic-bezier(0.22, 1, 0.36, 1); }
.exc-fold { grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows 520ms cubic-bezier(0.22, 1, 0.36, 1), opacity 380ms 120ms; }
.exc-fold[data-open] { grid-template-rows: 1fr; opacity: 1; }
.exc-fill { background: var(--exc-soft); transition: transform 90ms ease-out, width 90ms ease-out; }
.exc-metric { color: var(--exc-muted); box-shadow: inset 0 0 0 0.5px var(--exc-soft); transition: color 140ms, background-color 140ms; }
.exc-metric[data-on], .exc-metric:hover { color: var(--exc-fg); }
.exc-row { transition: background-color 120ms ease-out, opacity 220ms, box-shadow 160ms; }
.exc-row[data-hover] { background: var(--exc-hover); }
.exc-row[data-dim] { opacity: 0.55; }
.exc-row[data-picked] { background: var(--exc-pick-bg); box-shadow: 0 0 0 0.5px var(--exc-pick-ring); opacity: 1; }
.exc-key { transition: background-color 220ms, color 220ms; }
.exc-key-l, .exc-key-c { transition: opacity 180ms, transform 260ms cubic-bezier(0.22, 1, 0.36, 1); }
.exc-key-l[data-off], .exc-key-c:not([data-on]) { opacity: 0; transform: scale(0.5); }
.exc-chip { transition: background-color 240ms, color 240ms; }
.exc-track { background: var(--exc-soft); }
.exc-bar { transition: transform 620ms cubic-bezier(0.22, 1, 0.36, 1); }
.exc-foot { border-color: var(--exc-line); }
.exc-in { animation: exc-in 280ms cubic-bezier(0.22, 1, 0.36, 1); }
.exc-ship { background: var(--exc-btn); color: var(--exc-btn-fg); }
.exc-pop-enter-active { transition: opacity 200ms ease, transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.exc-pop-leave-active { transition: opacity 120ms ease, transform 120ms ease; }
.exc-pop-enter-from, .exc-pop-leave-to { opacity: 0; transform: scale(0.85); }
@keyframes exc-pop { from { opacity: 0; transform: scale(0.94); } }
@keyframes exc-in { from { opacity: 0; transform: translateY(3px); } }
@container (max-width: 300px) { .exc-note { display: none; } }
@media (prefers-reduced-motion: reduce) {
  .exc *, .exc-pop-enter-active, .exc-pop-leave-active { transition: none !important; animation: none !important; }
}
</style>
