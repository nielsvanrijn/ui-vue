<script lang="ts">
export interface UsagePart {
  label: string
  value: number
  /** CSS color – without it the part gets a shade of the accent, then a gray */
  color?: string
}

export interface UsageLimit {
  label: string
  used: number
  /** Leave out or null for unlimited */
  total?: number | null
  unit?: string
  decimals?: number
}

export interface UsagePeriod {
  id: string
  label: string
}

export interface UsageDay {
  label: string
  /** null for days still to come */
  value: number | null
}

export type UsageState = 'ok' | 'warn' | 'limit'

const SHADES = ['var(--um-c1)', 'var(--um-c2)', 'var(--um-c3)', 'var(--um-c4)']
const DAY = 86_400_000

const fmt = (n: number, decimals = 0) => n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
const ease = (t: number) => 1 - (1 - t) ** 3
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface UsageMeterProps {
  /** Credits included in the plan – the bar's full width */
  total: number
  /** What the credits went into in the shown period */
  used: UsagePart[]
  limits?: UsageLimit[]
  periods?: UsagePeriod[]
  /** Controlled period id */
  period?: string
  defaultPeriod?: string
  resetAt?: Date | string | number
  daily?: UsageDay[]
  title?: string
  plan?: string
  unit?: string
  /** Share (0–1) from which the meter and the limits warn */
  warnAt?: number
  upgradeLabel?: string
  topUpLabel?: string
}

const props = withDefaults(defineProps<UsageMeterProps>(), {
  limits: () => [],
  period: undefined,
  title: 'Usage',
  unit: 'credits',
  warnAt: 0.8,
  upgradeLabel: 'Upgrade',
  topUpLabel: 'Add credits',
})

const emit = defineEmits<{
  'update:period': [id: string]
  'upgrade': [state: UsageState]
}>()

const uid = useId()

// Period switch – controlled or not
const innerPeriod = ref(props.defaultPeriod ?? props.periods?.[0]?.id)
const currentPeriod = computed(() => props.period ?? innerPeriod.value)
function pick(id: string) {
  innerPeriod.value = id
  emit('update:period', id)
}
const radios = ref<HTMLButtonElement[]>([])
function onSwitchKey(e: KeyboardEvent, i: number) {
  const n = props.periods?.length ?? 0
  if (!n) return
  let next = -1
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % n
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + n) % n
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = n - 1
  if (next < 0) return
  e.preventDefault()
  pick(props.periods![next]!.id)
  radios.value[next]?.focus()
}

const pill = ref<{ x: number, w: number } | null>(null)
const switchEl = ref<HTMLElement>()
function measurePill() {
  const i = props.periods?.findIndex(p => p.id === currentPeriod.value) ?? -1
  const b = radios.value[i]
  pill.value = b ? { x: b.offsetLeft, w: b.offsetWidth } : null
}
watch(currentPeriod, () => nextTick(measurePill))

// Each label keeps its shade, also when parts come and go
const colorIndex = new Map<string, number>()
function colorOf(p: { label: string, color?: string }) {
  if (p.color) return p.color
  if (!colorIndex.has(p.label)) colorIndex.set(p.label, colorIndex.size)
  return SHADES[colorIndex.get(p.label)!] ?? 'var(--um-c5)'
}

// One frame loop drives every number and width, so they stay in step
type Snapshot = { parts: Record<string, number>, limits: Record<string, number> }
const snap = (): Snapshot => ({
  parts: Object.fromEntries(props.used.map(p => [p.label, p.value])),
  limits: Object.fromEntries(props.limits.map(l => [l.label, l.used])),
})
const zero = (): Snapshot => ({ parts: {}, limits: {} })
const from = ref<Snapshot>(zero())
const to = ref<Snapshot>(snap())
const t = ref(0)
// The numbers count at half the pace of the bars, which nobody can read faster anyway
const tCount = ref(0)
let raf = 0
let reduced = false

const lerp = (a = 0, b = 0, at = t.value) => a + (b - a) * ease(at)
const shownParts = computed<Record<string, number>>(() => {
  const out: Record<string, number> = {}
  for (const k of new Set([...Object.keys(from.value.parts), ...Object.keys(to.value.parts)])) out[k] = lerp(from.value.parts[k], to.value.parts[k])
  return out
})
const shownLimit = (label: string, at = t.value) => lerp(from.value.limits[label], to.value.limits[label], at)

