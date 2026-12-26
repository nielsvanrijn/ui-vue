<script lang="ts">
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const plain = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

/** 1,284 below ten thousand, 2.5B above */
export function formatStat(n: number) {
  return Math.abs(n) >= 10_000 ? compact.format(n) : plain.format(n)
}

export function formatChange(n: number) {
  return `${Math.round(n * 10) / 10}%`
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch, type HTMLAttributes } from 'vue'

export interface StatCardProps {
  /** What the number is */
  label: string
  /** A number rolls when it changes and is shown through format; a string is shown as it is */
  value: number | string
  format?: (n: number) => string
  /** Change in percent against the period before – a small badge with an arrow */
  change?: number
  /** Gets the absolute value */
  changeFormat?: (n: number) => string
  /** Quiet text after the change, e.g. "vs last week" */
  changeLabel?: string
  /** A rise is bad news – red – and a fall good news – green */
  lowerIsBetter?: boolean
  /** Iconify name for a 16px icon before the label – or use the icon slot */
  icon?: string
  /** The chart below the number or to its right */
  layout?: 'stacked' | 'inline'
  /** Placeholders instead of number, change and chart – the card keeps its size */
  loading?: boolean
  /** Makes the whole card a link */
  href?: string
  /** Makes the whole card a button */
  onClick?: (e: MouseEvent) => void
  /** Extra attributes for the link or button, e.g. role="tab" and aria-selected */
  hitProps?: HTMLAttributes & Record<string, unknown>
  /** One card of a set is picked: false fades the card's content */
  selected?: boolean
}

const props = withDefaults(defineProps<StatCardProps>(), {
  format: formatStat,
  changeFormat: formatChange,
  layout: 'stacked',
  selected: undefined,
})

defineSlots<{
  /** Any chart – a sparkline fits it exactly */
  chart?: () => unknown
  /** The card's last row */
  footer?: () => unknown
  /** A small control in the top right corner; stays clickable on a link card */
  action?: () => unknown
  icon?: () => unknown
}>()

const uid = useId()
const root = ref<HTMLElement>()

