<script lang="ts">
export interface BreakdownItem {
  /** Keeps a part's row, bar place and color across periods – the label when left out */
  id?: string
  label: string
  value: number
  /** Any CSS color; a blue ramp by first appearance when left out */
  color?: string
}
export interface BreakdownPeriod { id: string, label: string }

const PALETTE = ['var(--ui-cbd-c1)', 'var(--ui-cbd-c2)', 'var(--ui-cbd-c3)', 'var(--ui-cbd-c4)', 'var(--ui-cbd-c5)', 'var(--ui-cbd-c6)', 'var(--ui-cbd-c7)']
const DURATION = 620

const defaultFormat = (n: number) => Math.round(n).toLocaleString('en-US')
const keyOf = (i: BreakdownItem) => i.id ?? i.label
const ease = (t: number) => 1 - (1 - t) ** 3
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface CompactBreakdownProps {
  items: BreakdownItem[]
  title?: string
  /** Options of the period switch – no switch when left out */
  periods?: BreakdownPeriod[]
  /** Controlled period id, for v-model:period */
  period?: string
  defaultPeriod?: string
  /** Change against the previous period in percent, e.g. 12.4 or -3 */
  delta?: number
  /** Formats the total, the rows and the hovered part */
  format?: (value: number) => string
  totalLabel?: string
  /** Text after "Largest:" in the last row is replaced by this; null hides the row – the footer slot wins */
  footer?: string | null
}

const props = withDefaults(defineProps<CompactBreakdownProps>(), {
  title: 'Breakdown',
  period: undefined,
  totalLabel: 'Total',
  format: defaultFormat,
  footer: undefined,
})
const emit = defineEmits<{ 'update:period': [id: string] }>()
defineSlots<{ footer?: () => unknown }>()

const uid = useId()

// Period switch – radiogroup with a roving tab stop
const periodState = ref(props.defaultPeriod ?? props.periods?.[0]?.id ?? '')
const current = computed(() => props.period ?? periodState.value)
function pick(id: string, focus = false) {
  if (id === current.value) return
  if (props.period === undefined) periodState.value = id
  emit('update:period', id)
  if (focus) nextTick(() => document.getElementById(`${uid}-p-${id}`)?.focus())
}
function onPeriodKey(e: KeyboardEvent) {
  const list = props.periods ?? []
  const i = list.findIndex(p => p.id === current.value)
  let next = -1
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % list.length
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + list.length) % list.length
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = list.length - 1
  else return
  e.preventDefault()
  pick(list[next]!.id, true)
}

// The light fill under the chosen period slides between options
const switchEl = ref<HTMLElement>()
const fill = ref<{ left: number, width: number } | null>(null)
function measureFill() {
  const el = switchEl.value?.querySelector<HTMLElement>('[aria-checked="true"]')
  if (el) fill.value = { left: el.offsetLeft, width: el.offsetWidth }
}
watch(current, () => nextTick(measureFill))

// Stable color and bar place per part, by first appearance
const order = ref<string[]>([])
function remember(items: BreakdownItem[]) {
  const next = [...order.value]
  for (const it of items) if (!next.includes(keyOf(it))) next.push(keyOf(it))
  if (next.length !== order.value.length) order.value = next
}
remember(props.items)
const colorOf = (key: string, item?: BreakdownItem) => item?.color ?? PALETTE[order.value.indexOf(key) % PALETTE.length]!

// One shared tween for every number: rows, bar and total move in step
const from = ref<Map<string, number>>(new Map())
const to = ref<Map<string, number>>(new Map(props.items.map(i => [keyOf(i), i.value])))
const t = ref(1)
let raf = 0
let reduced = false
function run(onFrame: (p: number) => void, done?: () => void) {
  const start = performance.now()
  const step = (now: number) => {
    const p = reduced ? 1 : Math.min(1, (now - start) / DURATION)
    onFrame(ease(p))
    if (p < 1) raf = requestAnimationFrame(step)
    else done?.()
  }
  raf = requestAnimationFrame(step)
}
const valueOf = (key: string) => {
  const a = from.value.get(key) ?? 0
  const b = to.value.get(key) ?? 0
  return a + (b - a) * t.value
}
watch(() => props.items, (items) => {
  remember(items)
  const snap = new Map<string, number>()
  for (const k of order.value) snap.set(k, valueOf(k))
  from.value = snap
  to.value = new Map(items.map(i => [keyOf(i), i.value]))
  cancelAnimationFrame(raf)
  t.value = 0
  run(p => (t.value = p))
}, { deep: true })

const total = computed(() => props.items.reduce((n, i) => n + i.value, 0))
const shownTotal = computed(() => order.value.reduce((n, k) => n + valueOf(k), 0))
const rows = computed(() => props.items
  .map(i => ({ key: keyOf(i), item: i, share: total.value ? i.value / total.value : 0 }))
  .sort((a, b) => b.item.value - a.item.value))
