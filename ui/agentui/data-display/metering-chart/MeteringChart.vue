<script lang="ts">
export interface MeteringPart {
  label: string
  value: number
  /** Iconify name of the part's logo */
  logo?: string
  /** CSS color of the logo */
  color?: string
}

export interface MeteringDay {
  label: string
  value?: number | null
  breakdown?: MeteringPart[]
}

export interface MeteringTotal {
  label: string
  value: number
  format?: (n: number) => string
}

const defaultFormat = (n: number) => Math.round(n).toLocaleString('en-US')
export function compact(n: number) {
  const a = Math.abs(n)
  if (a >= 1e6) return `${+(n / 1e6).toFixed(1)}M`
  if (a >= 1e4) return `${Math.round(n / 1e3)}k`
  if (a >= 1e3) return `${+(n / 1e3).toFixed(1)}k`
  return String(Math.round(n))
}

function niceAxis(max: number) {
  if (!(max > 0)) return { max: 3, step: 1 }
  const raw = max / 3
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 1.5, 2, 2.5, 3, 5, 10].find(s => s * mag >= raw) ?? 10) * mag
  return { max: Math.ceil(max / step) * step, step }
}

/** Whole percentages that add up to 100 (largest remainder) */
function percents(values: number[]) {
  const sum = values.reduce((a, b) => a + b, 0)
  if (!(sum > 0)) return values.map(() => 0)
  const raw = values.map(v => (v / sum) * 100)
  const out = raw.map(Math.floor)
  let left = 100 - out.reduce((a, b) => a + b, 0)
  raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f).forEach(({ i }) => {
    if (left-- > 0) out[i]!++
  })
  return out
}