// --- The number rolls up from zero on first view and to each new value
const shown = ref(typeof props.value === 'number' ? 0 : NaN)
let raf = 0
let seen = false
let io: IntersectionObserver | undefined
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function roll(to: number) {
  cancelAnimationFrame(raf)
  if (reduced()) return void (shown.value = to)
  const from = Number.isFinite(shown.value) ? shown.value : 0
  const t0 = performance.now()
  const dur = 600
  const tick = (t: number) => {
    // The first frame's timestamp can predate t0, which would dip below the start
    const k = Math.min(1, Math.max(0, (t - t0) / dur))
    shown.value = from + (to - from) * (1 - (1 - k) ** 3)
    if (k < 1) raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}

watch(() => [props.value, props.loading] as const, ([v, loading], [, wasLoading]) => {
  if (typeof v !== 'number' || loading || !seen) return
  // Fresh data after a load counts up from zero again
  if (wasLoading) shown.value = 0
  roll(v)
})

onMounted(() => {
  if (typeof props.value !== 'number') return
  io = new IntersectionObserver((entries) => {
    if (!entries.some(e => e.isIntersecting)) return
    io?.disconnect()
    seen = true
    if (!props.loading) roll(props.value as number)
  })
  io.observe(root.value!)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  io?.disconnect()
})

const finalText = computed(() => (typeof props.value === 'number' ? props.format(props.value) : props.value))
const visibleText = computed(() => (typeof props.value === 'number' ? props.format(Number.isFinite(shown.value) ? shown.value : 0) : props.value))

const hasChange = computed(() => typeof props.change === 'number' && Number.isFinite(props.change))
const trend = computed(() => {
  if (!hasChange.value) return 'flat'
  const shown = props.changeFormat(Math.abs(props.change!))
  if (props.change === 0 || Number.parseFloat(shown) === 0) return 'flat'
  return props.change! > 0 ? 'up' : 'down'
})
const tone = computed(() => (trend.value === 'flat' ? 'flat' : (trend.value === 'up') !== props.lowerIsBetter ? 'good' : 'bad'))
const changeWords = computed(() => {
  if (!hasChange.value) return ''
  const amount = props.changeFormat(Math.abs(props.change!))
  const head = trend.value === 'flat' ? 'unchanged' : `${trend.value} ${amount}`
  return props.changeLabel ? `${head} ${props.changeLabel}` : head
})
const hitLabel = computed(() => `${props.label}: ${finalText.value}${changeWords.value ? `, ${changeWords.value}` : ''}`)
const interactive = computed(() => !!props.href || !!props.onClick)
</script>

<template>
  <section
    ref="root"
    class="stc relative min-w-0 rounded-[10px] text-[13px] leading-5 tabular-nums"
    :class="[interactive && 'stc-hit', layout === 'inline' && 'stc-inline']"
    :aria-labelledby="interactive ? undefined : `${uid}-label`"
    :aria-busy="loading || undefined"
    :data-selected="selected === false ? 'false' : undefined"
  >
    <a
      v-if="href"
      v-bind="hitProps"
      :href="href"
      class="stc-target absolute inset-0 rounded-[inherit] outline-none"
      :aria-label="hitLabel"
      @click="onClick?.($event)"
    />
    <button
      v-else-if="onClick"
      v-bind="hitProps"
      type="button"
      class="stc-target absolute inset-0 cursor-pointer rounded-[inherit] outline-none"
      :aria-label="hitLabel"
      @click="onClick?.($event)"
    />

    <div class="stc-body pointer-events-none relative px-4 pt-3.5 pb-4" :class="layout === 'inline' ? 'grid grid-cols-[minmax(0,1fr)_44%] items-end gap-x-4 gap-y-3' : 'flex flex-col gap-3'">
      <div class="stc-fade min-w-0 shrink-0">
        <p :id="`${uid}-label`" class="m-0 flex min-w-0 items-center gap-1.5 text-[var(--stc-muted)]" :class="$slots.action && 'pe-8'">
          <slot name="icon">
            <UIcon v-if="icon" :name="icon" class="size-4 shrink-0" />
          </slot>
          <span class="truncate">{{ label }}</span>
        </p>

        <template v-if="loading">
          <p class="mt-0.5 mb-0 text-2xl leading-8">
            <span class="stc-skel inline-block h-6 w-24 align-baseline" />
          </p>
          <p class="mt-1 mb-0 flex h-5">
            <span class="stc-skel block h-5 w-30" />
          </p>
        </template>
        <template v-else>
          <p class="mt-0.5 mb-0 text-2xl leading-8 font-medium tracking-[-0.01em] wrap-anywhere text-[var(--stc-strong)]">
            <span aria-hidden="true">{{ visibleText }}</span>
            <span class="sr-only">{{ finalText }}</span>
          </p>
          <p v-if="hasChange || changeLabel" class="mt-1 mb-0 flex h-5 min-w-0 items-center gap-1.5 text-xs leading-4 text-[var(--stc-dim)]">
            <span v-if="hasChange" class="stc-badge inline-flex h-5 shrink-0 items-center gap-1 rounded-[5px] px-1.5 font-medium" :data-tone="tone">
              <svg v-if="trend !== 'flat'" width="7" height="7" viewBox="0 0 8 8" aria-hidden="true" :class="trend === 'down' && '-scale-y-100'"><path d="M4 1.2 7.2 6.4H.8L4 1.2Z" fill="currentColor" /></svg>
              <span aria-hidden="true">{{ changeFormat(Math.abs(change!)) }}</span>
              <span class="sr-only">{{ changeWords }}</span>
            </span>
            <span v-if="changeLabel" class="truncate" :aria-hidden="hasChange || undefined">{{ changeLabel }}</span>
          </p>
        </template>
      </div>

      <div v-if="$slots.chart" class="stc-fade stc-chart min-w-0 flex-1">
        <span v-if="loading" class="stc-skel block h-[var(--ui-statc-skel-h,40px)] w-full" />
        <div v-else class="pointer-events-auto">
          <slot name="chart" />
        </div>
      </div>

      <div v-if="$slots.footer" class="stc-fade col-span-full min-w-0 text-xs text-[var(--stc-dim)]">
        <slot name="footer" />
      </div>
    </div>

    <div v-if="$slots.action" class="absolute top-2.5 right-2.5 z-[1]">
      <slot name="action" />
    </div>
  </section>
</template>

<style>
.stc {
  --stc-bg: #fff;
  --stc-text: rgba(0, 0, 0, 0.88);
  --stc-strong: #000;
  --stc-muted: rgba(0, 0, 0, 0.61);
  --stc-dim: rgba(0, 0, 0, 0.45);
  --stc-good: #1e8a4f;
  --stc-good-bg: rgba(95, 200, 138, 0.1);
  --stc-bad: #c4320a;
  --stc-bad-bg: rgba(240, 68, 56, 0.1);
  --stc-flat-bg: rgba(0, 0, 0, 0.05);
  --stc-skel: rgba(0, 0, 0, 0.05);
  --stc-sheen: rgba(255, 255, 255, 0.7);
  --stc-sh: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --stc-sh-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.08), 0 4px 12px -4px rgba(0, 0, 0, 0.08);
  background: var(--stc-bg);
  color: var(--stc-text);
  box-shadow: var(--stc-sh);
  transition: box-shadow 160ms ease;
  container: stc / inline-size;
}
.dark .stc, [data-theme="dark"] .stc {
  --stc-bg: #1c1c1e;
  --stc-text: rgba(255, 255, 255, 0.9);
  --stc-strong: #fff;
  --stc-muted: rgba(255, 255, 255, 0.62);
  --stc-dim: rgba(255, 255, 255, 0.46);
  --stc-good: #5fc88a;
  --stc-good-bg: rgba(125, 207, 159, 0.12);
  --stc-bad: #ff8a7a;
  --stc-bad-bg: rgba(255, 107, 95, 0.12);
  --stc-flat-bg: rgba(255, 255, 255, 0.07);
  --stc-skel: rgba(255, 255, 255, 0.06);
  --stc-sheen: rgba(255, 255, 255, 0.06);
  --stc-sh: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --stc-sh-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 4px 12px -4px rgba(0, 0, 0, 0.6);
}
/* Too narrow for the figure beside its chart: the chart moves below */
@container stc (max-width: 239px) {
  .stc-inline > .stc-body { grid-template-columns: minmax(0, 1fr); }
}
.stc-hit:hover { box-shadow: var(--stc-sh-hover); }
.stc-target:focus-visible { box-shadow: 0 0 0 2px var(--ui-primary); }
.stc-badge[data-tone="good"] { color: var(--stc-good); background: var(--stc-good-bg); }
.stc-badge[data-tone="bad"] { color: var(--stc-bad); background: var(--stc-bad-bg); }
.stc-badge[data-tone="flat"] { color: var(--stc-muted); background: var(--stc-flat-bg); }
.stc-fade { transition: opacity 260ms ease; }
.stc[data-selected="false"] .stc-fade { opacity: 0.5; }
.stc-skel {
  position: relative;
  overflow: hidden;
  border-radius: 4px;
  background: var(--stc-skel);
}
.stc-skel::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, var(--stc-sheen), transparent);
  animation: stc-sheen 1.6s ease-in-out infinite;
}
@keyframes stc-sheen {
  from { transform: translateX(-100%); }
  to { transform: translateX(100%); }
}
@media (prefers-reduced-motion: reduce) {
  .stc-skel::after { animation: none; opacity: 0; }
}
</style>
