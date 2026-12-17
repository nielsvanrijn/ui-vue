<script lang="ts">
export interface FitModel {
  id: string
  name: string
  /** Parameters, in billions */
  params: number
  context?: string
  /** Iconify name of the model's logo */
  icon?: string
  /** CSS color of the logo */
  color?: string
  /** Real file size per quantization id, in GB */
  sizes?: Record<string, number>
}

export interface FitQuant {
  id: string
  label: string
  /** Bits per weight */
  bits: number
}

export interface FitMachine {
  name: string
  detail?: string
  /** Total memory in GB */
  total: number
  /** Memory free for models in GB */
  free: number
  icon?: string
}

export type FitLevel = 'fast' | 'well' | 'tight' | 'none'

export const DEFAULT_QUANTS: FitQuant[] = [
  { id: 'q4', label: 'Q4', bits: 4.8 },
  { id: 'q5', label: 'Q5', bits: 5.7 },
  { id: 'q8', label: 'Q8', bits: 8.5 },
  { id: 'f16', label: 'F16', bits: 16 },
]

// Where the free memory sits on every bar
const FREE_AT = 0.62

export function needOf(m: FitModel, q: FitQuant) {
  const real = m.sizes?.[q.id]
  if (typeof real === 'number' && Number.isFinite(real)) return real
  return (m.params * q.bits) / 8 + 0.6
}

export function levelOf(need: number, free: number): FitLevel {
  const r = need / free
  if (r < 0.5) return 'fast'
  if (r < 0.8) return 'well'
  if (r <= 1) return 'tight'
  return 'none'
}

const LEVEL_TEXT: Record<FitLevel, string> = { fast: 'runs fast', well: 'runs well', tight: 'tight fit', none: 'won’t fit' }
const LEVEL_BARS: Record<FitLevel, number> = { fast: 2, well: 3, tight: 4, none: 4 }

const fmtGb = (n: number) => (n >= 100 ? String(Math.round(n)) : n.toFixed(1))
const fmtInt = (n: number) => fmtGb(n).replace(/\.0$/, '')

// Same curve as the bars' CSS easing, so the numbers land with them
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3
  return (x: number) => {
    let lo = 0
    let hi = 1
    for (let i = 0; i < 24; i++) {
      const m = (lo + hi) / 2
      if (at(x1, x2, m) < x) lo = m
      else hi = m
    }
    return at(y1, y2, (lo + hi) / 2)
  }
}
const ease = bezier(0.32, 0.72, 0.24, 1)
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

export interface ModelFitProps {
  models: FitModel[]
  machine: FitMachine
  quants?: FitQuant[]
  /** The quantization shown; leave it out and the component keeps it */
  quant?: string
  /** Read to screen readers as the section's name */
  title?: string
}

const props = withDefaults(defineProps<ModelFitProps>(), {
  quants: () => DEFAULT_QUANTS,
  quant: undefined,
  title: 'Model fit',
})
const emit = defineEmits<{ 'update:quant': [quant: string] }>()
defineSlots<{
  /** Replaces a model's logo */
  'model-icon'?: (props: { model: FitModel }) => unknown
  /** Replaces the machine's logo */
  'machine-icon'?: (props: { machine: FitMachine }) => unknown
}>()

const own = ref(props.quant ?? props.quants[0]?.id ?? '')
const current = computed(() => props.quant ?? own.value)
const q = computed(() => props.quants.find(x => x.id === current.value) ?? props.quants[0]!)

function pick(id: string) {
  own.value = id
  emit('update:quant', id)
}

const free = computed(() => Math.max(0.1, props.machine.free))
const rows = computed(() => props.models.map((m) => {
  const need = needOf(m, q.value)
  return { model: m, need, level: levelOf(need, free.value) }
}))
const fitting = computed(() => rows.value.filter(r => r.level !== 'none').length)

const scale = computed(() => free.value / FREE_AT)
function barStyle(need: number) {
  const width = `${Math.min(1, need / scale.value) * 100}%`
  if (need <= free.value) return { width, backgroundColor: 'var(--c)' }
  // Past the free memory the bar turns translucent; the fill colour fades out underneath
  const solid = (free.value / Math.min(need, scale.value)) * 100
  return {
    width,
    backgroundColor: 'transparent',
    backgroundImage: `linear-gradient(90deg, var(--c) 0, var(--c) ${solid}%, color-mix(in srgb, var(--c) 40%, transparent) ${solid}%)`,
  }
}

