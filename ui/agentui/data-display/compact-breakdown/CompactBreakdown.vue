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
const DURATION = 600
const INTRO = 1000

const defaultFormat = (n: number) => Math.round(n).toLocaleString('en-US')
const keyOf = (i: BreakdownItem) => i.id ?? i.label
const ease = (t: number) => 1 - (1 - t) ** 4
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
// Starts at 0 so the numbers count up once on mount
const t = ref(0)
let raf = 0
let reduced = false
function run(ms: number, onFrame: (p: number) => void) {
  const start = performance.now()
  const step = (now: number) => {
    const p = reduced ? 1 : Math.min(1, (now - start) / ms)
    onFrame(ease(p))
    if (p < 1) raf = requestAnimationFrame(step)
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
  run(DURATION, p => (t.value = p))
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
const big = ref(0)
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
  run(INTRO, p => (t.value = p))
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  cancelAnimationFrame(bigRaf)
})
</script>

<template>
  <section
    class="cbd @container w-full max-w-[360px] min-w-0 rounded-[10px] bg-(--cbd-bg) text-[13px]/5 text-(--cbd-fg) shadow-(--cbd-shadow)"
    role="group"
    :aria-labelledby="`${uid}-t`"
  >
    <div class="px-4 pt-4 pb-2.5">
      <header class="flex min-h-7 items-center gap-3">
        <h3 :id="`${uid}-t`" class="m-0 min-w-0 flex-1 truncate text-[15px]/6 font-medium text-(--cbd-strong)">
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
            class="cbd-fill pointer-events-none absolute inset-y-0 rounded-md bg-(--cbd-fill)"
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

      <div class="mt-3.5 flex items-center gap-2">
        <span class="text-2xl font-medium tracking-[-0.48px] text-(--cbd-strong) tabular-nums" aria-hidden="true">{{ format(big) }}</span>
        <Transition name="cbd-pop">
          <span
            v-if="delta != null && !activeItem"
            :key="current"
            class="inline-flex h-5 items-center gap-0.5 rounded-[5px] ps-1 pe-1.5 text-xs font-medium tabular-nums"
            :class="delta >= 0 ? 'bg-(--cbd-up-bg) text-(--cbd-up)' : 'bg-(--cbd-down-bg) text-(--cbd-down)'"
            aria-hidden="true"
          >
            <UIcon :name="delta >= 0 ? 'i-lucide-arrow-up' : 'i-lucide-arrow-down'" class="size-3" />{{ deltaText }}
          </span>
        </Transition>
      </div>
      <p class="m-0 text-xs text-(--cbd-muted)" aria-hidden="true">
        <Transition name="cbd-swap">
          <span :key="activeItem?.key ?? ''" class="flex min-w-0 items-center gap-1.5">
            <template v-if="activeItem">
              <i class="size-2 shrink-0 rounded-[2px]" :style="{ background: colorOf(activeItem.key, activeItem.item) }" />
              <span class="truncate">{{ activeItem.item.label }}</span>
              <span class="shrink-0">· {{ pct(activeItem.share) }}</span>
            </template>
            <span v-else class="truncate">{{ totalLabel }}</span>
          </span>
        </Transition>
      </p>
      <p class="sr-only" aria-live="polite">{{ summary }}</p>

      <div class="mt-4 flex h-1.5 gap-0.5" aria-hidden="true">
        <span
          v-for="s in segments"
          :key="s.key"
          class="cbd-seg h-full basis-0 rounded-[1.5px] first:rounded-s-[3px] last:rounded-e-[3px]"
          :data-dim="active && active !== s.key ? '' : undefined"
          :data-on="active === s.key ? '' : undefined"
          :style="{ flexGrow: s.width, background: s.color, marginInlineEnd: s.width < 0.05 ? '-2px' : undefined }"
        />
      </div>

      <TransitionGroup tag="ul" name="cbd-row" class="relative m-0 mt-2.5 list-none p-0" :aria-label="title">
        <li
          v-for="r in rows"
          :key="r.key"
          class="cbd-row -mx-2 flex items-center gap-2.5 rounded-md px-2 outline-none"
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
          <span class="min-w-0 flex-1 truncate" aria-hidden="true">{{ r.item.label }}</span>
          <span class="shrink-0 font-medium tabular-nums" aria-hidden="true">{{ format(valueOf(r.key)) }}</span>
          <span class="cbd-share w-8.5 shrink-0 text-end text-xs text-(--cbd-muted) tabular-nums" aria-hidden="true">{{ pct(shownTotal ? valueOf(r.key) / shownTotal : 0) }}</span>
        </li>
      </TransitionGroup>
    </div>

    <div v-if="$slots.footer || footer !== null" class="flex h-10 items-center border-t border-(--cbd-line) px-4 text-xs text-(--cbd-muted)">
      <slot name="footer">
        <Transition name="cbd-swap">
          <span :key="footer ?? `${current}-${largest}`" class="truncate">
            <template v-if="footer !== undefined">{{ footer }}</template>
            <template v-else>Largest: <b class="font-medium text-(--cbd-fg)">{{ largest }}</b></template>
          </span>
        </Transition>
      </slot>
    </div>
  </section>
</template>

