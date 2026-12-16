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
const easeOut = (t: number) => 1 - (1 - t) ** 3
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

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

const uid = useId()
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

// Bars and numbers start at zero and grow in once mounted
const shown = ref(false)
const display = ref<number[]>(rows.value.map(() => 0))
let raf = 0
function tween(to: number[], ms = 620) {
  cancelAnimationFrame(raf)
  const from = to.map((_, i) => display.value[i] ?? 0)
  if (reduced) { display.value = to; return }
  const t0 = performance.now()
  const tick = (now: number) => {
    const t = Math.min(1, (now - t0) / ms)
    display.value = to.map((v, i) => from[i]! + (v - from[i]!) * easeOut(t))
    if (t < 1) raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}
let reduced = false
onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  requestAnimationFrame(() => {
    shown.value = true
    tween(rows.value.map(r => r.need), 900)
  })
})
onBeforeUnmount(() => cancelAnimationFrame(raf))
watch(() => rows.value.map(r => r.need), (n) => { if (shown.value) tween(n) })

const scale = computed(() => free.value / FREE_AT)
const pct = (n: number) => `${Math.min(100, (n / scale.value) * 100)}%`
const solidOf = (need: number) => (shown.value ? pct(Math.min(need, free.value)) : '0%')
const overOf = (need: number) => (shown.value ? pct(need) : '0%')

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
  <section class="mfit @container w-full min-w-0 rounded-[18px] bg-default p-4 text-default ring ring-default" :aria-label="title">
    <header class="mfit-in mfit-head flex items-center gap-3">
      <span class="mfit-tile size-[30px] rounded-[9px]">
        <slot name="machine-icon" :machine="machine">
          <UIcon :name="machine.icon ?? 'i-lucide-laptop'" class="size-[17px] text-highlighted" />
        </slot>
      </span>
      <div class="min-w-0 flex-1">
        <p class="m-0 truncate text-[13px] leading-4 font-medium text-highlighted" :title="machineTitle">
          {{ machineTitle }}
        </p>
        <p class="m-0 truncate text-xs text-muted">
          {{ fmtGb(machine.total).replace(/\.0$/, '') }} GB memory
        </p>
      </div>
      <div role="radiogroup" aria-label="Quantization" class="mfit-seg flex shrink-0 items-center rounded-[10px] bg-elevated p-[3px]" @keydown="onKey">
        <button
          v-for="x in quants"
          :key="x.id"
          ref="radios"
          type="button"
          role="radio"
          class="mfit-opt h-[26px] flex-1 rounded-[7px] px-2.5 text-xs/5 font-medium text-muted"
          :aria-checked="x.id === q.id"
          :tabindex="x.id === q.id ? 0 : -1"
          @click="pick(x.id)"
        >
          {{ x.label }}
        </button>
      </div>
    </header>

    <ul class="mfit-grid m-0 mt-[22px] grid list-none gap-x-7 gap-y-[18px] p-0">
      <li
        v-for="(r, i) in rows"
        :key="r.model.id"
        class="mfit-in min-w-0"
        :style="{ animationDelay: `${80 + i * 60}ms` }"
        :data-level="r.level"
      >
        <span class="sr-only">{{ r.model.name }}, {{ r.model.params }}B<template v-if="r.model.context">, {{ r.model.context }} context</template>: needs {{ fmtGb(r.need) }} GB of {{ fmtGb(free) }} GB free at {{ q.label }} – {{ LEVEL_TEXT[r.level] }}</span>
        <div class="flex h-[22px] items-center gap-[7px]" aria-hidden="true">
          <span class="mfit-tile size-[22px] rounded-[6px]">
            <slot name="model-icon" :model="r.model">
              <UIcon v-if="r.model.icon" :name="r.model.icon" class="size-[13px]" :style="{ color: r.model.color }" />
              <span v-else class="text-[11px] font-semibold text-highlighted">{{ r.model.name.charAt(0) }}</span>
            </slot>
          </span>
          <span class="min-w-0 truncate text-[13px]/5 font-medium text-highlighted" :title="r.model.name">{{ r.model.name }}</span>
          <span class="mfit-sig flex shrink-0 items-end gap-[1.5px] me-0.5">
            <span v-for="b in 4" :key="b" :style="{ height: `${2 + b * 2}px` }" :data-on="b <= LEVEL_BARS[r.level] || undefined" />
          </span>
          <span class="ms-auto shrink-0 text-[13px]/5 whitespace-nowrap tabular-nums">
            <span class="font-medium text-highlighted">{{ fmtGb(display[i] ?? 0) }}</span>
            <span class="text-dimmed"> / {{ fmtGb(free).replace(/\.0$/, '') }} GB</span>
          </span>
        </div>
        <div class="mfit-track relative mt-[11px] h-[5px] rounded-full" aria-hidden="true">
          <span class="mfit-over absolute inset-y-0 start-0 rounded-full" :data-capped="r.need > scale || undefined" :style="{ width: overOf(r.need) }" />
          <span class="mfit-bar absolute inset-y-0 start-0 rounded-full" :style="{ width: solidOf(r.need) }" />
          <span class="mfit-mark absolute -top-[3px] -bottom-[3px] w-px" :style="{ insetInlineStart: `${FREE_AT * 100}%` }" />
        </div>
      </li>
    </ul>

    <footer class="mfit-in mt-7 flex h-[38px] items-center gap-2.5 rounded-xl bg-elevated px-3 text-[13px]/5" :style="{ animationDelay: `${80 + rows.length * 60}ms` }">
      <UIcon name="i-lucide-layers" class="size-4 shrink-0 text-dimmed" />
      <span class="min-w-0 truncate text-highlighted" aria-live="polite">{{ fitting }} of {{ rows.length }} fit at {{ q.label }}</span>
      <UIcon name="i-lucide-memory-stick" class="ms-auto size-4 shrink-0 text-dimmed" />
      <span :id="`${uid}-free`" class="shrink-0 text-dimmed">{{ fmtGb(free).replace(/\.0$/, '') }} GB free</span>
    </footer>
  </section>