const segments = computed(() => {
  const sum = shownTotal.value || 1
  return order.value.map((k) => {
    const item = props.items.find(i => keyOf(i) === k)
    return { key: k, width: (Math.max(0, valueOf(k)) / sum) * 100, color: colorOf(k, item) }
  })
})
const largest = computed(() => rows.value[0]?.item.label)
const pct = (n: number) => `${Math.round(n * 100)}%`

// Hover or focus a part: the big number rolls to it and back
const active = ref<string | null>(null)
const activeItem = computed(() => rows.value.find(r => r.key === active.value) ?? null)
const big = ref(total.value)
let bigRaf = 0
watch([active, shownTotal, () => activeItem.value?.item.value], () => {
  const target = activeItem.value ? valueOf(activeItem.value.key) : shownTotal.value
  if (t.value < 1 && !activeItem.value) return (big.value = target)
  cancelAnimationFrame(bigRaf)
  const a = big.value
  const start = performance.now()
  const step = (now: number) => {
    const p = reduced ? 1 : Math.min(1, (now - start) / 420)
    big.value = a + (target - a) * ease(p)
    if (p < 1) bigRaf = requestAnimationFrame(step)
  }
  bigRaf = requestAnimationFrame(step)
})

const deltaText = computed(() => (props.delta == null ? '' : `${Math.abs(props.delta).toLocaleString('en-US', { maximumFractionDigits: 1 })}%`))
const summary = computed(() => {
  let s = `${props.totalLabel}: ${props.format(total.value)}`
  if (props.delta != null) s += `, ${props.delta >= 0 ? 'up' : 'down'} ${deltaText.value} on the previous period`
  return s
})

onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  measureFill()
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  cancelAnimationFrame(bigRaf)
})
</script>

<template>
  <section
    class="cbd @container w-full max-w-[360px] min-w-0 rounded-xl bg-default text-[13px]/5 text-default ring ring-default"
    role="group"
    :aria-labelledby="`${uid}-t`"
  >
    <div class="px-4 pt-4 pb-1.5">
      <header class="flex min-h-7 items-center gap-3">
        <h3 :id="`${uid}-t`" class="m-0 min-w-0 flex-1 truncate text-[15px]/6 font-medium text-highlighted">
          {{ title }}
        </h3>
        <div
          v-if="periods?.length"
          ref="switchEl"
          class="relative flex shrink-0 gap-1"
          role="radiogroup"
          :aria-label="`${title} period`"
          @keydown="onPeriodKey"
        >
          <span
            v-if="fill"
            class="cbd-fill pointer-events-none absolute inset-y-0 rounded-lg bg-elevated"
            :style="{ left: `${fill.left}px`, width: `${fill.width}px` }"
            aria-hidden="true"
          />
          <button
            v-for="p in periods"
            :id="`${uid}-p-${p.id}`"
            :key="p.id"
            type="button"
            role="radio"
            class="cbd-period"
            :aria-checked="p.id === current"
            :tabindex="p.id === current ? 0 : -1"
            @click="pick(p.id)"
          >
            {{ p.label }}
          </button>
        </div>
      </header>

      <div class="mt-3 flex items-center gap-2">
        <span class="text-2xl font-medium tracking-[-0.02em] text-highlighted tabular-nums" aria-hidden="true">{{ format(big) }}</span>
        <Transition name="cbd-pop" mode="out-in">
          <span
            v-if="delta != null && !activeItem"
            :key="`${current}-${delta}`"
            class="inline-flex h-5.5 items-center gap-0.5 rounded-md px-1.5 text-xs font-medium tabular-nums"
            :class="delta >= 0 ? 'bg-(--ui-cbd-up-bg) text-(--ui-cbd-up)' : 'bg-(--ui-cbd-down-bg) text-(--ui-cbd-down)'"
            aria-hidden="true"
          >
            <UIcon :name="delta >= 0 ? 'i-lucide-arrow-up' : 'i-lucide-arrow-down'" class="size-3.5" />{{ deltaText }}
          </span>
        </Transition>
      </div>
      <p class="m-0 truncate text-xs text-muted" aria-hidden="true">
        {{ activeItem ? `${activeItem.item.label} · ${pct(activeItem.share)}` : totalLabel }}
      </p>
      <p class="sr-only" aria-live="polite">{{ summary }}</p>

      <div class="mt-4 flex h-1.5 gap-0.5" aria-hidden="true">
        <span
          v-for="s in segments"
          :key="s.key"
          class="cbd-seg h-full basis-0 rounded-full"
          :data-dim="active && active !== s.key ? '' : undefined"
          :data-on="active === s.key ? '' : undefined"
          :style="{ flexGrow: s.width, background: s.color, marginInlineEnd: s.width < 0.05 ? '-2px' : undefined }"
        />
      </div>

      <TransitionGroup tag="ul" name="cbd-row" class="relative m-0 mt-2.5 list-none p-0" :aria-label="title">
        <li
          v-for="r in rows"
          :key="r.key"
          class="cbd-row -mx-2 flex items-center gap-3 rounded-lg px-2 outline-none"
          tabindex="0"
          :data-dim="active && active !== r.key ? '' : undefined"
          :data-on="active === r.key ? '' : undefined"
          :aria-label="`${r.item.label}: ${format(r.item.value)}, ${pct(r.share)}`"
          @mouseenter="active = r.key"
          @mouseleave="active = null"
          @focus="active = r.key"
          @blur="active = null"
        >
          <span class="size-2 shrink-0 rounded-[2px]" :style="{ background: colorOf(r.key, r.item) }" aria-hidden="true" />
          <span class="min-w-0 flex-1 truncate text-highlighted" aria-hidden="true">{{ r.item.label }}</span>
          <span class="shrink-0 font-medium text-highlighted tabular-nums" aria-hidden="true">{{ format(valueOf(r.key)) }}</span>
          <span class="cbd-share w-9 shrink-0 text-end text-xs text-dimmed tabular-nums" aria-hidden="true">{{ pct(shownTotal ? valueOf(r.key) / shownTotal : 0) }}</span>
        </li>
      </TransitionGroup>
    </div>

    <div v-if="$slots.footer || footer !== null" class="border-t border-default px-4 py-3 text-xs text-muted">
      <slot name="footer">
        <template v-if="footer !== undefined">
          {{ footer }}
        </template>
        <template v-else>
          Largest: <span class="font-medium text-highlighted">{{ largest }}</span>
        </template>
      </slot>
    </div>
  </section>