// Numbers count up on mount (staggered like the bars), then follow every change
const display = ref<number[]>(rows.value.map(r => r.need))
let raf = 0
let reduced = false
function tween(to: number[], ms: number, delay: (i: number) => number = () => 0) {
  cancelAnimationFrame(raf)
  const from = to.map((_, i) => display.value[i] ?? 0)
  if (reduced) { display.value = to; return }
  const t0 = performance.now()
  const tick = (now: number) => {
    let done = true
    display.value = to.map((v, i) => {
      const t = Math.min(1, Math.max(0, (now - t0 - delay(i)) / ms))
      if (t < 1) done = false
      return from[i]! + (v - from[i]!) * ease(t)
    })
    if (!done) raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}
onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  display.value = rows.value.map(() => 0)
  tween(rows.value.map(r => r.need), 900, i => 120 + i * 60)
})
onBeforeUnmount(() => cancelAnimationFrame(raf))
watch(() => rows.value.map(r => r.need), n => tween(n, 560))

const radios = ref<HTMLButtonElement[]>([])
function onKey(e: KeyboardEvent) {
  const i = props.quants.findIndex(x => x.id === q.value.id)
  const rtl = getComputedStyle(e.currentTarget as Element).direction === 'rtl'
  let next = -1
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = i + ((e.key === 'ArrowRight' && rtl) ? -1 : 1)
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = i + ((e.key === 'ArrowLeft' && rtl) ? 1 : -1)
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = props.quants.length - 1
  else return
  e.preventDefault()
  const n = props.quants.length
  next = (next + n) % n
  pick(props.quants[next]!.id)
  radios.value[next]?.focus()
}

const machineTitle = computed(() => [props.machine.name, props.machine.detail].filter(Boolean).join(' '))
</script>

<template>
  <section class="mfit @container w-full min-w-0 rounded-[14px] p-4" :aria-label="title">
    <header class="mfit-in mfit-head flex h-8 items-center gap-2.5">
      <span class="mfit-tile size-[30px] rounded-[8px]">
        <slot name="machine-icon" :machine="machine">
          <UIcon :name="machine.icon ?? 'i-lucide-laptop'" class="mfit-text size-4" />
        </slot>
      </span>
      <div class="min-w-0 flex-1">
        <p class="mfit-hi m-0 truncate text-[13px]/4 font-medium" :title="machineTitle">
          {{ machineTitle }}
        </p>
        <p class="mfit-muted m-0 truncate text-xs/4">
          {{ fmtInt(machine.total) }} GB memory
        </p>
      </div>
      <div role="radiogroup" aria-label="Quantization" class="mfit-seg flex shrink-0 items-center gap-0.5 rounded-[8px] p-0.5" @keydown="onKey">
        <button
          v-for="x in quants"
          :key="x.id"
          ref="radios"
          type="button"
          role="radio"
          class="mfit-opt h-6 min-w-[34px] rounded-[6px] px-[7px] text-xs/5 font-medium"
          :aria-checked="x.id === q.id"
          :tabindex="x.id === q.id ? 0 : -1"
          @click="pick(x.id)"
        >
          {{ x.label }}
        </button>
      </div>
    </header>

    <ul class="mfit-grid m-0 mt-7 grid list-none gap-x-7 gap-y-[18px] p-0">
      <li
        v-for="(r, i) in rows"
        :key="r.model.id"
        class="mfit-in min-w-0"
        :style="{ animationDelay: `${i * 60}ms` }"
        :data-level="r.level"
      >
        <span class="sr-only">{{ r.model.name }}, {{ r.model.params }}B<template v-if="r.model.context">, {{ r.model.context }} context</template>: needs {{ fmtGb(r.need) }} GB of {{ fmtInt(free) }} GB free at {{ q.label }} – {{ LEVEL_TEXT[r.level] }}</span>
        <div class="flex h-[22px] items-center gap-[7px]" aria-hidden="true">
          <span class="mfit-tile size-[22px] rounded-[6px]">
            <slot name="model-icon" :model="r.model">
              <UIcon v-if="r.model.icon" :name="r.model.icon" class="size-[13px]" :style="{ color: r.model.color }" />
              <span v-else class="mfit-hi text-[11px] font-semibold">{{ r.model.name.charAt(0) }}</span>
            </slot>
          </span>
          <span class="mfit-hi min-w-0 truncate text-[13px]/5 font-medium" :title="r.model.name">{{ r.model.name }}</span>
          <span class="mfit-sig flex h-[9px] shrink-0 items-end gap-[1.5px] px-px">
            <i v-for="b in 4" :key="b" :style="{ height: `${(b + 1) * 1.8}px` }" :data-on="b <= LEVEL_BARS[r.level] || undefined" />
          </span>
          <span class="ms-auto shrink-0 text-[13px]/5 whitespace-nowrap">
            <b class="mfit-hi font-medium">{{ fmtGb(display[i] ?? 0) }}</b>
            <span class="mfit-muted"> / {{ fmtInt(free) }} GB</span>
          </span>
        </div>
        <div class="mfit-track relative mt-2 h-1.5 rounded-[3px]" aria-hidden="true">
          <span
            class="mfit-bar absolute inset-y-0 start-0 rounded-[3px]"
            :style="[barStyle(r.need), { animationDelay: `${120 + i * 60}ms` }]"
            :data-capped="r.need > scale || undefined"
          />
        </div>
      </li>
    </ul>

    <footer class="mfit-in mfit-foot mt-7 flex h-[38px] items-center justify-between gap-3 rounded-[8px] px-3 text-[13px]/5" :style="{ animationDelay: `${rows.length * 60}ms` }">
      <span class="flex min-w-0 items-center gap-2">
        <UIcon name="i-lucide-layers" class="mfit-muted size-[15px] shrink-0" />
        <span class="mfit-text truncate" aria-live="polite">{{ fitting }} of {{ rows.length }} fit at {{ q.label }}</span>
      </span>
      <span class="flex shrink-0 items-center gap-1.5">
        <UIcon name="i-lucide-memory-stick" class="mfit-muted size-[15px] shrink-0" />
        <span class="mfit-muted">{{ fmtInt(free) }} GB free</span>
      </span>
    </footer>
  </section>