function animate(next: Snapshot, duration = 720) {
  cancelAnimationFrame(raf)
  from.value = { parts: { ...shownParts.value }, limits: Object.fromEntries(props.limits.map(l => [l.label, shownLimit(l.label)])) }
  to.value = next
  if (reduced) {
    t.value = tCount.value = 1
    prune()
    return
  }
  t.value = tCount.value = 0
  const start = performance.now()
  let counted = start
  const frame = (now: number) => {
    t.value = Math.min(1, (now - start) / duration)
    if (t.value === 1 || now - counted > 30) {
      counted = now
      tCount.value = t.value
    }
    if (t.value < 1) raf = requestAnimationFrame(frame)
    else prune()
  }
  raf = requestAnimationFrame(frame)
}

// Rows: the current parts, plus parts that just dropped out until they have counted down
const order = ref<UsagePart[]>(props.used.map(p => ({ ...p })))
function prune() {
  order.value = order.value.filter(p => props.used.some(u => u.label === p.label))
}
watch(() => props.used, (used) => {
  const next = used.map(p => ({ ...p }))
  order.value.forEach((p, i) => {
    if (!next.some(n => n.label === p.label)) next.splice(Math.min(i, next.length), 0, p)
  })
  order.value = next
  animate(snap())
}, { deep: true })
watch(() => props.limits, () => animate(snap()), { deep: true })

const rows = computed(() => {
  const { parts: a } = from.value
  const { parts: b } = to.value
  const count = (label: string) => lerp(a[label], b[label], tCount.value)
  const sum = [...new Set([...Object.keys(a), ...Object.keys(b)])].reduce((n, k) => n + count(k), 0)
  return order.value.map((p) => {
    const value = shownParts.value[p.label] ?? 0
    const counted = count(p.label)
    const gone = !props.used.some(u => u.label === p.label)
    return { label: p.label, color: colorOf(p), value, counted, gone, share: sum ? counted / sum : 0 }
  })
})
const usedNow = computed(() => rows.value.reduce((n, r) => n + r.value, 0))
const usedCount = computed(() => rows.value.reduce((n, r) => n + r.counted, 0))
const usedTarget = computed(() => props.used.reduce((n, p) => n + p.value, 0))
const scale = computed(() => Math.max(props.total, usedNow.value) || 1)
const share = computed(() => (props.total ? usedCount.value / props.total : 0))
const targetShare = computed(() => (props.total ? usedTarget.value / props.total : 0))
const state = computed<UsageState>(() => (targetShare.value >= 1 ? 'limit' : targetShare.value >= props.warnAt ? 'warn' : 'ok'))
const left = computed(() => Math.max(0, props.total - usedCount.value))

function limitState(l: UsageLimit): UsageState {
  if (l.total == null || !l.total) return 'ok'
  const s = l.used / l.total
  return s >= 1 ? 'limit' : s >= props.warnAt ? 'warn' : 'ok'
}
const limitDecimals = (l: UsageLimit) => l.decimals ?? (Number.isInteger(l.used) && Number.isInteger(l.total ?? 0) ? 0 : 1)

// Category readout on the bar
const activePart = ref<string | null>(null)
const active = computed(() => rows.value.find(r => r.label === activePart.value && !r.gone) ?? null)
const tipLeft = computed(() => {
  if (!active.value) return 0
  let x = 0
  for (const r of rows.value) {
    if (r.label === active.value.label) return ((x + r.value / 2) / scale.value) * 100
    x += r.value
  }
  return 0
})
function onBarKey(e: KeyboardEvent) {
  const list = rows.value.filter(r => !r.gone)
  if (!list.length) return
  const i = list.findIndex(r => r.label === activePart.value)
  if (e.key === 'ArrowRight') activePart.value = list[Math.min(list.length - 1, i + 1)]!.label
  else if (e.key === 'ArrowLeft') activePart.value = list[Math.max(0, i < 0 ? 0 : i - 1)]!.label
  else if (e.key === 'Home') activePart.value = list[0]!.label
  else if (e.key === 'End') activePart.value = list[list.length - 1]!.label
  else if (e.key === 'Escape') activePart.value = null
  else return
  e.preventDefault()
}