<style>
.cbd {
  --cbd-bg: #fff;
  --cbd-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --cbd-fg: rgb(0 0 0 / 0.88);
  --cbd-strong: #000;
  --cbd-muted: rgb(0 0 0 / 0.45);
  --cbd-quiet: rgb(0 0 0 / 0.61);
  --cbd-fill: rgb(0 0 0 / 0.06);
  --cbd-line: rgb(0 0 0 / 0.06);
  --cbd-hover: rgb(0 0 0 / 0.04);
  --ui-cbd-c1: rgb(0 96 226 / 0.765);
  --ui-cbd-c2: rgb(0 96 226 / 0.5);
  --ui-cbd-c3: rgb(0 96 226 / 0.32);
  --ui-cbd-c4: rgb(0 96 226 / 0.18);
  --ui-cbd-c5: rgb(0 0 0 / 0.14);
  --ui-cbd-c6: rgb(0 96 226 / 0.1);
  --ui-cbd-c7: rgb(0 0 0 / 0.08);
  --cbd-up: rgb(30 138 79);
  --cbd-up-bg: rgb(95 200 138 / 0.08);
  --cbd-down: rgb(240 68 56);
  --cbd-down-bg: rgb(240 68 56 / 0.08);
}
.dark .cbd,
[data-theme='dark'] .cbd {
  --cbd-bg: #1c1c1e;
  --cbd-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --cbd-fg: rgb(255 255 255 / 0.9);
  --cbd-strong: #fff;
  --cbd-muted: rgb(255 255 255 / 0.46);
  --cbd-quiet: rgb(255 255 255 / 0.62);
  --cbd-fill: rgb(255 255 255 / 0.08);
  --cbd-line: rgb(255 255 255 / 0.08);
  --cbd-hover: rgb(255 255 255 / 0.04);
  --ui-cbd-c1: rgb(79 176 254);
  --ui-cbd-c2: rgb(77 141 255 / 0.62);
  --ui-cbd-c3: rgb(77 141 255 / 0.4);
  --ui-cbd-c4: rgb(77 141 255 / 0.22);
  --ui-cbd-c5: rgb(255 255 255 / 0.16);
  --ui-cbd-c6: rgb(77 141 255 / 0.12);
  --ui-cbd-c7: rgb(255 255 255 / 0.08);
  --cbd-up: rgb(95 200 138);
  --cbd-up-bg: rgb(125 207 159 / 0.14);
  --cbd-down: rgb(255 107 95);
  --cbd-down-bg: rgb(255 107 95 / 0.14);
}
.cbd-period {
  position: relative;
  height: 1.75rem;
  padding: 4px 10px;
  border-radius: 6px;
  box-shadow: inset 0 0 0 0.5px var(--cbd-fill);
  color: var(--cbd-quiet);
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  cursor: pointer;
  transition: color 160ms ease;
}
.cbd-period:hover,
.cbd-period[aria-checked='true'] { color: var(--cbd-fg); }
.cbd-period:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.cbd-fill { transition: left 240ms cubic-bezier(0.22, 1, 0.36, 1), width 240ms cubic-bezier(0.22, 1, 0.36, 1); }
.cbd-seg { transition: opacity 160ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1); min-width: 0; }
.cbd-seg[data-dim] { opacity: 0.3; }
.cbd-seg[data-on] { transform: scaleY(1.5); }
.cbd-row { height: 2rem; transition: opacity 160ms ease, background-color 160ms ease; }
.cbd-row[data-on] { background: var(--cbd-hover); }
.cbd-row[data-dim] { opacity: 0.45; }
.cbd-row:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -2px; }
.cbd-row-move { transition: transform 600ms cubic-bezier(0.22, 1, 0.36, 1); }
.cbd-row-enter-active { transition: opacity 320ms ease 120ms, height 320ms cubic-bezier(0.22, 1, 0.36, 1); }
.cbd-row-leave-active { transition: opacity 200ms ease, height 320ms cubic-bezier(0.22, 1, 0.36, 1); overflow: hidden; }
.cbd-row-enter-from, .cbd-row-leave-to { opacity: 0; height: 0; }
.cbd-pop-enter-active { transition: opacity 300ms cubic-bezier(0.22, 1, 0.36, 1), transform 260ms cubic-bezier(0.22, 1, 0.36, 1); }
.cbd-pop-enter-from { opacity: 0; transform: scale(0.85); }
.cbd-swap-enter-active { transition: opacity 280ms cubic-bezier(0.22, 1, 0.36, 1), transform 280ms cubic-bezier(0.22, 1, 0.36, 1), filter 280ms cubic-bezier(0.22, 1, 0.36, 1); }
.cbd-swap-enter-from { opacity: 0; transform: translateY(4px); filter: blur(2px); }
@container (max-width: 250px) {
  .cbd-share { display: none; }
}
@media (pointer: coarse) {
  .cbd-row { height: 2.5rem; }
  .cbd-period { height: 2.25rem; padding: 0 0.875rem; }
}
@media (prefers-reduced-motion: reduce) {
  .cbd *, .cbd-row-move, .cbd-row-enter-active, .cbd-row-leave-active, .cbd-pop-enter-active, .cbd-swap-enter-active { transition: none !important; }
}
</style>
