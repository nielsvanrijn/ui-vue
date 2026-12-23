<script lang="ts">
export type Repeat = 'once' | 'monthly' | 'quarterly' | 'yearly'
export type Billed = 'advance' | 'arrears'
/** "milestone" or a number of months */
export type ScheduleDuration = 'milestone' | number

export interface CatalogItem { name: string, repeat: Repeat, price: number }

export type ScheduleLine =
  | { id: string, kind: 'product', name: string, repeat: Repeat, price: number, billed?: Billed }
  | { id: string, kind: 'discount', percent: number }
  | { id: string, kind: 'minimum', amount: number }

export interface Schedule { phase: string, start: string, duration: ScheduleDuration, lines: ScheduleLine[] }

const REPEATS: { value: Repeat, label: string, unit: string, months: number }[] = [
  { value: 'once', label: 'Once', unit: 'once', months: 0 },
  { value: 'monthly', label: 'Monthly', unit: 'month', months: 1 },
  { value: 'quarterly', label: 'Quarterly', unit: 'quarter', months: 3 },
  { value: 'yearly', label: 'Yearly', unit: 'year', months: 12 },
]
const BILLED = [
  { value: 'advance' as Billed, label: 'Billed in advance' },
  { value: 'arrears' as Billed, label: 'Billed in arrears' },
]
const DURATIONS: { value: ScheduleDuration, label: string }[] = [
  { value: 'milestone', label: 'Milestone' },
  { value: 1, label: '1 month' },
  { value: 3, label: '3 months' },
  { value: 6, label: '6 months' },
  { value: 12, label: '12 months' },
]

const DEFAULT_CATALOG: CatalogItem[] = [
  { name: 'Set-up fee', repeat: 'once', price: 4999 },
  { name: 'Platform licence', repeat: 'monthly', price: 1200 },
  { name: 'Premium support', repeat: 'monthly', price: 350 },
  { name: 'Extra seats (10)', repeat: 'monthly', price: 240 },
  { name: 'Onboarding workshop', repeat: 'once', price: 1500 },
]

const repeatOf = (r: Repeat) => REPEATS.find(x => x.value === r) ?? REPEATS[0]!
const durationLabel = (d: ScheduleDuration) => DURATIONS.find(x => x.value === d)?.label ?? `${d} months`
let seq = 0
const newId = (p: string) => `${p}-${Date.now().toString(36)}-${seq++}`
</script>

<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import BillingScheduleMenu from './BillingScheduleMenu.vue'
import BillingScheduleCalendar, { addMonths, formatDay, parseISO } from './BillingScheduleCalendar.vue'

export interface BillingScheduleProps {
  /** Heading at the top of the card */
  title?: string
  /** Starting phase name – editable in the summary */
  phase?: string
  /** Currency symbol for prices and totals */
  currency?: string
  /** Products under Add product */
  catalog?: CatalogItem[]
  /** Lines to start with – products, a discount or a minimum */
  defaultLines?: ScheduleLine[]
  /** yyyy-mm-dd */
  defaultStart?: string
  defaultDuration?: ScheduleDuration
}

const props = withDefaults(defineProps<BillingScheduleProps>(), {
  title: 'Create a billing schedule',
  phase: 'Build-out phase',
  currency: '$',
  catalog: () => DEFAULT_CATALOG,
  defaultLines: () => [{ id: 'setup', kind: 'product', name: 'Set-up fee', repeat: 'once', price: 4999, billed: 'advance' }],
  defaultStart: '2026-01-01',
  defaultDuration: 'milestone',
})
const emit = defineEmits<{ change: [schedule: Schedule] }>()

const uid = useId()
const phaseName = ref(props.phase)
const start = ref(props.defaultStart)
const duration = ref<ScheduleDuration>(props.defaultDuration)
const lines = ref<ScheduleLine[]>(props.defaultLines.map(l => ({ ...l })))

const products = computed(() => lines.value.filter((l): l is Extract<ScheduleLine, { kind: 'product' }> => l.kind === 'product'))
const discount = computed(() => lines.value.find((l): l is Extract<ScheduleLine, { kind: 'discount' }> => l.kind === 'discount'))
const minimum = computed(() => lines.value.find((l): l is Extract<ScheduleLine, { kind: 'minimum' }> => l.kind === 'minimum'))
// Products first, then the discount, then the minimum
const ordered = computed(() => [...products.value, ...(discount.value ? [discount.value] : []), ...(minimum.value ? [minimum.value] : [])])