// Days
const days = computed(() => props.daily ?? [])
const dayMax = computed(() => Math.max(1, ...days.value.map(d => d.value ?? 0)))
const avg = computed(() => {
  const v = days.value.filter(d => d.value != null) as { value: number }[]
  return v.length ? Math.round(v.reduce((n, d) => n + d.value, 0) / v.length) : 0
})
const activeDay = ref<number | null>(null)
const sparkEl = ref<HTMLElement>()
function onSparkMove(e: PointerEvent) {
  const r = sparkEl.value!.getBoundingClientRect()
  const i = Math.floor(((e.clientX - r.left) / r.width) * days.value.length)
  activeDay.value = Math.max(0, Math.min(days.value.length - 1, i))
}
function onSparkKey(e: KeyboardEvent) {
  const n = days.value.length
  if (!n) return
  const i = activeDay.value
  if (e.key === 'ArrowRight') activeDay.value = i == null ? 0 : Math.min(n - 1, i + 1)
  else if (e.key === 'ArrowLeft') activeDay.value = i == null ? n - 1 : Math.max(0, i - 1)
  else if (e.key === 'Home') activeDay.value = 0
  else if (e.key === 'End') activeDay.value = n - 1
  else if (e.key === 'Escape') activeDay.value = null
  else return
  e.preventDefault()
}

// Reset date
const reset = computed(() => {
  if (props.resetAt == null) return null
  const d = new Date(props.resetAt)
  const n = Math.ceil((d.getTime() - Date.now()) / DAY)
  const text = n <= 0 ? 'Resets today' : n === 1 ? 'Resets tomorrow' : `Resets in ${n} days`
  return { text, iso: d.toISOString(), title: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) }
})

// Button: its width glides between the two labels
const btnLabel = computed(() => (state.value === 'ok' ? props.upgradeLabel : props.topUpLabel))
const btnText = ref<HTMLElement>()
const btnWidth = ref<number>()
const measureBtn = () => {
  if (btnText.value) btnWidth.value = btnText.value.offsetWidth
}
watch(btnLabel, () => nextTick(measureBtn))

const announcement = computed(() => {
  if (state.value === 'ok') return ''
  const amount = `${fmt(usedTarget.value)} of ${fmt(props.total)}`
  return state.value === 'limit' ? `${props.title}: limit reached, ${amount}` : `${props.title}: running low, ${amount}`
})

// The card glides to its new height when rows come or go
const cardEl = ref<HTMLElement>()
const cardHeight = ref<number>()
let ro: ResizeObserver | undefined
let cardRo: ResizeObserver | undefined
onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  measurePill()
  measureBtn()
  ro = new ResizeObserver(measurePill)
  if (switchEl.value) ro.observe(switchEl.value)
  cardRo = new ResizeObserver(() => { cardHeight.value = cardEl.value?.offsetHeight })
  if (cardEl.value) cardRo.observe(cardEl.value)
  from.value = zero()
  animate(snap(), 900)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  ro?.disconnect()
  cardRo?.disconnect()
})
</script>