</template>

<style>
.mfit {
  --mf-card: #fff;
  --mf-hi: #000;
  --mf-text: rgb(0 0 0 / 0.88);
  --mf-muted: rgb(0 0 0 / 0.45);
  --mf-fill: rgb(0 0 0 / 0.04);
  --mf-track: rgb(0 0 0 / 0.04);
  --mf-off: rgb(0 0 0 / 0.14);
  --mf-mark: rgb(0 0 0 / 0.35);
  --mf-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --ui-mfit-fast: #5fc88a;
  --ui-mfit-well: #0190fe;
  --ui-mfit-tight: #e8b000;
  --ui-mfit-none: #f04438;
  background: var(--mf-card);
  box-shadow: var(--mf-shadow);
  font-family: Inter, InterVariable, ui-sans-serif, system-ui, sans-serif;
  font-variant-numeric: tabular-nums;
}
.dark .mfit, [data-theme='dark'] .mfit {
  --mf-card: #1c1c1e;
  --mf-hi: #fff;
  --mf-text: rgb(255 255 255 / 0.9);
  --mf-muted: rgb(255 255 255 / 0.46);
  --mf-fill: rgb(255 255 255 / 0.06);
  --mf-track: rgb(255 255 255 / 0.05);
  --mf-off: rgb(255 255 255 / 0.14);
  --mf-mark: rgb(255 255 255 / 0.38);
  --mf-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --ui-mfit-fast: #7dcf9f;
  --ui-mfit-tight: #e6c24d;
  --ui-mfit-none: #ff6b5f;
}
.mfit-hi { color: var(--mf-hi); }
.mfit-text { color: var(--mf-text); }
.mfit-muted { color: var(--mf-muted); }
.mfit-tile {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  background: var(--mf-card);
  box-shadow: var(--mf-shadow);
}
.mfit-seg, .mfit-foot { background: var(--mf-fill); }
.mfit-opt { cursor: pointer; color: var(--mf-muted); transition: background-color 0.18s, color 0.18s, box-shadow 0.18s; }
.mfit-opt:hover, .mfit-opt[aria-checked='true'] { color: var(--mf-text); }
.mfit-opt[aria-checked='true'] { background: var(--mf-card); box-shadow: var(--mf-shadow); }
.mfit-opt:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.mfit-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
@container (max-width: 420px) { .mfit-grid { grid-template-columns: minmax(0, 1fr); } }
@container (max-width: 340px) {
  .mfit-head { flex-wrap: wrap; height: auto; }
  .mfit-seg { width: 100%; }
  .mfit-opt { flex: 1; }
}
.mfit li { --c: var(--ui-mfit-fast); }
.mfit li[data-level='well'] { --c: var(--ui-mfit-well); }
.mfit li[data-level='tight'] { --c: var(--ui-mfit-tight); }
.mfit li[data-level='none'] { --c: var(--ui-mfit-none); }
.mfit-sig > i { width: 2.5px; border-radius: 0.75px; background: var(--mf-off); transition: background-color 0.3s; }
.mfit-sig > i[data-on] { background: var(--c); }
.mfit-track { background: var(--mf-track); }
.mfit-track::after {
  content: '';
  position: absolute;
  inset-inline-start: 62%;
  top: -3px;
  bottom: -3px;
  border-inline-start: 1px dashed var(--mf-mark);
}
.mfit-bar {
  transition: width 0.56s cubic-bezier(0.32, 0.72, 0.24, 1), background-color 0.3s;
  animation: mfit-grow 0.9s cubic-bezier(0.32, 0.72, 0.24, 1) backwards;
}
.mfit-bar[data-capped] {
  border-start-end-radius: 0;
  border-end-end-radius: 0;
  mask-image: linear-gradient(90deg, #000 calc(100% - 24px), transparent);
}
@keyframes mfit-grow { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0); } }
.mfit-in { animation: mfit-in 0.48s cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
@keyframes mfit-in { from { opacity: 0; transform: translateY(4px); } }
@media (prefers-reduced-motion: reduce) {
  .mfit * { transition: none !important; animation: none !important; }
}
</style>