const money = (n: number) => `${props.currency}${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const endLabel = computed(() => {
  if (duration.value === 'milestone') return 'Milestone'
  const end = new Date(addMonths(parseISO(start.value), duration.value).getTime() - 86_400_000)
  return formatDay(end)
})

const totals = computed(() => {
  const months = duration.value === 'milestone' ? 0 : duration.value
  let first = 0
  let phase = 0
  for (const p of products.value) {
    const r = repeatOf(p.repeat)
    const charges = r.months === 0 || months === 0 ? 1 : Math.ceil(months / r.months)
    phase += p.price * charges
    if ((p.billed ?? 'advance') === 'advance') first += p.price
  }
  const off = discount.value ? Math.min(100, Math.max(0, discount.value.percent)) / 100 : 0
  first = Math.round(first * (1 - off) * 100) / 100
  phase = Math.round(phase * (1 - off) * 100) / 100
  const floor = minimum.value?.amount ?? 0
  const minApplies = !!minimum.value && floor > phase
  return { first, phase: minApplies ? floor : phase, minApplies }
})

function emitChange() {
  emit('change', { phase: phaseName.value, start: start.value, duration: duration.value, lines: lines.value.map(l => ({ ...l })) })
}
watch([phaseName, start, duration, lines], emitChange, { deep: true })

function update(id: string, patch: Partial<ScheduleLine>) {
  lines.value = lines.value.map(l => (l.id === id ? ({ ...l, ...patch } as ScheduleLine) : l))
}
function remove(id: string) {
  const i = ordered.value.findIndex(l => l.id === id)
  lines.value = lines.value.filter(l => l.id !== id)
  // Keep the focus inside the table
  nextTick(() => {
    const rows = root.value?.querySelectorAll<HTMLElement>('[data-line] button')
    ;(rows?.[Math.min(i, (rows?.length ?? 1) - 1)] ?? addBtn.value)?.focus?.({ preventScroll: true })
  })
}
function addProduct(i: number) {
  const c = props.catalog[i]
  if (!c) return
  lines.value = [...lines.value, { id: newId('p'), kind: 'product', name: c.name, repeat: c.repeat, price: c.price, billed: 'advance' }]
}
function addDiscount() {
  if (!discount.value) lines.value = [...lines.value, { id: newId('d'), kind: 'discount', percent: 10 }]
}
function addMinimum() {
  if (!minimum.value) lines.value = [...lines.value, { id: newId('m'), kind: 'minimum', amount: 10000 }]
}

// Inline editing of a price or the minimum
const editing = ref<string | null>(null)
const draft = ref('')
function startEdit(id: string, value: number) {
  editing.value = id
  draft.value = `${props.currency}${value}`
  nextTick(() => {
    const el = root.value?.querySelector<HTMLInputElement>(`[data-edit="${id}"]`)
    el?.focus()
    el?.select()
  })
}
function commit(id: string) {
  if (editing.value !== id) return
  const n = Number.parseFloat(draft.value.replace(/[^\d.]/g, ''))
  if (Number.isFinite(n)) {
    const l = lines.value.find(x => x.id === id)
    if (l?.kind === 'product') update(id, { price: n })
    else if (l?.kind === 'minimum') update(id, { amount: n })
  }
  editing.value = null
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-price="${id}"]`)?.focus({ preventScroll: true }))
}
function cancel(id: string) {
  editing.value = null
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-price="${id}"]`)?.focus({ preventScroll: true }))
}
function setPercent(id: string, e: Event) {
  const n = Number.parseFloat((e.target as HTMLInputElement).value)
  update(id, { percent: Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0 })
}

const root = ref<HTMLElement>()
const addBtn = ref<HTMLElement>()

const catalogOptions = computed(() => props.catalog.map((c, i) => ({ value: i, label: c.name, sub: `${money(c.price)} · ${repeatOf(c.repeat).label.toLowerCase()}` })))
const repeatOptions = REPEATS.map(r => ({ value: r.value, label: r.label }))
const announce = computed(() => `First invoice ${money(totals.value.first)}, phase total ${money(totals.value.phase)}${totals.value.minApplies ? ', minimum applies' : ''}`)
</script>

<template>
  <div ref="root" class="bsc @container w-full max-w-[560px] min-w-0 rounded-[10px] text-[13px]/5 text-default">
    <div class="grid gap-0.5 px-3.5 pt-3.5 pb-3">
      <h3 class="m-0 text-[15px]/6 font-medium text-highlighted">
        {{ title }}
      </h3>
      <div class="flex min-w-0 items-center gap-1.5 text-muted">
        <span class="bsc-phase-wrap inline-grid min-w-0 font-medium text-highlighted">
          <span class="invisible col-start-1 row-start-1 truncate whitespace-pre px-1" aria-hidden="true">{{ phaseName || ' ' }}</span>
          <input
            v-model="phaseName"
            class="bsc-phase col-start-1 row-start-1 w-full min-w-0"
            size="1"
            aria-label="Phase name"
            @keydown.enter="($event.target as HTMLInputElement).blur()"
          >
        </span>
        <span class="bsc-faint" aria-hidden="true">·</span>
        <span class="shrink-0">{{ formatDay(parseISO(start)) }}</span>
        <UIcon name="i-lucide-arrow-right" class="bsc-faint size-3.5 shrink-0" aria-hidden="true" />
        <Transition name="bsc-fade" mode="out-in">
          <span :key="endLabel" class="truncate">{{ endLabel }}</span>
        </Transition>
      </div>
    </div>

    <div class="bsc-fields grid grid-cols-2 gap-2.5 px-3.5 pb-3.5">
        <div class="grid min-w-0 gap-1.5">
        <span :id="`${uid}-start`" class="text-xs text-muted">Start date</span>
        <BillingScheduleCalendar v-model="start" label="Start date" />
        </div>
        <div class="grid min-w-0 gap-1.5">
        <span :id="`${uid}-dur`" class="text-xs text-muted">Duration</span>
        <BillingScheduleMenu
          v-model="duration"
          :options="DURATIONS"
          :label="`Duration, ${durationLabel(duration)}`"
          align="stretch"
          button-class="bsc-field"
        >
          <template #default="{ open }">
            <span class="truncate">{{ durationLabel(duration) }}</span>
            <UIcon name="i-lucide-chevron-down" class="bsc-icon ms-auto size-4 shrink-0 transition-transform duration-200" :class="open && 'rotate-180'" />
          </template>
        </BillingScheduleMenu>
        </div>
    </div>

    <div>
      <div>
        <div role="table" :aria-label="`Lines of ${phaseName}`" class="bsc-line">
          <div role="rowgroup">
            <div role="row" class="bsc-grid bsc-line-b h-[33px] items-center text-[10px]/4 font-medium tracking-[0.5px] text-dimmed uppercase">
              <span role="columnheader">Name</span>
              <span role="columnheader" class="bsc-rep">Repeats</span>
              <span role="columnheader" class="pe-9 text-end">Price</span>
            </div>
          </div>
          <TransitionGroup tag="div" role="rowgroup" name="bsc-line">
            <div v-for="l in ordered" :key="l.id" class="bsc-line-wrap" data-line>
              <div class="bsc-line-inner">
                <!-- Product -->
                <div v-if="l.kind === 'product'" role="row" class="bsc-grid bsc-row bsc-line-b group h-[62px] items-center">
                  <span role="cell" class="truncate font-medium">{{ l.name }}</span>
                  <span role="cell" class="bsc-rep">
                    <BillingScheduleMenu
                      :model-value="l.repeat"
                      :options="repeatOptions"
                      :label="`Repeats for ${l.name}, ${repeatOf(l.repeat).label}`"
                      button-class="bsc-quiet"
                      panel-class="w-[190px]"
                      @update:model-value="update(l.id, { repeat: $event as Repeat })"
                    >
                      <template #default="{ open }">
                        <UIcon name="i-lucide-repeat" class="bsc-icon size-3.5" />
                        <span>{{ repeatOf(l.repeat).label }}</span>
                        <UIcon name="i-lucide-chevron-down" class="bsc-icon size-3 transition-transform" :class="open && 'rotate-180'" />
                      </template>
                    </BillingScheduleMenu>
                  </span>
                  <span role="cell" class="grid justify-items-end">
                    <span class="flex h-7 items-center gap-1">
                      <input
                        v-if="editing === l.id"
                        v-model="draft"
                        :data-edit="l.id"
                        inputmode="decimal"
                        class="bsc-edit w-[5.5rem] text-end font-medium tabular-nums"
                        :aria-label="`Price of ${l.name}`"
                        @keydown.enter.prevent="commit(l.id)"
                        @keydown.esc.prevent.stop="cancel(l.id)"
                        @blur="commit(l.id)"
                      >
                      <button
                        v-else
                        type="button"
                        :data-price="l.id"
                        class="bsc-price font-medium text-highlighted tabular-nums"
                        :aria-label="`Price of ${l.name}, ${money(l.price)}`"
                        @click="startEdit(l.id, l.price)"
                      >{{ money(l.price) }}</button>
                      <span class="text-xs text-dimmed">/ {{ repeatOf(l.repeat).unit }}</span>
                      <button type="button" class="bsc-x ms-0.5" :aria-label="`Remove ${l.name}`" @click="remove(l.id)"><UIcon name="i-lucide-x" class="size-4" /></button>
                    </span>
                    <BillingScheduleMenu
                      :model-value="l.billed ?? 'advance'"
                      :options="BILLED"
                      :label="`Billing for ${l.name}, ${BILLED.find(b => b.value === (l.billed ?? 'advance'))!.label}`"
                      align="end"
                      class="me-[30px] mt-px"
                      button-class="bsc-quiet bsc-quiet-sm"
                      panel-class="w-[195px]"
                      @update:model-value="update(l.id, { billed: $event as Billed })"
                    >
                      <template #default="{ open }">
                        {{ BILLED.find(b => b.value === (l.billed ?? 'advance'))!.label }}
                        <UIcon name="i-lucide-chevron-down" class="bsc-icon size-3 transition-transform" :class="open && 'rotate-180'" />
                      </template>
                    </BillingScheduleMenu>
                  </span>
                </div>

                <!-- Discount -->
                <div v-else-if="l.kind === 'discount'" role="row" class="bsc-grid bsc-row bsc-line-b group h-[52px] items-center">
                  <span role="cell" class="flex min-w-0 items-center gap-2.5 font-medium text-highlighted">
                    <span class="bsc-tile" aria-hidden="true"><UIcon name="i-lucide-badge-percent" class="size-3" /></span>
                    <span class="truncate">Discount</span>
                  </span>
                  <span role="cell" class="bsc-rep text-dimmed">Whole phase</span>
                  <span role="cell" class="flex items-center justify-end gap-1">
                    <input
                      :value="l.percent"
                      type="number"
                      min="0"
                      max="100"
                      class="bsc-edit bsc-num -me-0.5 w-9 text-end font-medium tabular-nums"
                      aria-label="Discount in percent"
                      @change="setPercent(l.id, $event)"
                      @keydown.enter="setPercent(l.id, $event)"
                    >
                    <span class="font-medium text-highlighted">%</span>
                    <span class="text-xs text-dimmed">off</span>
                    <button type="button" class="bsc-x" aria-label="Remove discount" @click="remove(l.id)"><UIcon name="i-lucide-x" class="size-4" /></button>
                  </span>
                </div>

                <!-- Minimum -->
                <div v-else role="row" class="bsc-grid bsc-row bsc-line-b group h-[52px] items-center">
                  <span role="cell" class="flex min-w-0 items-center gap-2.5 font-medium text-highlighted">
                    <span class="bsc-tile" aria-hidden="true"><UIcon name="i-lucide-list-filter" class="size-3 rotate-180" /></span>
                    <span class="truncate">Minimum commitment</span>
                  </span>
                  <span role="cell" class="bsc-rep text-dimmed">Per phase</span>
                  <span role="cell" class="flex items-center justify-end gap-1">
                    <input
                      v-if="editing === l.id"
                      v-model="draft"
                      :data-edit="l.id"
                      inputmode="decimal"
                      class="bsc-edit w-[5.5rem] text-end font-medium tabular-nums"
                      aria-label="Minimum commitment"
                      @keydown.enter.prevent="commit(l.id)"
                      @keydown.esc.prevent.stop="cancel(l.id)"
                      @blur="commit(l.id)"
                    >
                    <button
                      v-else
                      type="button"
                      :data-price="l.id"
                      class="bsc-price font-medium text-highlighted tabular-nums"
                      :aria-label="`Minimum commitment, ${money(l.amount)}`"
                      @click="startEdit(l.id, l.amount)"
                    >{{ money(l.amount) }}</button>
                    <span class="text-xs text-dimmed">minimum</span>
                    <button type="button" class="bsc-x" aria-label="Remove minimum" @click="remove(l.id)"><UIcon name="i-lucide-x" class="size-4" /></button>
                  </span>
                </div>
              </div>
            </div>
          </TransitionGroup>
        </div>

        <div class="flex flex-wrap items-center gap-2 px-3.5 pt-2.5 pb-3">
          <div ref="addBtn" class="me-auto">
            <BillingScheduleMenu
              :options="catalogOptions"
              label="Add product"
              placement="top"
              button-class="bsc-btn"
              panel-class="w-[238px]"
              @select="addProduct($event as number)"
            >
              <UIcon name="i-lucide-plus" class="bsc-icon size-4" />Add product
            </BillingScheduleMenu>
          </div>
          <button type="button" class="bsc-btn" :disabled="!!discount" @click="addDiscount">
            <UIcon name="i-lucide-badge-percent" class="bsc-icon size-4" />Add discount
          </button>
          <button type="button" class="bsc-btn" :disabled="!!minimum" @click="addMinimum">
            <UIcon name="i-lucide-list-filter" class="bsc-icon size-4 rotate-180" />Add minimum
          </button>
        </div>
      </div>
    </div>

    <div class="bsc-line flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3.5 py-2.5">
      <span class="sr-only" aria-live="polite">{{ announce }}</span>
      <span class="flex items-baseline gap-2" aria-hidden="true">
        <span class="text-xs text-dimmed">First invoice</span>
        <span class="text-[15px]/6 font-medium text-highlighted tabular-nums">{{ money(totals.first) }}</span>
      </span>
      <span class="ms-auto flex items-baseline gap-2" aria-hidden="true">
        <Transition name="bsc-fade">
          <span v-if="totals.minApplies" class="rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">Minimum applies</span>
        </Transition>
        <span class="text-xs text-dimmed">Phase total<template v-if="duration !== 'milestone'"> ({{ durationLabel(duration) }})</template></span>
        <span class="text-[15px]/6 font-medium text-highlighted tabular-nums">{{ money(totals.phase) }}</span>
      </span>
    </div>
  </div>
</template>

<style>
/* Hairline ring, dividers and icon tones measured on the original */
.bsc {
  --bsc-surface: var(--ui-bg);
  --bsc-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --bsc-line: color-mix(in oklab, var(--ui-text-highlighted) 6%, transparent);
  --bsc-icon: color-mix(in oklab, var(--ui-text-highlighted) 45%, transparent);
  --bsc-faint: color-mix(in oklab, var(--ui-text-highlighted) 27%, transparent);
  /* The original tints text with alpha, not with zinc steps */
  --ui-text: color-mix(in oklab, var(--ui-text-highlighted) 88%, transparent);
  --ui-text-muted: color-mix(in oklab, var(--ui-text-highlighted) 61%, transparent);
  --ui-text-dimmed: color-mix(in oklab, var(--ui-text-highlighted) 45%, transparent);
  background: var(--bsc-surface);
  box-shadow: var(--bsc-ring);
}
.dark .bsc {
  --bsc-surface: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --bsc-ring: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --bsc-line: color-mix(in oklab, var(--ui-text-highlighted) 8%, transparent);
  --bsc-icon: color-mix(in oklab, var(--ui-text-highlighted) 50%, transparent);
  --bsc-faint: color-mix(in oklab, var(--ui-text-highlighted) 30%, transparent);
  --ui-text: color-mix(in oklab, var(--ui-text-highlighted) 90%, transparent);
  --ui-text-muted: color-mix(in oklab, var(--ui-text-highlighted) 62%, transparent);
  --ui-text-dimmed: color-mix(in oklab, var(--ui-text-highlighted) 46%, transparent);
}
.bsc-icon { color: var(--bsc-icon); }
.bsc-faint { color: var(--bsc-faint); }
.bsc-line { border-top: 1px solid var(--bsc-line); }
.bsc-line-b { border-bottom: 1px solid var(--bsc-line); }
.bsc-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.353fr) minmax(0, 1fr) 13.5rem;
  column-gap: 0.75rem;
  padding: 0 0.625rem 0 0.875rem;
}
.bsc-row { transition: background-color 140ms ease; }
.bsc-row:hover, .bsc-row:focus-within { background: color-mix(in oklab, var(--ui-bg-elevated) 60%, transparent); }
.bsc-phase-wrap { margin-inline-start: -4px; }
.bsc-phase {
  padding: 0 4px;
  border-radius: 5px;
  background: transparent;
  outline: none;
  transition: box-shadow 140ms ease;
}
.bsc-phase:hover { box-shadow: inset 0 0 0 1px var(--ui-border); }
.bsc-phase:focus { box-shadow: inset 0 0 0 1px var(--ui-border-accented); }
.bsc-quiet {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  height: 1.5rem;
  margin-inline-start: -0.375rem;
  padding: 0 0.25rem 0 0.375rem;
  border-radius: 0.375rem;
  color: var(--ui-text-muted);
  cursor: pointer;
  transition: background-color 140ms ease;
}
.bsc-quiet-sm {
  height: 1.25rem;
  margin: 0;
  padding: 0 0.125rem 0 0.25rem;
  font-size: 12px;
  line-height: 1rem;
  color: var(--ui-text-dimmed);
}
.bsc-quiet:hover, .bsc-quiet[aria-expanded='true'] { background: var(--ui-bg-accented); }
.bsc-quiet:focus-visible, .bsc-price:focus-visible, .bsc-x:focus-visible, .bsc-btn:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.bsc-price { height: 1.5rem; padding: 0 1px; border-radius: 5px; cursor: text; }
.bsc-price:hover { text-decoration: underline dotted var(--ui-text-dimmed); text-underline-offset: 3px; }
.bsc-edit {
  height: 1.5rem;
  padding: 0 0.3125rem;
  border-radius: 0.375rem;
  background: var(--ui-bg);
  box-shadow: inset 0 0 0 1px var(--ui-border-accented);
  color: var(--ui-text-highlighted);
  outline: none;
}
.bsc-edit:focus { box-shadow: inset 0 0 0 1px var(--ui-border-accented), 0 0 0 3px color-mix(in oklab, var(--ui-border) 60%, transparent); }
.bsc-num { appearance: textfield; -moz-appearance: textfield; }
.bsc-num::-webkit-inner-spin-button, .bsc-num::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
.bsc-num:not(:focus) { box-shadow: none; background: transparent; padding: 0; }
.bsc-x {
  display: grid;
  place-items: center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 0.375rem;
  color: var(--bsc-icon);
  cursor: pointer;
  opacity: 0;
  transition: opacity 140ms ease, background-color 140ms ease;
}
.bsc-row:hover .bsc-x, .bsc-row:focus-within .bsc-x { opacity: 1; }
.bsc-x:hover { background: var(--ui-bg-accented); color: var(--ui-text-highlighted); }
@media (hover: none) { .bsc-x { opacity: 1; } }
.bsc-tile {
  display: grid;
  place-items: center;
  width: 1.25rem;
  height: 1.25rem;
  border-radius: 0.375rem;
  background: var(--ui-bg-accented);
  color: var(--ui-text-muted);
}
.bsc-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  height: 1.75rem;
  padding: 0 0.625rem 0 0.5rem;
  border-radius: 0.375rem;
  background: var(--bsc-surface);
  box-shadow: var(--bsc-ring);
  font-weight: 500;
  color: var(--ui-text-highlighted);
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms ease, transform 140ms ease, opacity 140ms ease;
}
.bsc-btn:hover:not(:disabled) { background: color-mix(in oklab, var(--bsc-surface), var(--ui-bg-elevated) 60%); }
.bsc-btn:active:not(:disabled) { transform: scale(0.97); }
.bsc-btn:disabled { color: var(--ui-text-dimmed); cursor: default; opacity: 0.7; }

/* New lines slide in, removed ones fold away */
.bsc-line-wrap { display: grid; grid-template-rows: 1fr; }
.bsc-line-inner { min-height: 0; }
.bsc-line-enter-active, .bsc-line-leave-active { transition: grid-template-rows 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease; }
.bsc-line-enter-active .bsc-line-inner, .bsc-line-leave-active .bsc-line-inner { overflow: hidden; }
.bsc-line-enter-active .bsc-row { transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1); }
.bsc-line-enter-from, .bsc-line-leave-to { grid-template-rows: 0fr; opacity: 0; }
.bsc-line-enter-from .bsc-row { transform: translateY(-6px); }
.bsc-fade-enter-active, .bsc-fade-leave-active { transition: opacity 180ms ease; }
.bsc-fade-enter-from, .bsc-fade-leave-to { opacity: 0; }

@container (max-width: 480px) {
  .bsc-fields { grid-template-columns: minmax(0, 1fr); }
  .bsc-grid { grid-template-columns: minmax(0, 1fr) auto; }
  .bsc-rep { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .bsc *, .bsc-line-enter-active, .bsc-line-leave-active, .bsc-fade-enter-active, .bsc-fade-leave-active { transition: none !important; }
}
</style>