<template>
  <section class="um @container w-full max-w-[460px] min-w-0 rounded-[10px] text-[13px] leading-5" :aria-labelledby="`${uid}-t`" :data-state="state">
    <div class="um-card overflow-hidden" :style="cardHeight == null ? undefined : { height: `${cardHeight}px` }">
      <div ref="cardEl" class="p-4">
        <header class="um-head flex items-start gap-3">
          <div class="min-w-0 flex-1">
            <h3 :id="`${uid}-t`" class="m-0 truncate text-[15px] leading-6 font-medium text-(--um-strong)">
              {{ title }}
            </h3>
            <p v-if="plan || reset" class="m-0 truncate text-xs text-(--um-muted)">
              <template v-if="plan">{{ plan }}</template>
              <span v-if="plan && reset" class="mx-1.5 text-(--um-faint)" aria-hidden="true">·</span>
              <time v-if="reset" :datetime="reset.iso" :title="reset.title">{{ reset.text }}</time>
            </p>
          </div>
          <div v-if="periods?.length" ref="switchEl" role="radiogroup" aria-label="Period" class="um-switch relative flex shrink-0 gap-2">
            <span v-if="pill" class="um-pill" aria-hidden="true" :style="{ transform: `translateX(${pill.x}px)`, width: `${pill.w}px` }" />
            <button
              v-for="(p, i) in periods"
              :key="p.id"
              ref="radios"
              type="button"
              role="radio"
              class="um-radio"
              :aria-checked="p.id === currentPeriod"
              :data-fallback="!pill && p.id === currentPeriod ? '' : undefined"
              :tabindex="p.id === currentPeriod ? 0 : -1"
              @click="pick(p.id)"
              @keydown="onSwitchKey($event, i)"
            >
              {{ p.label }}
            </button>
          </div>
        </header>

        <div class="mt-3.5 flex items-center gap-3">
          <p class="m-0 flex min-w-0 flex-1 items-baseline gap-x-2 tabular-nums">
            <span class="text-2xl leading-8 font-medium tracking-[-0.01em] text-(--um-strong)">{{ fmt(Math.round(usedCount)) }}</span>
            <span class="truncate text-xs text-(--um-muted)">of {{ fmt(total) }} {{ unit }}</span>
          </p>
          <span class="um-tag" :data-state="state">
            <span v-if="state !== 'ok'" class="um-dot" aria-hidden="true" />
            {{ Math.round(share * 100) }}%
          </span>
        </div>

        <!-- The stacked meter -->
        <div
          class="um-bar relative mt-2.5 rounded py-1 outline-none"
          role="group"
          tabindex="0"
          :aria-label="`${fmt(usedTarget)} of ${fmt(total)} ${unit} used – arrow keys read each category`"
          @keydown="onBarKey"
          @blur="activePart = null"
          @pointerleave="activePart = null"
        >
          <div
            class="um-track flex h-2 overflow-hidden rounded"
            role="meter"
            :aria-valuenow="usedTarget"
            aria-valuemin="0"
            :aria-valuemax="total"
            :aria-valuetext="`${fmt(usedTarget)} of ${fmt(total)} ${unit}`"
          >
            <span
              v-for="r in rows"
              :key="r.label"
              class="um-part h-full shrink-0"
              :style="{ width: `${(r.value / scale) * 100}%`, background: r.color, opacity: active && active.label !== r.label ? 0.3 : 1 }"
              @pointerenter="activePart = r.label"
            />
          </div>
          <div
            class="um-tip"
            role="status"
            aria-live="polite"
            :data-on="active ? '' : undefined"
            :style="{ left: `clamp(0px, calc(${tipLeft}% - 72px), calc(100% - 144px))` }"
          >
            <template v-if="active">
              <span class="flex items-center gap-1.5 text-xs text-(--um-muted)">
                <span class="size-2 shrink-0 rounded-[2px]" :style="{ background: active.color }" />
                <span class="truncate">{{ active.label }}</span>
              </span>
              <span class="text-[13px] leading-5 font-medium whitespace-nowrap text-(--um-text) tabular-nums">
                {{ fmt(Math.round(active.counted)) }} {{ unit }}<span class="font-normal text-(--um-muted)"> · {{ Math.round(active.share * 100) }}%</span>
              </span>
            </template>
          </div>
        </div>

        <ul class="m-0 mt-2.5 list-none p-0" aria-label="By category">
          <li v-for="r in rows" :key="r.label" class="um-row" :data-gone="r.gone || undefined">
            <div class="min-h-0 overflow-hidden">
              <div
                class="um-row-in"
                :data-active="active?.label === r.label || undefined"
                :data-dim="active && active.label !== r.label ? '' : undefined"
                @pointerenter="activePart = r.label"
                @pointerleave="activePart = null"
              >
                <span class="size-2 shrink-0 rounded-[2px]" :style="{ background: r.color }" aria-hidden="true" />
                <span class="min-w-0 flex-1 truncate text-(--um-text)">{{ r.label }}</span>
                <span class="font-medium whitespace-nowrap text-(--um-text) tabular-nums">{{ fmt(Math.round(r.counted)) }}</span>
                <span class="w-10 shrink-0 text-end text-xs text-(--um-muted) tabular-nums">{{ Math.round(r.share * 100) }}%</span>
              </div>
            </div>
          </li>
        </ul>

        <div v-if="days.length" class="mt-3.5">
          <div class="flex items-center gap-3">
            <span class="text-[10px] leading-4 font-medium tracking-[0.05em] text-(--um-muted) uppercase">Per day</span>
            <span :key="activeDay ?? -1" class="um-in um-in-fast ms-auto truncate text-xs text-(--um-muted) tabular-nums">
              <template v-if="activeDay != null && days[activeDay]">
                {{ days[activeDay]!.label }} · <b class="font-medium text-(--um-text)">{{ days[activeDay]!.value == null ? '–' : `${fmt(days[activeDay]!.value!)} ${unit}` }}</b>
              </template>
              <template v-else>Avg <b class="font-medium text-(--um-text)">{{ fmt(avg) }}</b> / day</template>
            </span>
          </div>
          <div
            ref="sparkEl"
            class="um-spark mt-2 flex h-8 gap-[2px] rounded outline-none"
            role="img"
            tabindex="0"
            :aria-label="`${title} per day, ${fmt(avg)} ${unit} on average – arrow keys read each day`"
            @pointermove="onSparkMove"
            @pointerleave="activeDay = null"
            @keydown="onSparkKey"
            @blur="activeDay = null"
          >
            <span v-for="(d, i) in days" :key="`${days.length}-${i}`" class="flex h-full min-w-0 flex-1 items-end">
              <span
                class="um-day w-full"
                :data-null="d.value == null || undefined"
                :data-on="activeDay === i || undefined"
                :data-dim="activeDay != null && activeDay !== i ? '' : undefined"
                :style="{ height: d.value == null ? '2px' : `${Math.max(2, (d.value / dayMax) * 100)}%`, animationDelay: `${i * 18}ms` }"
              />
            </span>
          </div>
        </div>

        <ul v-if="limits.length" class="um-limits m-0 mt-4 grid list-none grid-cols-3 gap-x-[18px] gap-y-3 border-t border-(--um-line) p-0 pt-3.5" aria-label="Plan limits">
          <li v-for="l in limits" :key="l.label" class="um-limit min-w-0">
            <span class="flex items-center gap-1.5 text-xs text-(--um-muted)">
              <span class="truncate">{{ l.label }}</span>
              <span v-if="limitState(l) !== 'ok'" :key="limitState(l)" class="um-dot" :data-state="limitState(l)" role="img" :aria-label="limitState(l) === 'limit' ? 'At the limit' : 'Close to the limit'" />
            </span>
            <span class="block leading-5 font-medium whitespace-nowrap text-(--um-text) tabular-nums">
              {{ fmt(shownLimit(l.label, tCount), limitDecimals(l)) }}<span class="font-normal text-(--um-muted)"> of {{ l.total == null ? '∞' : `${fmt(l.total, l.decimals ?? 0)}${l.unit ? ` ${l.unit}` : ''}` }}</span>
            </span>
            <span
              v-if="l.total != null"
              class="um-lim-track mt-1.5 block h-1 overflow-hidden rounded-xs"
              role="meter"
              :aria-label="l.label"
              :aria-valuenow="l.used"
              aria-valuemin="0"
              :aria-valuemax="l.total"
              :aria-valuetext="`${fmt(l.used, limitDecimals(l))} of ${fmt(l.total)}${l.unit ? ` ${l.unit}` : ''}`"
            >
              <span class="um-lim-fill block h-full rounded-xs" :data-state="limitState(l)" :style="{ transform: `translateX(${Math.min(1, shownLimit(l.label) / (l.total || 1)) * 100 - 100}%)` }" />
            </span>
            <span v-else class="um-unlimited mt-1.5 block h-1 rounded-xs" role="img" :aria-label="`${l.label}: ${fmt(l.used, limitDecimals(l))}, unlimited`" />
          </li>
        </ul>
      </div>
    </div>

    <footer class="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-(--um-line) py-1.5 ps-4 pe-2">
      <span :key="state" class="um-in flex min-w-0 items-center gap-1.5 text-xs tabular-nums">
        <template v-if="state === 'ok'"><span class="text-(--um-muted)">{{ fmt(Math.round(left)) }} {{ unit }} left</span></template>
        <template v-else>
          <span class="um-dot" :data-state="state" aria-hidden="true" />
          <b class="font-medium text-(--um-text)">{{ state === 'limit' ? 'Limit reached' : `${fmt(Math.round(left))} ${unit} left` }}</b>
        </template>
      </span>
      <button
        type="button"
        class="um-btn"
        :data-solid="state !== 'ok' || undefined"
        :style="btnWidth ? { width: `${btnWidth}px` } : undefined"
        @click="emit('upgrade', state)"
      >
        <span ref="btnText" class="inline-flex px-2.5 whitespace-nowrap"><span :key="btnLabel" class="um-in">{{ btnLabel }}</span></span>
      </button>
    </footer>
    <span class="sr-only" aria-live="polite">{{ announcement }}</span>
  </section>
