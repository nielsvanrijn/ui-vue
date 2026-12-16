<script lang="ts">
export interface BudgetRun {
  /** Stable – keeps the bar in place as new runs come in */
  id: string
  tokens: number
  model?: string
  label?: string
}

export interface BudgetModel {
  id: string
  name: string
  /** Any CSS color; defaults to green, cyan, purple, amber, blue */
  color?: string
}

export function defaultFormatTokens(n: number) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '')}M`
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`
  return String(Math.round(n))
}

function quantile(sorted: number[], q: number) {
  if (!sorted.length) return 0
  const i = (sorted.length - 1) * q
  const lo = Math.floor(i)
  return sorted[lo]! + (sorted[Math.min(lo + 1, sorted.length - 1)]! - sorted[lo]!) * (i - lo)
}
</script>

<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue'

export interface TokenBudgetProps {
  /** Oldest first, the last one is the latest */
  runs: BudgetRun[]
  /** Tokens per run to stay under */
  limit: number
  models?: BudgetModel[]
  title?: string
  /** Iconify name of the mark before the title */
  icon?: string
  actionLabel?: string
  /** Shows the button on the top right */
  onAction?: () => void
  formatTokens?: (n: number) => string
}

const props = withDefaults(defineProps<TokenBudgetProps>(), {
  models: () => [],
  title: 'Token Budget',
  icon: 'i-lucide-database',
  actionLabel: 'Open',
  onAction: undefined,
  formatTokens: defaultFormatTokens,
})
defineSlots<{ icon?: () => unknown }>()

const uid = useId()

// Broken values are left out
const runs = computed(() => props.runs.filter(r => Number.isFinite(r.tokens) && r.tokens >= 0))
const n = computed(() => runs.value.length)
const avg = computed(() => (n.value ? runs.value.reduce((a, r) => a + r.tokens, 0) / n.value : 0))
const over = computed(() => runs.value.filter(r => r.tokens > props.limit).length)

const modelIndex = computed(() => new Map(props.models.map((m, i) => [m.id, i])))
const colorOf = (model?: string) => {
  const i = model === undefined ? undefined : modelIndex.value.get(model)
  if (i === undefined) return 'var(--ui-tbgc-none)'
  return props.models[i]!.color ?? `var(--ui-tbgc-c${i % 5})`
}
const nameOf = (model?: string) => props.models.find(m => m.id === model)?.name

// Up to four keys; with more, the first three and "+n more"
const legend = computed(() => {
  const ms = props.models.map((m, i) => ({ name: m.name, color: m.color ?? `var(--ui-tbgc-c${i % 5})` }))
  return ms.length > 4 ? { keys: ms.slice(0, 3), more: ms.length - 3 } : { keys: ms, more: 0 }
})

// The scale follows the usual runs, not one outlier
const top = computed(() => {
  const sorted = runs.value.map(r => r.tokens).sort((a, b) => a - b)
  return Math.max(quantile(sorted, 0.9) * 1.15, props.limit * 1.22, 1)
})
const PLOT = 56
const h = (v: number) => (Math.min(v, top.value) / top.value) * PLOT
const limitY = computed(() => PLOT - h(props.limit))

const PAD_L = 14
const PAD_R = 6
const xOf = (i: number) => `calc(${PAD_L}px + (100% - ${PAD_L + PAD_R}px) * ${(i + 0.5) / Math.max(1, n.value)})`

// The run you're on
const active = ref<number | null>(null)
const activeRun = computed(() => (active.value === null ? null : runs.value[active.value] ?? null))
const describe = (r: BudgetRun) => {
  const name = nameOf(r.model)
  const by = r.tokens - props.limit
  return `${r.label ?? 'Run'}${name ? `, ${name}` : ''}: ${props.formatTokens(r.tokens)} tokens${by > 0 ? `, ${props.formatTokens(by)} over the limit` : ''}`
}
const description = computed(() => (activeRun.value ? describe(activeRun.value) : ''))

