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
import { computed, ref, useId } from 'vue'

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
  return Math.max(quantile(sorted, 0.95) * 1.1, props.limit * 1.25, 1)
})
const PLOT = 56
const h = (v: number) => (Math.min(v, top.value) / top.value) * PLOT
const limitY = computed(() => PLOT - h(props.limit))
const xOf = (i: number) => `${((i + 0.5) / Math.max(1, n.value)) * 100}%`
// Share of the drawn bar below the limit; the rest is pink
const underPct = (v: number) => (v > props.limit ? (props.limit / Math.min(v, top.value)) * 100 : 100)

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

// Centred on the bar's top, beside it; past the middle it flips to the left
const tipStyle = computed(() => {
  const i = active.value
  const r = activeRun.value
  if (i === null || !r) return {}
  const flip = (i + 0.5) / Math.max(1, n.value) > 0.55
  return { left: xOf(i), bottom: `${Math.max(2, h(r.tokens))}px`, transform: flip ? 'translate(calc(-100% - 10px), 50%)' : 'translate(10px, 50%)' }
})
</script>

<template>
  <section class="tbgc @container w-full min-w-0 rounded-xl p-0.5 text-highlighted" :aria-labelledby="`${uid}-t`">
    <header class="flex h-[48px] items-center gap-2.5 ps-3 pe-2.5">
      <span class="tbgc-raised grid size-7 shrink-0 place-items-center rounded-lg">
        <slot name="icon"><UIcon :name="icon" class="tbgc-icon size-3.5" /></slot>
      </span>
      <h3 :id="`${uid}-t`" class="m-0 min-w-0 flex-1 truncate text-[14px] leading-5 font-medium">
        {{ title }}
      </h3>
      <button v-if="onAction" type="button" class="tbgc-raised tbgc-btn inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md ps-2.5 pe-2 text-[13px] leading-5 font-medium" @click="onAction()">
        {{ actionLabel }}<UIcon name="i-lucide-arrow-right" class="tbgc-dim tbgc-arrow size-3.5" />
      </button>
    </header>

    <div class="tbgc-raised tbgc-panel rounded-[10px] px-[18px] pt-3.5 pb-3.5">
      <div class="flex h-[26px] items-center gap-3">
        <span class="shrink-0 text-[18px] leading-6 font-medium tracking-[-0.2px] tabular-nums">{{ formatTokens(avg) }}{{ " " }}<span class="tbgc-dim text-[12px] font-normal tracking-normal">avg / run</span></span>
        <span class="tbgc-rule relative flex h-6 min-w-0 flex-1 items-center justify-center">
          <span class="tbgc-raised tbgc-pill relative inline-flex h-[22px] shrink-0 items-center gap-1 rounded-md px-2 text-[10px] leading-4 font-medium tracking-[0.5px] uppercase">
            <span class="tbgc-ink">Limit</span><span class="tbgc-faint">·</span><b class="tbgc-pink font-medium tabular-nums">{{ formatTokens(limit) }}</b>
          </span>
        </span>
        <span class="shrink-0 text-[12px] leading-4" :class="over ? 'tbgc-pink' : 'tbgc-dim'">{{ over ? `${over} over budget` : 'All within budget' }}</span>
      </div>

      <div class="relative mt-2 flex">
        <div class="relative w-[26px] shrink-0 text-[10px] leading-3" aria-hidden="true" :style="{ height: `${PLOT}px` }">
          <span class="tbgc-pink tbgc-glide absolute start-0 tabular-nums" :style="{ top: `${limitY - 6}px` }">{{ formatTokens(limit) }}</span>
          <span class="tbgc-faint absolute start-0" :style="{ top: `${PLOT - 6}px` }">0</span>
        </div>
        <div
          class="tbgc-chart relative ms-1.5 min-w-0 flex-1 rounded-md outline-none"
          role="group"
          tabindex="0"
          :aria-label="`Tokens per run, ${n} runs, ${over === 1 ? '1 over the limit' : `${over} over the limit`} – arrow keys show each one`"
          :aria-describedby="`${uid}-d`"
          :data-active="active !== null || undefined"
          :style="{ height: `${PLOT}px` }"
          @keydown="onKey"
          @blur="active = null"
          @mouseleave="active = null"
        >
          <div class="tbgc-bars absolute inset-0" aria-hidden="true">
            <span class="tbgc-limit tbgc-glide absolute inset-x-0 h-px" :style="{ top: `${limitY - 1}px` }" />
            <!-- As wide as the chart, so that a share of its own width is the bar's place -->
            <span v-for="(r, i) in runs" :key="r.id" class="tbgc-slot pointer-events-none absolute inset-0" :style="{ transform: `translateX(${xOf(i)})` }"><span
              class="tbgc-bar pointer-events-auto absolute bottom-0 left-0"
              :data-cut="r.tokens > top || undefined"
              :data-on="active === i || undefined"
              :style="{
                height: `${Math.max(2, h(r.tokens))}px`,
                animationDelay: `${Math.max(0, i - 2) * 22}ms`,
                '--c': colorOf(r.model),
                '--under': `${underPct(r.tokens)}%`,
              }"
              @mouseenter="active = i"
            /></span>
          </div>
          <div v-if="activeRun" class="tbgc-tip pointer-events-none absolute z-10 grid min-w-[132px] gap-0.5 rounded-lg px-2.5 py-2 text-[12px] leading-4" :style="tipStyle" aria-hidden="true">
            <div class="tbgc-ink flex items-center gap-1.5 font-medium whitespace-nowrap">
              <i class="size-[7px] shrink-0 rounded-full" :style="{ background: colorOf(activeRun.model) }" />
              <span>{{ activeRun.label ?? 'Run' }}</span>
              <span v-if="nameOf(activeRun.model)" class="tbgc-dim font-normal">· {{ nameOf(activeRun.model) }}</span>
            </div>
            <div class="tbgc-dim flex justify-between gap-3">
              <span>Tokens</span><b class="tbgc-ink font-medium tabular-nums">{{ formatTokens(activeRun.tokens) }}</b>
            </div>
            <div v-if="activeRun.tokens > limit" class="tbgc-dim flex justify-between gap-3">
              <span class="tbgc-dim">Over by</span><b class="tbgc-pink font-medium tabular-nums">{{ formatTokens(activeRun.tokens - limit) }}</b>
            </div>
          </div>
        </div>

      </div>

      <ul v-if="legend.keys.length" class="tbgc-legend m-0 mt-4 ms-8 flex h-4 list-none flex-wrap gap-x-4 overflow-hidden p-0 text-[12px] leading-4" aria-label="Models">
        <li v-for="k in legend.keys" :key="k.name" class="tbgc-dim inline-flex items-center gap-1.5 whitespace-nowrap">
          <i class="relative top-[0.5px] size-2 shrink-0 rounded-[2px]" :style="{ background: k.color }" />{{ k.name }}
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
  --ui-tbgc-focus: rgb(0 96 226 / 0.7);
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
  --ui-tbgc-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  background: rgb(0 0 0 / 0.02);
  box-shadow: inset 0 0 0 0.5px rgb(0 0 0 / 0.06);
}
.dark .tbgc, [data-theme="dark"] .tbgc {
  --ui-tbgc-focus: rgb(77 141 255 / 0.8);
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
.tbgc-btn { cursor: pointer; transition: background-color 160ms ease; }
.tbgc-btn:hover { background: color-mix(in oklab, var(--ui-tbgc-surface) 94%, var(--ui-tbgc-ink)); }
.tbgc-arrow { transition: transform 200ms var(--ui-tbgc-ease); }
.tbgc-btn:hover .tbgc-arrow { transform: translateX(2px); }
.tbgc-btn:focus-visible, .tbgc-chart:focus-visible { outline: 2px solid var(--ui-tbgc-focus); outline-offset: 2px; }
/* Hairline behind the limit pill, faded at both ends */
.tbgc-rule::before {
  content: '';
  position: absolute;
  inset: 12px 0 auto;
  height: 0.5px;
  background: linear-gradient(90deg, transparent, var(--ui-tbgc-faint) 30%, var(--ui-tbgc-faint) 70%, transparent);
}
@container (max-width: 420px) {
  .tbgc-rule { visibility: hidden; }
}
.tbgc-limit { background: color-mix(in srgb, var(--ui-tbgc-pink) 50%, transparent); }
.dark .tbgc-limit { background: color-mix(in srgb, var(--ui-tbgc-pink) 55%, transparent); }
.tbgc-glide { transition: top 620ms var(--ui-tbgc-ease); }
/* The oldest runs fade out at the left edge */
.tbgc-bars { -webkit-mask-image: linear-gradient(90deg, transparent, #000 18px); mask-image: linear-gradient(90deg, transparent, #000 18px); }
/* The mask already hides what sticks out; this keeps the wide slots from widening the page */
.tbgc-bars { overflow-x: clip; }
.tbgc-slot { transition: transform 620ms var(--ui-tbgc-ease); }
.tbgc-bar {
  width: 5px;
  translate: -50%;
  border-radius: 2.5px 2.5px 1px 1px;
  background: linear-gradient(to top, color-mix(in srgb, var(--c) 70%, transparent) var(--under), var(--ui-tbgc-pink) var(--under));
  transform-origin: bottom;
  transition: height 620ms var(--ui-tbgc-ease), opacity 200ms ease;
  animation: tbgc-grow 520ms var(--ui-tbgc-ease) backwards;
}
/* A wider hit area */
.tbgc-bar::before { content: ''; position: absolute; inset: -6px -4px 0; }
@keyframes tbgc-grow { from { transform: scaleY(0.1); opacity: 0; } }
/* A bar past the scale is cut at the top with a small break */
.tbgc-bar[data-cut]::after {
  content: '';
  position: absolute;
  top: 5px;
  left: -2px;
  right: -2px;
  height: 2px;
  background: var(--ui-tbgc-surface);
  transform: skewY(-20deg);
}
.tbgc-chart[data-active] .tbgc-bar:not([data-on]) { opacity: 0.3; }
.tbgc-tip {
  background: var(--ui-tbgc-surface);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.18);
  animation: tbgc-tip 160ms var(--ui-tbgc-ease) backwards;
}
.dark .tbgc-tip { box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6); }
@keyframes tbgc-tip { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .tbgc * { transition: none !important; animation: none !important; }
}
</style>