</template>

<style>
.um {
  --um-bg: #fff;
  --um-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --um-strong: #000;
  --um-text: rgb(0 0 0 / 0.88);
  --um-soft: rgb(0 0 0 / 0.61);
  --um-muted: rgb(0 0 0 / 0.45);
  --um-faint: rgb(0 0 0 / 0.27);
  --um-track: rgb(0 0 0 / 0.06);
  --um-line: rgb(0 0 0 / 0.06);
  --um-hover: rgb(0 0 0 / 0.03);
  --um-day: rgb(0 0 0 / 0.12);
  --um-stub: rgb(0 0 0 / 0.06);
  --um-c1: rgb(0 96 226 / 0.765);
  --um-c2: rgb(0 96 226 / 0.5);
  --um-c3: rgb(0 96 226 / 0.3);
  --um-c4: rgb(0 96 226 / 0.16);
  --um-c5: rgb(0 0 0 / 0.2);
  --um-amber: rgb(232 176 0);
  --um-amber-text: rgb(170 110 0);
  --um-amber-bg: rgb(232 176 0 / 0.12);
  --um-red: rgb(240 68 56);
  --um-red-bg: rgb(240 68 56 / 0.08);
  --um-tip: #fff;
  --um-tip-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 2px rgb(0 0 0 / 0.05), 0 8px 20px -8px rgb(0 0 0 / 0.14);
  --um-solid: rgb(0 0 0 / 0.88);
  --um-solid-text: #fcfcfc;
  --um-focus: rgb(0 96 226);
  background: var(--um-bg);
  box-shadow: var(--um-ring);
  color: var(--um-text);
}
.dark .um,
[data-theme='dark'] .um {
  --um-bg: rgb(28 28 30);
  --um-ring: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --um-strong: #fff;
  --um-text: rgb(255 255 255 / 0.9);
  --um-soft: rgb(255 255 255 / 0.62);
  --um-muted: rgb(255 255 255 / 0.46);
  --um-faint: rgb(255 255 255 / 0.3);
  --um-track: rgb(255 255 255 / 0.08);
  --um-line: rgb(255 255 255 / 0.08);
  --um-hover: rgb(255 255 255 / 0.04);
  --um-day: rgb(255 255 255 / 0.16);
  --um-stub: rgb(255 255 255 / 0.08);
  --um-c1: rgb(79 176 254);
  --um-c2: rgb(77 141 255 / 0.62);
  --um-c3: rgb(77 141 255 / 0.4);
  --um-c4: rgb(77 141 255 / 0.22);
  --um-c5: rgb(255 255 255 / 0.24);
  --um-amber: rgb(230 194 77);
  --um-amber-text: rgb(230 194 77);
  --um-amber-bg: rgb(230 194 77 / 0.14);
  --um-red: rgb(255 107 95);
  --um-red-bg: rgb(255 107 95 / 0.14);
  --um-tip: rgb(42 42 45);
  --um-tip-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 8px 20px -8px rgb(0 0 0 / 0.6);
  --um-solid: rgb(255 255 255 / 0.92);
  --um-solid-text: rgb(17 17 17);
  --um-focus: rgb(79 176 254);
}
.um :focus-visible { outline: 2px solid var(--um-focus); outline-offset: 2px; }