function onKey(e: KeyboardEvent) {
  if (!n.value) return
  const a = active.value
  let next: number
  if (e.key === 'ArrowRight') next = a === null ? n.value - 1 : Math.min(n.value - 1, a + 1)
  else if (e.key === 'ArrowLeft') next = a === null ? n.value - 1 : Math.max(0, a - 1)
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = n.value - 1
  else if (e.key === 'Escape') { active.value = null; return }
  else return
  e.preventDefault()
  active.value = next
}

const ready = ref(false)
onMounted(() => requestAnimationFrame(() => (ready.value = true)))

const tipStyle = computed(() => {
  const i = active.value
  const r = activeRun.value
  if (i === null || !r) return {}
  const right = (i + 0.5) / Math.max(1, n.value) > 0.6
  return right
    ? { right: `calc(100% - ${xOf(i)} + 12px)`, top: '-34px' }
    : { left: `calc(${xOf(i)} + 12px)`, top: '-34px' }
})
</script>

<template>
  <section class="tbgc @container w-full min-w-0 rounded-xl p-0.5 text-highlighted" :aria-labelledby="`${uid}-t`">
    <header class="flex h-[48px] items-center gap-2.5 ps-3 pe-2.5">
      <span class="tbgc-raised grid size-7 shrink-0 place-items-center rounded-lg">
        <slot name="icon"><UIcon :name="icon" class="tbgc-icon size-4" /></slot>
      </span>
      <h3 :id="`${uid}-t`" class="m-0 min-w-0 flex-1 truncate text-[14px] leading-5 font-medium">
        {{ title }}
      </h3>
      <button v-if="onAction" type="button" class="tbgc-raised tbgc-btn inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md ps-[15px] pe-2.5 text-[13px] font-medium" @click="onAction()">
        {{ actionLabel }}<UIcon name="i-lucide-arrow-right" class="tbgc-dim size-3.5" />
      </button>
    </header>

    <div class="tbgc-raised tbgc-panel rounded-[10px] px-[18px] pt-3.5 pb-3.5">
      <div class="flex h-[26px] items-center gap-2">
        <span class="shrink-0 text-[18px] leading-6 font-medium tracking-[-0.2px] tabular-nums">{{ formatTokens(avg) }}<span class="tbgc-dim ms-1 text-[12px] font-normal tracking-normal">avg / run</span></span>
        <span class="tbgc-rule tbgc-rule-l min-w-2 flex-1" aria-hidden="true" />
        <span class="tbgc-raised tbgc-pill inline-flex h-[22px] shrink-0 items-center gap-1 rounded-md px-2 text-[10px] leading-4 font-medium tracking-[0.5px] uppercase">
          <span class="tbgc-ink">Limit</span><span class="tbgc-faint">·</span><b class="tbgc-pink font-medium">{{ formatTokens(limit) }}</b>
        </span>
        <span class="tbgc-rule tbgc-rule-r min-w-2 flex-1" aria-hidden="true" />
        <span class="shrink-0 text-[12px] leading-4" :class="over ? 'tbgc-pink' : 'tbgc-dim'">{{ over ? `${over} over budget` : 'All under budget' }}</span>
      </div>

      <div class="relative mt-2 flex">
        <div class="relative w-[26px] shrink-0 text-[10px] leading-3" aria-hidden="true" :style="{ height: `${PLOT}px` }">
          <span class="tbgc-pink tbgc-glide absolute start-0" :style="{ top: `${limitY - 5}px` }">{{ formatTokens(limit) }}</span>
          <span class="tbgc-faint absolute start-0" :style="{ top: `${PLOT - 6}px` }">0</span>
        </div>
        <div
          class="tbgc-chart relative ms-1.5 min-w-0 flex-1 rounded-md outline-none"
          role="group"
          tabindex="0"
          :aria-label="`Tokens per run, ${n} runs, ${over === 1 ? '1 over the limit' : `${over} over the limit`} – arrow keys show each one`"
          :aria-describedby="`${uid}-d`"
          :data-active="active !== null || undefined"
          :data-ready="ready || undefined"
          :style="{ height: `${PLOT}px` }"
          @keydown="onKey"
          @blur="active = null"
          @mouseleave="active = null"
        >
          <span class="tbgc-limit tbgc-glide absolute inset-x-0 h-px" :style="{ top: `${limitY}px` }" aria-hidden="true" />
          <div class="tbgc-bars absolute inset-0" aria-hidden="true">
            <span
              v-for="(r, i) in runs"
              :key="r.id"
              class="tbgc-slot absolute inset-y-0"
              :style="{ left: xOf(i), width: `calc((100% - ${PAD_L + PAD_R}px) / ${Math.max(1, n)})` }"
              :data-on="active === i || undefined"
              @mouseenter="active = i"
            >
              <span
                class="tbgc-bar absolute start-1/2 bottom-0"
                :data-cut="r.tokens > top || undefined"
                :style="{
                  height: `${Math.max(2, h(r.tokens))}px`,
                  '--c': colorOf(r.model),
                  '--over': r.tokens > limit ? `${Math.max(0, h(r.tokens) - (PLOT - limitY))}px` : '0px',
                }"
              />
            </span>
          </div>
          <div v-if="activeRun" class="tbgc-tip pointer-events-none absolute z-10 min-w-[136px] rounded-[10px] px-2.5 py-1.5 text-[12px] leading-4" :style="tipStyle" aria-hidden="true">
            <div class="flex items-center gap-1.5 whitespace-nowrap">
              <i class="size-2 shrink-0 rounded-full" :style="{ background: colorOf(activeRun.model) }" />
              <span class="tbgc-ink font-medium">{{ activeRun.label ?? 'Run' }}</span>
              <span v-if="nameOf(activeRun.model)" class="tbgc-dim">· {{ nameOf(activeRun.model) }}</span>
            </div>
            <div class="mt-0.5 flex justify-between gap-4">
              <span class="tbgc-dim">Tokens</span><b class="tbgc-ink font-medium tabular-nums">{{ formatTokens(activeRun.tokens) }}</b>
            </div>
            <div v-if="activeRun.tokens > limit" class="flex justify-between gap-4">
              <span class="tbgc-dim">Over by</span><b class="tbgc-pink font-medium tabular-nums">{{ formatTokens(activeRun.tokens - limit) }}</b>
            </div>
          </div>
        </div>

      </div>

      <ul v-if="legend.keys.length" class="tbgc-legend m-0 mt-4 ms-8 flex h-4 list-none flex-wrap gap-x-4 overflow-hidden p-0 text-[12px] leading-4" aria-label="Models">
        <li v-for="k in legend.keys" :key="k.name" class="tbgc-dim inline-flex items-center gap-1.5 whitespace-nowrap">
          <i class="size-2 shrink-0 rounded-[2px]" :style="{ background: k.color }" />{{ k.name }}
        </li>
        <li v-if="legend.more" class="tbgc-dim whitespace-nowrap">
          +{{ legend.more }} more
        </li>
      </ul>
      <span :id="`${uid}-d`" class="sr-only" aria-live="polite">{{ description }}</span>
    </div>
  </section>