</template>

<style>
.mfit {
  --ui-mfit-fast: #5cc581;
  --ui-mfit-well: #0a84ff;
  --ui-mfit-tight: #e5b000;
  --ui-mfit-none: #ef4136;
  --ui-mfit-over: #f4aba5;
  --ui-mfit-track: #f2f2f2;
  --ui-mfit-sig: #d9d9d9;
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
}
.dark .mfit, [data-theme='dark'] .mfit {
  --ui-mfit-fast: #6fd291;
  --ui-mfit-well: #0a84ff;
  --ui-mfit-tight: #ebc344;
  --ui-mfit-none: #ff6a5d;
  --ui-mfit-over: #6e3530;
  --ui-mfit-track: #2a2a2c;
  --ui-mfit-sig: #48484a;
}
.mfit-tile {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border), 0 1px 2px rgb(0 0 0 / 0.04);
}
.mfit-head .mfit-tile { box-shadow: 0 0 0 1px var(--ui-border), 0 1px 3px rgb(0 0 0 / 0.06); }
.mfit-opt { cursor: pointer; transition: color 160ms ease, background-color 160ms ease, box-shadow 160ms ease; }
.mfit-opt:hover { color: var(--ui-text-highlighted); }
.mfit-opt[aria-checked='true'] {
  background: var(--ui-bg);
  color: var(--ui-text-highlighted);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.08), 0 0 0 0.5px rgb(0 0 0 / 0.06);
}
.dark .mfit-opt[aria-checked='true'] { background: var(--ui-bg-muted); box-shadow: 0 0 0 1px var(--ui-border); }
.mfit-opt:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.mfit-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
@container (max-width: 420px) { .mfit-grid { grid-template-columns: minmax(0, 1fr); } }
@container (max-width: 340px) {
  .mfit-head { flex-wrap: wrap; }
  .mfit-seg { width: 100%; }
}
.mfit li { --c: var(--ui-mfit-fast); }
.mfit li[data-level='well'] { --c: var(--ui-mfit-well); }
.mfit li[data-level='tight'] { --c: var(--ui-mfit-tight); }
.mfit li[data-level='none'] { --c: var(--ui-mfit-none); }
.mfit-sig > span { width: 2px; border-radius: 0.5px; background: var(--ui-mfit-sig); transition: background-color 300ms ease; }
.mfit-sig > span[data-on] { background: var(--c); }
.mfit-track { background: var(--ui-mfit-track); }
.mfit-bar, .mfit-over { transition: width 620ms cubic-bezier(0.22, 1, 0.36, 1), background-color 300ms ease; }
.mfit-bar { background: var(--c); }
.mfit-over { background: var(--ui-mfit-over); }
.mfit-over[data-capped] { background: linear-gradient(to right, var(--ui-mfit-over) 70%, transparent); border-radius: 9999px 0 0 9999px; }
.mfit-mark { background: repeating-linear-gradient(to bottom, var(--ui-text-dimmed) 0 2px, transparent 2px 4px); }
.mfit-in { animation: mfit-in 480ms cubic-bezier(0.22, 1, 0.36, 1) both; }
@keyframes mfit-in { from { opacity: 0; transform: translateY(6px); } }
@media (prefers-reduced-motion: reduce) {
  .mfit * { transition: none !important; animation: none !important; }
}
</style>