.um-pill {
  position: absolute;
  inset-block: 0;
  left: 0;
  border-radius: 6px;
  background: var(--um-track);
  transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1), width 320ms cubic-bezier(0.22, 1, 0.36, 1);
}
.um-radio {
  position: relative;
  padding: 4px 10px;
  border-radius: 6px;
  box-shadow: inset 0 0 0 0.5px var(--um-line);
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  white-space: nowrap;
  color: var(--um-soft);
  cursor: pointer;
  transition: color 200ms, background-color 120ms;
}
.um-radio:hover { color: var(--um-text); }
.um-radio[aria-checked='true'] { color: var(--um-text); }
.um-radio[data-fallback] { background: var(--um-track); }

.um-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 20px;
  padding: 0 6px;
  border-radius: 5px;
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--um-soft);
  background: var(--um-track);
  transition: color 260ms, background-color 260ms;
}
.um-tag[data-state='warn'] { color: var(--um-amber-text); background: var(--um-amber-bg); }
.um-tag[data-state='limit'] { color: var(--um-red); background: var(--um-red-bg); }
.um-dot {
  width: 6px;
  height: 6px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--um-amber);
  animation: um-pop 420ms cubic-bezier(0.34, 1.56, 0.64, 1) backwards;
}
.um-tag[data-state='limit'] .um-dot, .um-dot[data-state='limit'] { background: var(--um-red); }
.um-tag[data-state='warn'] .um-dot, .um-dot[data-state='warn'] { background: var(--um-amber); }