</template>

<style>
.tbgc {
  --ui-tbgc-c0: #5fc88a;
  --ui-tbgc-c1: #14b3f0;
  --ui-tbgc-c2: #a651f0;
  --ui-tbgc-c3: #e8b000;
  --ui-tbgc-c4: #3b82f6;
  --ui-tbgc-none: rgb(0 0 0 / 0.22);
  --ui-tbgc-pink: #ee3e9e;
  --ui-tbgc-green: #3db872;
  --ui-tbgc-surface: #fff;
  --ui-tbgc-ink: rgb(0 0 0 / 0.88);
  --ui-tbgc-dim: rgb(0 0 0 / 0.45);
  --ui-tbgc-faint: rgb(0 0 0 / 0.27);
  --ui-tbgc-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  background: rgb(0 0 0 / 0.02);
  box-shadow: inset 0 0 0 0.5px rgb(0 0 0 / 0.06);
}
.dark .tbgc, [data-theme="dark"] .tbgc {
  --ui-tbgc-c0: #6fd398;
  --ui-tbgc-c1: #3cc2f4;
  --ui-tbgc-c2: #b77cf5;
  --ui-tbgc-c3: #f0c23a;
  --ui-tbgc-c4: #60a5fa;
  --ui-tbgc-none: rgb(255 255 255 / 0.22);
  --ui-tbgc-pink: #f45cae;
  --ui-tbgc-green: #6fd398;
  --ui-tbgc-surface: #1c1c1f;
  --ui-tbgc-ink: rgb(255 255 255 / 0.9);
  --ui-tbgc-dim: rgb(255 255 255 / 0.45);
  --ui-tbgc-faint: rgb(255 255 255 / 0.28);
  --ui-tbgc-raise: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  background: rgb(255 255 255 / 0.024);
  box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.08);
}
.tbgc-raised { background: var(--ui-tbgc-surface); box-shadow: var(--ui-tbgc-raise); }
.tbgc-icon { color: var(--ui-tbgc-green); }
.tbgc-ink { color: var(--ui-tbgc-ink); }
.tbgc-dim { color: var(--ui-tbgc-dim); }
.tbgc-faint { color: var(--ui-tbgc-faint); }
.tbgc-pink { color: var(--ui-tbgc-pink); }
.tbgc-btn { cursor: pointer; transition: background-color 150ms ease; }
.tbgc-btn:hover { background: color-mix(in oklab, var(--ui-tbgc-surface) 94%, var(--ui-tbgc-ink)); }
.tbgc-btn:focus-visible, .tbgc-chart:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.tbgc-rule { height: 1px; }
.tbgc-rule-l { background: linear-gradient(to right, transparent, var(--ui-tbgc-faint)); }
.tbgc-rule-r { background: linear-gradient(to left, transparent, var(--ui-tbgc-faint)); }
@container (max-width: 420px) {
  .tbgc-pill, .tbgc-rule-r { display: none; }
  .tbgc-rule-l { visibility: hidden; }
}
.tbgc-limit { background: color-mix(in srgb, var(--ui-tbgc-pink) 50%, transparent); }
.dark .tbgc-limit { background: color-mix(in srgb, var(--ui-tbgc-pink) 55%, transparent); }
.tbgc-glide { transition: top 500ms cubic-bezier(0.22, 1, 0.36, 1); }
/* The oldest runs fade out at the left edge */
.tbgc-bars { -webkit-mask-image: linear-gradient(to right, transparent, #000 9%); mask-image: linear-gradient(to right, transparent, #000 9%); }
.tbgc-slot {
  transform: translateX(-50%);
  transition: left 600ms cubic-bezier(0.22, 1, 0.36, 1), width 600ms cubic-bezier(0.22, 1, 0.36, 1);
}
.tbgc-bar {
  width: 5px;
  margin-inline-start: -2.5px;
  border-radius: 2.5px 2.5px 1px 1px;
  background:
    linear-gradient(var(--ui-tbgc-pink), var(--ui-tbgc-pink)) top / 100% var(--over) no-repeat,
    color-mix(in srgb, var(--c) 70%, transparent);
  transform-origin: bottom;
  transition: height 600ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease;
}
.tbgc-chart:not([data-ready]) .tbgc-bar { transform: scaleY(0); }
.tbgc-chart[data-ready] .tbgc-bar { animation: tbgc-grow 600ms cubic-bezier(0.22, 1, 0.36, 1) both; }
@keyframes tbgc-grow { from { transform: scaleY(0); } }
/* A bar past the scale is cut at the top with a small break */
.tbgc-bar[data-cut]::after {
  content: '';
  position: absolute;
  top: 5px;
  left: -1px;
  right: -1px;
  height: 1.5px;
  background: var(--ui-tbgc-surface);
  transform: skewY(-35deg);
}
.tbgc-chart[data-active] .tbgc-slot:not([data-on]) .tbgc-bar { opacity: 0.3; }
.tbgc-tip {
  background: var(--ui-tbgc-surface);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 8px 24px -8px rgb(0 0 0 / 0.18);
  animation: tbgc-tip 180ms ease both;
}
.dark .tbgc-tip { background: #2a2a2d; box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 8px 24px -8px rgb(0 0 0 / 0.6); }
@keyframes tbgc-tip { from { opacity: 0; transform: translateY(2px); } }
@media (prefers-reduced-motion: reduce) {
  .tbgc * { transition: none !important; animation: none !important; }
  .tbgc-chart .tbgc-bar { transform: none !important; }
}
</style>