</template>

<style>
.cbd {
  --ui-cbd-c1: #3a84ee;
  --ui-cbd-c2: #7aaaf0;
  --ui-cbd-c3: #a9c8f5;
  --ui-cbd-c4: #d4e3fb;
  --ui-cbd-c5: #dcdcdc;
  --ui-cbd-c6: #1d5fc4;
  --ui-cbd-c7: #b8b8b8;
  --ui-cbd-up: #1f8a4c;
  --ui-cbd-up-bg: rgb(34 197 94 / 0.1);
  --ui-cbd-down: #d93036;
  --ui-cbd-down-bg: rgb(239 68 68 / 0.1);
}
.dark .cbd,
[data-theme='dark'] .cbd {
  --ui-cbd-c1: #43aefb;
  --ui-cbd-c2: #3a5ca6;
  --ui-cbd-c3: #2d4479;
  --ui-cbd-c4: #233258;
  --ui-cbd-c5: #3d3d3d;
  --ui-cbd-c6: #8fcafd;
  --ui-cbd-c7: #5a5a5a;
  --ui-cbd-up: #4ade80;
  --ui-cbd-up-bg: rgb(74 222 128 / 0.12);
  --ui-cbd-down: #f87171;
  --ui-cbd-down-bg: rgb(248 113 113 / 0.12);
}
.cbd-period {
  position: relative;
  height: 1.75rem;
  padding: 0 0.625rem;
  border-radius: 0.5rem;
  box-shadow: inset 0 0 0 1px var(--ui-border);
  color: var(--ui-text-muted);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: color 160ms ease;
}
.cbd-period:hover { color: var(--ui-text-highlighted); }
.cbd-period[aria-checked='true'] { color: var(--ui-text-highlighted); box-shadow: none; }
.cbd-period:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.cbd-fill { transition: left 220ms cubic-bezier(0.3, 0.9, 0.3, 1), width 220ms cubic-bezier(0.3, 0.9, 0.3, 1); }
.cbd-seg { transition: opacity 160ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1); min-width: 0; }
.cbd-seg[data-dim] { opacity: 0.3; }
.cbd-seg[data-on] { transform: scaleY(1.5); }
.cbd-row { height: 2rem; transition: opacity 160ms ease, background-color 160ms ease; }
.cbd-row[data-on] { background: var(--ui-bg-elevated); }
.cbd-row[data-dim] { opacity: 0.5; }
.cbd-row:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -2px; }
.cbd-row-move { transition: transform 520ms cubic-bezier(0.22, 1, 0.36, 1); }
.cbd-row-enter-active { transition: opacity 320ms ease 120ms, height 320ms cubic-bezier(0.22, 1, 0.36, 1); }
.cbd-row-leave-active { transition: opacity 200ms ease, height 320ms cubic-bezier(0.22, 1, 0.36, 1); overflow: hidden; }
.cbd-row-enter-from, .cbd-row-leave-to { opacity: 0; height: 0; }
.cbd-pop-enter-active { transition: opacity 200ms ease, transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.cbd-pop-leave-active { transition: opacity 100ms ease; }
.cbd-pop-enter-from { opacity: 0; transform: scale(0.8); }
.cbd-pop-leave-to { opacity: 0; }
@container (max-width: 250px) {
  .cbd-share { display: none; }
}
@media (pointer: coarse) {
  .cbd-row { height: 2.5rem; }
  .cbd-period { height: 2.25rem; padding: 0 0.875rem; }
}
@media (prefers-reduced-motion: reduce) {
  .cbd *, .cbd-row-move, .cbd-row-enter-active, .cbd-row-leave-active, .cbd-pop-enter-active { transition: none !important; }
}
</style>