.um-track { background: var(--um-track); }
.um-part { transition: opacity 200ms; }
.um-part { position: relative; }
.um-part::after { content: ''; position: absolute; inset-block: 0; right: 0; width: 2px; background: var(--um-bg); }
.um-tip {
  position: absolute;
  bottom: calc(100% + 6px);
  z-index: 10;
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 144px;
  padding: 6px 10px 7px;
  border-radius: 8px;
  background: var(--um-tip);
  box-shadow: var(--um-tip-shadow);
  pointer-events: none;
  opacity: 0;
  transform: translateY(2px);
  transition: left 260ms cubic-bezier(0.22, 1, 0.36, 1), transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms;
}
.um-tip[data-on] { opacity: 1; transform: none; }

.um-card { transition: height 360ms cubic-bezier(0.22, 1, 0.36, 1); }
.um-row {
  display: grid;
  grid-template-rows: 1fr;
  animation: um-grow 380ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
.um-row-in {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 32px;
  margin: 0 -8px;
  padding: 0 8px;
  border-radius: 6px;
  transition: background-color 120ms ease-out, opacity 200ms;
}
.um-row-in[data-active] { background: var(--um-hover); }
.um-row-in[data-dim] { opacity: 0.45; }

.um-day {
  border-radius: 2px;
  transform-origin: bottom;
  animation: um-rise 520ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
  background: var(--um-day);
  transition: height 420ms cubic-bezier(0.22, 1, 0.36, 1), background-color 160ms, opacity 160ms;
}
.um-day[data-null] { background: var(--um-stub); }
.um-day[data-on] { background: var(--um-c1); }
.um-day[data-dim] { opacity: 0.6; }

.um-lim-track { background: var(--um-track); }
.um-lim-fill { background: var(--um-c1); transition: background-color 260ms; }
.um-lim-fill[data-state='warn'] { background: var(--um-amber); }
.um-lim-fill[data-state='limit'] { background: var(--um-red); }
.um-unlimited { background-image: repeating-linear-gradient(-45deg, var(--um-track) 0 3px, transparent 3px 6px); }

.um-btn {
  display: inline-flex;
  justify-content: center;
  height: 28px;
  align-items: center;
  overflow: hidden;
  border-radius: 6px;
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  color: var(--um-strong);
  background: var(--um-bg);
  box-shadow: var(--um-ring);
  cursor: pointer;
  transition: background-color 280ms, color 280ms, box-shadow 280ms, width 320ms cubic-bezier(0.22, 1, 0.36, 1), transform 140ms;
}
.um-btn:active { transform: scale(0.97); }
.um-btn[data-solid] {
  color: var(--um-solid-text);
  background: var(--um-solid);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.12);
  animation: um-nudge 520ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
.um-in { animation: um-in 260ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.um-in-fast { animation-duration: 220ms; }

@keyframes um-pop { from { transform: scale(0.3); } 60% { transform: scale(1.25); } }
@keyframes um-grow { from { grid-template-rows: 0fr; opacity: 0; } }
@keyframes um-in { from { opacity: 0; filter: blur(2px); transform: translateY(3px); } }
@keyframes um-nudge { from { transform: scale(0.94); } 60% { transform: scale(1.04); } }
@keyframes um-rise { from { transform: scaleY(0); } }

@container (max-width: 400px) {
  .um-head { flex-wrap: wrap; }
  .um-switch { order: 3; width: 100%; }
  .um-limits { grid-template-columns: minmax(0, 1fr); }
  .um-limit { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 12px; }
  .um-limit > :last-child { grid-column: 1 / -1; }
}
@media (pointer: coarse) {
  .um-radio { min-height: 36px; }
  .um-row-in { height: 38px; }
}
@media (prefers-reduced-motion: reduce) {
  .um *, .um { transition: none !important; animation: none !important; }
}
</style>