function lerpHex(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const ch = (s: number) => Math.round(((pa >> s) & 255) + (((pb >> s) & 255) - ((pa >> s) & 255)) * t)
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`
}
function drift(colors: string[], t: number) {
  if (colors.length < 2 || !colors.every(c => /^#[0-9a-f]{6}$/i.test(c))) return colors[0] ?? 'currentColor'
  const x = t * (colors.length - 1)
  const i = Math.min(colors.length - 2, Math.floor(x))
  return lerpHex(colors[i]!, colors[i + 1]!, x - i)
}

const PALETTE = ['#b9dafa', '#c6d2f5', '#d4cbf3', '#dccff1', '#e8dfec', '#dcdcef', '#d2d7f3']
const easeOut = (t: number) => 1 - (1 - t) ** 3
/** cubic-bezier(0.22, 1, 0.36, 1), the curve of the other bars */
function glide(x: number) {
  let lo = 0
  let hi = 1
  let s = x
  for (let i = 0; i < 20; i++) {
    const at = 3 * (1 - s) ** 2 * s * 0.22 + 3 * (1 - s) * s * s * 0.36 + s ** 3
    if (at < x) lo = s
    else hi = s
    s = (lo + hi) / 2
  }
  return 3 * (1 - s) ** 2 * s + 3 * (1 - s) * s * s + s ** 3
}
</script>

<script setup lang="ts">
import type { FunctionalComponent } from 'vue'
import { computed, createVNode, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { pace } from '../../agents/_shared/pace'

export interface MeteringChartProps {
  title?: string
  data: MeteringDay[]
  totals?: MeteringTotal[]
  /** The span on the right, e.g. "Sep 1 – Sep 21" */
  period?: string
  /** The last bar is today and still counting */
  live?: boolean
  /** Text next to the title – "Real-time" when live; empty for none */
  badge?: string
  format?: (n: number) => string
  axisFormat?: (n: number) => string
  /** Hex colors the bars drift through from left to right */
  colors?: string[]
  /** Color of the live bar */
  accent?: string
  /** Height of the plot in px */
  height?: number
  emptyText?: string
  breakdownLimit?: number
  otherLabel?: string
}

const props = withDefaults(defineProps<MeteringChartProps>(), {
  title: undefined,
  totals: () => [],
  period: undefined,
  live: false,
  badge: undefined,
  format: defaultFormat,
  axisFormat: compact,
  colors: undefined,
  accent: '#5e5cff',
  height: 168,
  emptyText: 'No usage yet',
  breakdownLimit: 4,
  otherLabel: 'Other',
})
defineSlots<{
  /** Replaces a breakdown part's logo in the tag */
  logo?: (props: { part: MeteringPart }) => unknown
}>()

const uid = useId()
const badgeText = computed(() => props.badge ?? (props.live ? 'Real-time' : ''))

const valid = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0
const days = computed(() => props.data.map((d, i) => ({
  ...d,
  i,
  ok: valid(d.value),
  v: valid(d.value) ? d.value : 0,
  isLive: props.live && i === props.data.length - 1,
})))
const empty = computed(() => !days.value.some(d => d.ok && d.v > 0))
const axis = computed(() => niceAxis(Math.max(0, ...days.value.map(d => d.v))))
const ticks = computed(() => {
  const out: number[] = []
  for (let t = 0; t <= axis.value.max + 1e-9; t += axis.value.step) out.push(t)
  return out
})

// Each bar's top color drifts left to right
const palette = computed(() => props.colors ?? PALETTE)
const colorOf = (i: number) => drift(palette.value, days.value.length > 1 ? i / (days.value.length - 1) : 0)

// Bars stay 11px wide and thin out, counted back from today, when the plot gets narrow
const plot = ref<HTMLElement>()
const width = ref(0)
const every = computed(() => {
  if (!width.value) return 1
  const fit = Math.max(1, Math.floor(width.value / 16))
  return Math.max(1, Math.ceil(days.value.length / fit))
})
const visible = computed(() => days.value.filter(d => (days.value.length - 1 - d.i) % every.value === 0))
const labelStep = computed(() => {
  const n = visible.value.length
  return Math.max(1, Math.round(n / 3.5))
})
const labelled = (k: number) => {
  const s = labelStep.value
  return s === 1 || (visible.value.length - 1 - k - Math.max(0, s - 2)) % s === 0
}

let reduced = false
const top = (v: number) => `${100 - Math.min(100, (v / axis.value.max) * 100)}%`

/** Runs `step` from 0 to 1 in 600 ms, every `gap` ms or every frame */
function runner() {
  let halt = () => {}
  return {
    stop: () => halt(),
    run(step: (t: number) => void, gap = 0) {
      halt()
      const t0 = performance.now()
      halt = pace((now) => {
        const t = Math.min(1, (now - t0) / 600)
        step(t)
        return t < 1
      }, gap)
    },
  }
}

// Totals roll to their new values
const totalShown = ref<number[]>(props.totals.map(t => t.value))
const roll = runner()
watch(() => props.totals.map(t => t.value), (to) => {
  const from = to.map((v, i) => totalShown.value[i] ?? v)
  if (reduced) {
    roll.stop()
    totalShown.value = to
    return
  }
  roll.run(t => (totalShown.value = to.map((v, i) => from[i]! + (v - from[i]!) * easeOut(t))), 30)
})
// Redraws on its own, not with the whole chart
const RolledTotal: FunctionalComponent<{ i: number }> = ({ i }) => {
  const t = props.totals[i]!
  return (t.format ?? props.format)(totalShown.value[i] ?? t.value)
}
RolledTotal.props = ['i']

// The live bar grows a few pixels at a time, so it is written per whole device pixel
const share = (v: number) => Math.min(1, v / axis.value.max)
const liveDay = computed(() => days.value.find(d => d.isLive))
const liveShown = ref(liveDay.value ? share(liveDay.value.v) : 0)
const grow = runner()
watch(() => [liveDay.value?.label, liveDay.value ? share(liveDay.value.v) : 0] as const, ([label, to], [before]) => {
  const from = liveShown.value
  if (reduced || label !== before) {
    grow.stop()
    liveShown.value = to
    return
  }
  const px = props.height * window.devicePixelRatio
  grow.run(t => (liveShown.value = t < 1 ? Math.round((from + (to - from) * glide(t)) * px) / px : to), Math.abs(to - from) * props.height < 8 ? 30 : 0)
}, { flush: 'sync' })
const DayBar: FunctionalComponent<{ live: boolean, v: number }> = p => createVNode('span', { 'class': 'mtr-bar', 'data-live': p.live || undefined, 'style': { height: `${(p.live ? liveShown.value : share(p.v)) * 100}%` } })
DayBar.props = ['live', 'v']

const entered = ref(false)
let ro: ResizeObserver | undefined
onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (plot.value) {
    width.value = plot.value.clientWidth
    ro = new ResizeObserver(([e]) => (width.value = e!.contentRect.width))
    ro.observe(plot.value)
  }
  requestAnimationFrame(() => (entered.value = true))
})
onBeforeUnmount(() => {
  roll.stop()
  grow.stop()
  ro?.disconnect()
})

// The tag
const active = ref<number | null>(null)
const activeDay = computed(() => (active.value === null ? null : days.value[active.value] ?? null))
const activePos = computed(() => {
  if (active.value === null) return -1
  return visible.value.findIndex(d => d.i === active.value)
})
const parts = computed(() => {
  const b = activeDay.value?.breakdown?.filter(p => valid(p.value))
  if (!b?.length) return []
  const sorted = [...b].sort((x, y) => y.value - x.value)
  const head = sorted.slice(0, props.breakdownLimit)
  const rest = sorted.slice(props.breakdownLimit)
  const list: MeteringPart[] = rest.length ? [...head, { label: props.otherLabel, value: rest.reduce((a, p) => a + p.value, 0) }] : head
  const pct = percents(list.map(p => p.value))
  return list.map((p, i) => ({ ...p, pct: pct[i]! }))
})
const tagLabel = computed(() => {
  const d = activeDay.value
  if (!d) return ''
  const head = `${d.ok ? props.format(d.v) : 'No data'}, ${d.label}${d.isLive ? ', live' : ''}`
  return parts.value.length ? `${head}. ${parts.value.map(p => `${p.label} ${p.pct}%`).join(', ')}` : head
})

function onKey(e: KeyboardEvent) {
  const list = visible.value
  if (!list.length) return
  const pos = activePos.value
  let next: number | null = null
  if (e.key === 'ArrowRight') next = pos < 0 ? list.length - 1 : Math.min(list.length - 1, pos + 1)
  else if (e.key === 'ArrowLeft') next = pos < 0 ? list.length - 1 : Math.max(0, pos - 1)
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = list.length - 1
  else if (e.key === 'Escape') { active.value = null; return }
  else return
  e.preventDefault()
  active.value = list[next]!.i
}
const slotOf = (k: number) => ((k + 0.5) / Math.max(1, visible.value.length)) * 100
// The breakdown tag sits 14px beside the bar, on the side with more room
const tagLeft = computed(() => {
  const pos = activePos.value
  const center = (slotOf(pos) / 100) * width.value
  return Math.round(slotOf(pos) > 50 ? center - 226 : center + 14)
})
</script>

<template>
  <section class="mtr @container w-full min-w-0 rounded-[10px] px-4 pt-3.5 pb-3 text-[13px]/5 tabular-nums" :aria-labelledby="title ? `${uid}-t` : undefined" :style="{ '--mtr-accent': accent }">
    <header class="mtr-head flex items-center gap-2.5">
      <h3 v-if="title" :id="`${uid}-t`" class="mtr-hi m-0 truncate text-[15px]/6 font-medium">
        {{ title }}
      </h3>
      <span v-if="badgeText" class="mtr-badge inline-flex h-5 shrink-0 items-center gap-1.5 rounded-[5px] px-1.5 text-xs">
        <span v-if="live" class="mtr-spin" aria-hidden="true">
          <svg class="block" width="12" height="12" viewBox="0 0 16 16">
            <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-opacity="0.22" stroke-width="2" />
            <path d="M8 2a6 6 0 0 1 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
        </span>{{ badgeText }}
      </span>
      <span v-if="period" class="mtr-period mtr-dim ms-auto shrink-0 text-xs">{{ period }}</span>
    </header>

    <dl v-if="totals.length" class="m-0 mt-1.5 flex flex-wrap items-baseline gap-x-5 gap-y-1">
      <div v-for="(t, i) in totals" :key="t.label" class="flex items-baseline gap-1.5">
        <dt class="mtr-muted text-[13px]/6">{{ t.label }}</dt>
        <dd class="m-0 text-[15px]/6 font-medium">
          <span aria-hidden="true"><RolledTotal :i="i" /></span>
          <span class="sr-only">{{ (t.format ?? format)(t.value) }}</span>
        </dd>
      </div>
    </dl>

    <div class="mt-6 flex">
      <div class="relative w-9 shrink-0" :style="{ height: `${height}px` }" aria-hidden="true">
        <span v-for="t in ticks" :key="t" class="mtr-tick mtr-dim absolute end-3 -translate-y-1/2 text-[11px]/4" :style="{ top: top(t) }">{{ axisFormat(t) }}</span>
      </div>
      <div ref="plot" class="relative min-w-0 flex-1" :style="{ height: `${height}px` }">
        <div class="pointer-events-none absolute inset-0" aria-hidden="true">
          <span v-for="t in ticks" :key="t" class="mtr-grid absolute inset-x-0" :style="{ top: top(t) }" />
        </div>
        <p v-if="empty" class="mtr-dim absolute inset-0 m-0 grid place-items-center text-xs">
          {{ emptyText }}
        </p>
        <div
          v-else
          class="mtr-plot absolute inset-0 grid outline-none"
          :style="{ gridTemplateColumns: `repeat(${visible.length}, minmax(0, 1fr))` }"
          role="img"
          tabindex="0"
          :aria-label="`${title ?? 'Usage'} per day, ${data.length} days. Use the arrow keys to read each day.`"
          :aria-describedby="activeDay ? `${uid}-tag` : undefined"
          :data-active="active !== null || undefined"
          :data-entered="entered || undefined"
          @keydown="onKey"
          @blur="active = null"
          @mouseleave="active = null"
        >
          <div
            v-for="(d, k) in visible"
            :key="d.label + d.i"
            class="mtr-slot relative flex h-full items-end justify-center"
            :data-on="active === d.i || undefined"
            @mouseenter="active = d.i"
          >
            <DayBar v-if="d.ok" :live="d.isLive" :v="d.v" :style="{ '--c': colorOf(d.i), 'animationDelay': `${k * 28}ms` }" />
          </div>
        </div>

        <!-- The tag: beside the bar with a breakdown, above it without -->
        <Transition name="mtr-fade">
          <div
            v-if="activeDay"
            :id="`${uid}-tag`"
            class="mtr-tag pointer-events-none absolute z-10 rounded-lg text-[11px]/4"
            :data-parts="parts.length ? '' : undefined"
            :style="parts.length
              ? { left: `${tagLeft}px`, top: '16px' }
              : { left: `${slotOf(activePos)}%`, bottom: `calc(${share(activeDay.v) * 100}% + 10px)` }"
          >
            <div class="flex items-baseline gap-1.5 whitespace-nowrap">
              <span class="font-medium tabular-nums">{{ activeDay.ok ? format(activeDay.v) : '–' }}</span>
              <span class="mtr-tag-dim">{{ activeDay.label }}<template v-if="activeDay.isLive"> · live</template></span>
            </div>
            <ul v-if="parts.length" class="mtr-parts m-0 mt-1.5 grid list-none gap-[3px] p-0 pt-1.5">
              <li v-for="p in parts" :key="p.label" class="grid h-4 grid-cols-[14px_minmax(0,1fr)_36px_30px] items-center gap-2">
                <span class="grid size-3.5 place-items-center">
                  <slot name="logo" :part="p">
                    <UIcon v-if="p.logo" :name="p.logo" class="size-3" :style="{ color: p.color }" />
                    <span v-else class="mtr-dot" />
                  </slot>
                </span>
                <span class="mtr-tag-label min-w-0 truncate">{{ p.label }}</span>
                <span class="mtr-share" :style="{ '--c': activeDay.isLive ? accent : colorOf(activeDay.i) }"><span :data-live="activeDay.isLive || undefined" :style="{ width: `${p.pct}%` }" /></span>
                <span class="text-end font-medium tabular-nums">{{ p.pct }}%</span>
              </li>
            </ul>
          </div>
        </Transition>
        <span class="sr-only" aria-live="polite">{{ tagLabel }}</span>
      </div>
    </div>

    <div class="ms-9 grid h-[26px] items-start pt-2.5" :style="{ gridTemplateColumns: `repeat(${visible.length}, minmax(0, 1fr))` }" aria-hidden="true">
      <span v-for="(d, k) in visible" :key="d.label + d.i" class="relative flex justify-center">
        <span v-if="labelled(k)" class="mtr-dim absolute text-[11px]/4 whitespace-nowrap">{{ d.label }}</span>
      </span>
    </div>
  </section>
</template>

<style>
.mtr {
  --ui-mtr-bg: #fff;
  --ui-mtr-fg: rgb(0 0 0 / 0.88);
  --ui-mtr-hi: #000;
  --ui-mtr-muted: rgb(0 0 0 / 0.61);
  --ui-mtr-dim: rgb(0 0 0 / 0.45);
  --ui-mtr-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --ui-mtr-badge-bg: rgb(238 62 158 / 0.1);
  --ui-mtr-badge: #e0338f;
  --ui-mtr-grid: rgb(117 117 117 / 0.25);
  --ui-mtr-fade: 42%;
  --ui-mtr-tag: rgb(0 0 0 / 0.88);
  --ui-mtr-tag-fg: #fcfcfc;
  --ui-mtr-tag-line: rgb(255 255 255 / 0.16);
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  background: var(--ui-mtr-bg);
  color: var(--ui-mtr-fg);
  box-shadow: var(--ui-mtr-shadow);
}
.dark .mtr, [data-theme='dark'] .mtr {
  --ui-mtr-bg: #1c1c1e;
  --ui-mtr-fg: rgb(255 255 255 / 0.9);
  --ui-mtr-hi: #fff;
  --ui-mtr-muted: rgb(255 255 255 / 0.62);
  --ui-mtr-dim: rgb(255 255 255 / 0.46);
  --ui-mtr-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --ui-mtr-badge-bg: rgb(238 62 158 / 0.18);
  --ui-mtr-badge: #f472b6;
  --ui-mtr-grid: rgb(255 255 255 / 0.14);
  --ui-mtr-fade: 24%;
  /* The tag inverts: light on a dark page */
  --ui-mtr-tag: rgb(255 255 255 / 0.92);
  --ui-mtr-tag-fg: #111;
  --ui-mtr-tag-line: rgb(0 0 0 / 0.1);
}
.mtr-hi { color: var(--ui-mtr-hi); }
.mtr-muted { color: var(--ui-mtr-muted); }
.mtr-dim { color: var(--ui-mtr-dim); }
.mtr-badge { background: var(--ui-mtr-badge-bg); color: var(--ui-mtr-badge); }
.mtr-spin { flex-shrink: 0; animation: mtr-spin 0.9s linear infinite; }
@keyframes mtr-spin { to { transform: rotate(360deg); } }
.mtr-grid { border-top: 1px dashed var(--ui-mtr-grid); }
.mtr-plot { cursor: default; }
.mtr-plot:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 4px; border-radius: 6px; }
.mtr-bar {
  position: relative;
  width: 11px;
  overflow: hidden;
  border-radius: 3.5px;
  background: linear-gradient(var(--c), color-mix(in srgb, var(--c) var(--ui-mtr-fade), transparent));
  transform-origin: bottom;
  transition: height 600ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms;
}
/* Pastel tops deepen on a dark card */
.dark :is(.mtr-bar, .mtr-share > span):not([data-live]), [data-theme='dark'] :is(.mtr-bar, .mtr-share > span):not([data-live]) { filter: saturate(2.6) brightness(0.82); }
.mtr-plot:not([data-entered]) .mtr-bar { transform: scaleY(0); }
.mtr-plot[data-entered] .mtr-bar { animation: mtr-rise 900ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
@keyframes mtr-rise { from { transform: scaleY(0); } }
.mtr-bar[data-live] { transition: opacity 180ms; background: linear-gradient(var(--mtr-accent), color-mix(in srgb, var(--mtr-accent) 58%, transparent)); }
.mtr-bar[data-live]::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, transparent, rgb(255 255 255 / 0.45), transparent);
  transform: translateY(-100%);
  animation: mtr-sheen 2.4s ease-in-out infinite;
}
@keyframes mtr-sheen { 0% { transform: translateY(100%); } 50%, 100% { transform: translateY(-100%); } }
.mtr-plot[data-active] .mtr-slot:not([data-on]) .mtr-bar { opacity: 0.35; }
.mtr-tag {
  padding: 7px 10px 8px;
  background: var(--ui-mtr-tag);
  color: var(--ui-mtr-tag-fg);
  transition: left 140ms cubic-bezier(0.22, 1, 0.36, 1), top 140ms cubic-bezier(0.22, 1, 0.36, 1), bottom 140ms ease, opacity 140ms, translate 180ms cubic-bezier(0.22, 1, 0.36, 1);
}
@starting-style { .mtr-tag { opacity: 0; translate: 0 3px; } }
.mtr-tag.mtr-fade-leave-to { opacity: 0; }
.mtr-tag[data-parts] { width: 212px; }
.mtr-tag:not([data-parts]) { padding: 5px 9px; transform: translateX(-50%); }
.mtr-tag-dim { opacity: 0.66; }
.mtr-tag-label { opacity: 0.72; }
.mtr-parts { border-top: 1px solid var(--ui-mtr-tag-line); }
.mtr-dot { width: 5px; height: 5px; border-radius: 9999px; background: currentColor; opacity: 0.4; }
.mtr-share { position: relative; width: 36px; height: 4px; flex-shrink: 0; border-radius: 9999px; background: var(--ui-mtr-tag-line); overflow: hidden; }
.mtr-share > span { position: absolute; inset-block: 0; inset-inline-start: 0; border-radius: 9999px; background: var(--c); transition: width 300ms cubic-bezier(0.22, 1, 0.36, 1); }
@container (max-width: 420px) {
  .mtr-head { flex-wrap: wrap; }
  .mtr-period { width: 100%; margin-inline-start: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .mtr * { transition: none !important; animation: none !important; }
  .mtr-plot .mtr-bar { transform: none !important; }
  .mtr-bar[data-live]::after { display: none; }
}
</style>
