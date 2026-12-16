<script lang="ts">
export type WeekDay = 0 | 1 | 2 | 3 | 4 | 5 | 6

const valid = (d?: Date | null): d is Date => d instanceof Date && !Number.isNaN(d.getTime())
const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1)
const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate()
/** The same day n months on – Jan 31 + 1 month is Feb 28, not Mar 3 */
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), daysIn(d.getFullYear(), d.getMonth() + n)))
const same = (a?: Date | null, b?: Date | null) => !!a && !!b && a.getTime() === b.getTime()
const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()
const clamp = (d: Date, min?: Date, max?: Date) => (min && d < min ? min : max && d > max ? max : d)
const pad = (n: number) => String(n).padStart(2, '0')
/** YYYY-MM-DD in local time, what a form sends */
const iso = (d: Date) => `${String(d.getFullYear()).padStart(4, '0')}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Six weeks from the start of the week the month begins in – always 42 days, so the card never changes height */
function weeks(month: Date, weekStart: number) {
  const first = startOfMonth(month)
  const start = addDays(first, -((first.getDay() - weekStart + 7) % 7))
  return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, i) => addDays(start, w * 7 + i)))
}

function safeLocale(locale?: string) {
  if (!locale) return undefined
  try {
    return Intl.getCanonicalLocales(locale)[0]
  }
  catch {
    return undefined
  }
}

/** Regions whose week starts on Sunday – only used where the browser has no Intl week info */
const SUNDAY_FIRST = new Set(['US', 'CA', 'MX', 'BR', 'JP', 'KR', 'TW', 'HK', 'IL', 'PH', 'IN', 'ZA', 'SA', 'PE', 'CO', 'VE', 'GT', 'PR'])

function localeWeekStart(locale?: string): number {
  try {
    type WeekLocale = Intl.Locale & { getWeekInfo?: () => { firstDay: number }, weekInfo?: { firstDay: number } }
    const loc = new Intl.Locale(locale ?? new Intl.DateTimeFormat().resolvedOptions().locale) as WeekLocale
    const info = loc.getWeekInfo?.() ?? loc.weekInfo
    if (info && info.firstDay >= 1 && info.firstDay <= 7) return info.firstDay % 7
    const region = loc.maximize().region
    return region && SUNDAY_FIRST.has(region) ? 0 : 1
  }
  catch {
    return 1
  }
}

/** Under the field (or above it when there is more room there), at its start edge, always inside the window */
function place(el: HTMLElement, trigger: HTMLElement) {
  const r = trigger.getBoundingClientRect()
  const gap = 6
  const edge = 8
  const vw = document.documentElement.clientWidth || window.innerWidth
  const vh = window.innerHeight
  const w = el.offsetWidth
  const h = el.offsetHeight
  const below = vh - r.bottom - gap - edge
  const above = r.top - gap - edge
  const up = below < h && above > below
  const rtl = getComputedStyle(trigger).direction === 'rtl'
  const left = Math.min(Math.max(edge, rtl ? r.right - w : r.left), Math.max(edge, vw - edge - w))
  const top = up ? Math.max(edge, r.top - gap - h) : r.bottom + gap
  el.style.left = `${Math.round(left)}px`
  el.style.top = `${Math.round(top)}px`
  el.toggleAttribute('data-up', up)
}

const SIZES = ['sm', 'md', 'lg']
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useSlots, watch } from 'vue'

export interface DatePickerProps {
  /** The chosen day, for v-model – null shows the placeholder */
  modelValue?: Date | null
  /** Starting day when uncontrolled */
  defaultValue?: Date | null
  /** Days before this can't be picked */
  min?: Date
  /** Days after this can't be picked; ignored when it lies before min */
  max?: Date
  /** Rules out single days, e.g. weekends – they stay visible but can't be picked */
  isDateDisabled?: (date: Date) => boolean
  /** BCP 47 locale for month names, weekdays and the shown value – defaults to the browser's */
  locale?: string
  /** 0 = Sunday … 6 = Saturday – defaults to the locale's first day of the week */
  weekStartsOn?: WeekDay
  placeholder?: string
  /** Shown above the field and read out with the value; the `label` slot overrides it */
  label?: string
  /** A quiet line under the field – the error takes its place while there is one */
  hint?: string
  /** Marks the field invalid and shows this in place of the hint */
  error?: string
  /** "Optional" next to the label */
  optional?: boolean
  /** sm 28 · md 32 · lg 36 high */
  size?: 'sm' | 'md' | 'lg'
  disabled?: boolean
  /** Sends the day as YYYY-MM-DD with a form, through a hidden input */
  name?: string
  required?: boolean
  /** "Today" for the marker – defaults to the real today */
  today?: Date
  /** Opens the calendar on mount without taking the focus – nice for previews */
  defaultOpen?: boolean
  id?: string
  ariaLabel?: string
}

const props = withDefaults(defineProps<DatePickerProps>(), {
  modelValue: undefined,
  defaultValue: null,
  placeholder: 'Pick a date',
  optional: false,
  size: 'md',
  disabled: false,
  defaultOpen: false,
})
const emit = defineEmits<{ 'update:modelValue': [date: Date], 'change': [date: Date] }>()
defineSlots<{ label?: () => unknown, hint?: () => unknown, error?: () => unknown }>()
const slots = useSlots()

const autoId = useId()
const triggerId = computed(() => props.id ?? `${autoId}-trigger`)
const panelId = `${autoId}-panel`
const labelId = `${autoId}-label`
const titleId = `${autoId}-title`
const messageId = `${autoId}-message`

// Server and first client render use one fixed locale, so they match; the browser's own follows after mount
const mounted = ref(false)
const loc = computed(() => safeLocale(props.locale) ?? (mounted.value ? undefined : 'en-US'))
const fmt = computed(() => {
  // Always the Gregorian calendar the grid is built on – fa-IR or th-TH would otherwise name other months
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(loc.value, { ...o, calendar: 'gregory' })
  const dayFmt = f({ day: 'numeric' })
  return {
    value: f({ weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }),
    month: f({ month: 'long', year: 'numeric' }),
    long: f({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
    /** Only the number – "9", not "9日" – in the locale's digits */
    day: (d: Date) => dayFmt.formatToParts(d).find(p => p.type === 'day')?.value ?? String(d.getDate()),
    wdShort: f({ weekday: 'short' }),
    wdNarrow: f({ weekday: 'narrow' }),
    wdLong: f({ weekday: 'long' }),
  }
})
const wso = computed(() => {
  const w = props.weekStartsOn
  return w != null && w >= 0 && w <= 6 ? Math.floor(w) : localeWeekStart(loc.value)
})

const today = computed(() => (valid(props.today) ? day(props.today) : day(new Date())))
const minDay = computed(() => (valid(props.min) ? day(props.min) : undefined))
const maxDay = computed(() => (valid(props.max) && (!minDay.value || day(props.max) >= minDay.value) ? day(props.max) : undefined))
const blocked = (d: Date) => (!!minDay.value && d < minDay.value) || (!!maxDay.value && d > maxDay.value) || !!props.isDateDisabled?.(d)

const own = ref<Date | null>(valid(props.defaultValue) ? day(props.defaultValue) : null)
const value = computed(() => (props.modelValue !== undefined ? (valid(props.modelValue) ? day(props.modelValue) : null) : own.value))

const startDay = () => clamp(value.value ?? today.value, minDay.value, maxDay.value)
const open = ref(props.defaultOpen && !props.disabled)
const focus = ref<Date>(startDay())
const month = ref<Date>(startOfMonth(startDay()))
const dir = ref<1 | -1>(1)

const trigger = ref<HTMLButtonElement>()
const panel = ref<HTMLDivElement>()
// Only an opening or the keys move the focus onto a day – not a press on the month arrows, not a preview
let moveFocus = false

const hasError = computed(() => !!(props.error || slots.error))
const hasHint = computed(() => !!(props.hint || slots.hint))
const hasLabel = computed(() => !!(props.label || slots.label))
const message = computed(() => (hasError.value ? 'error' : hasHint.value ? 'hint' : null))
const scale = computed(() => (SIZES.includes(props.size) ? props.size : 'md'))

function show() {
  if (props.disabled) return
  const d = startDay()
  focus.value = d
  month.value = startOfMonth(d)
  moveFocus = true
  open.value = true
}
function hide(focusBack = true) {
  open.value = false
  moveFocus = false
  if (focusBack) trigger.value?.focus({ preventScroll: true })
}
function pick(d: Date) {
  if (blocked(d)) return
  const changed = !same(d, value.value)
  if (props.modelValue === undefined) own.value = d
  if (changed) {
    emit('update:modelValue', d)
    emit('change', d)
  }
  hide()
}
function goMonth(next: Date) {
  const m = startOfMonth(next)
  if (m.getTime() !== month.value.getTime()) {
    dir.value = m > month.value ? 1 : -1
    month.value = m
  }
}
// The month arrows: the focus stays on the arrow, the roving day follows into the new month
function shift(n: number) {
  moveFocus = false
  const m = new Date(month.value.getFullYear(), month.value.getMonth() + n, 1)
  focus.value = clamp(addMonths(focus.value, n), minDay.value, maxDay.value)
  dir.value = n > 0 ? 1 : -1
  month.value = m
}
const canPrev = computed(() => !minDay.value || startOfMonth(minDay.value) < month.value)
const canNext = computed(() => !maxDay.value || startOfMonth(maxDay.value) > month.value)

function update() {
  if (panel.value && trigger.value) place(panel.value, trigger.value)
}
function onPointerDown(e: PointerEvent) {
  const target = e.target as Node
  if (trigger.value?.contains(target) || panel.value?.contains(target)) return
  hide(false)
}
function attach() {
  const el = panel.value
  if (!el) return
  if ('showPopover' in el && !el.matches(':popover-open')) el.showPopover()
  update()
  focusDay()
  window.addEventListener('resize', update)
  window.addEventListener('scroll', update, true)
  document.addEventListener('pointerdown', onPointerDown, true)
}
function detach() {
  window.removeEventListener('resize', update)
  window.removeEventListener('scroll', update, true)
  document.removeEventListener('pointerdown', onPointerDown, true)
}

// Into the top layer next to the field (a hidden popover can't take the focus, so the day is focused after it shows)
watch(open, (now) => {
  if (now) attach()
  else detach()
}, { flush: 'post' })
function focusDay() {
  if (!open.value || !moveFocus) return
  panel.value?.querySelector<HTMLButtonElement>(`[data-day="${focus.value.getTime()}"]`)?.focus({ preventScroll: true })
}
watch([focus, month], focusDay, { flush: 'post' })

onMounted(() => {
  mounted.value = true
  if (open.value) nextTick(attach)
})
onBeforeUnmount(detach)

function onTriggerKey(e: KeyboardEvent) {
  if (!open.value && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault()
    show()
  }
  else if (open.value && e.key === 'Escape') {
    e.preventDefault()
    hide()
  }
}
function onPanelKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    hide()
  }
}
function onPanelBlur(e: FocusEvent) {
  // Tabbing out of the card closes it (not into the field)
  const to = e.relatedTarget as Node | null
  if (to && !panel.value?.contains(to) && !trigger.value?.contains(to)) hide(false)
}

function onGridKey(e: KeyboardEvent) {
  const rtl = getComputedStyle(e.currentTarget as Element).direction === 'rtl'
  const side = rtl ? -1 : 1
  const f = focus.value
  let next: Date
  switch (e.key) {
    case 'ArrowLeft': next = addDays(f, -side); break
    case 'ArrowRight': next = addDays(f, side); break
    case 'ArrowUp': next = addDays(f, -7); break
    case 'ArrowDown': next = addDays(f, 7); break
    case 'PageUp': next = addMonths(f, e.shiftKey ? -12 : -1); break
    case 'PageDown': next = addMonths(f, e.shiftKey ? 12 : 1); break
    case 'Home': next = addDays(f, -((f.getDay() - wso.value + 7) % 7)); break
    case 'End': next = addDays(f, 6 - ((f.getDay() - wso.value + 7) % 7)); break
    case 'Enter':
    case ' ':
      e.preventDefault()
      pick(f)
      return
    default:
      return
  }
  e.preventDefault()
  next = clamp(next, minDay.value, maxDay.value)
  moveFocus = true
  focus.value = next
  goMonth(next)
}

const rows = computed(() => weeks(month.value, wso.value))
// The day that Tab lands on: the focused one, or the first in the month when it scrolled out of view
const tabDay = computed(() => {
  const visible = rows.value.flat()
  if (visible.some(d => same(d, focus.value))) return focus.value
  return visible.find(d => sameMonth(d, month.value) && !blocked(d)) ?? visible.find(d => sameMonth(d, month.value))!
})
const heads = computed(() => rows.value[0]!.map((d) => {
  const short = fmt.value.wdShort.format(d).replace(/\.$/, '')
  // Latin scripts: two letters (Mo, Tu); others their short name, or the narrow one when that is long
  const text = /^\p{Script=Latin}/u.test(short) ? short.slice(0, 2) : short.length > 3 ? fmt.value.wdNarrow.format(d) : short
  return { key: d.getDay(), text, long: fmt.value.wdLong.format(d) }
}))
const shown = computed(() => (value.value ? fmt.value.long.format(value.value) : props.placeholder))

defineExpose({ focus: () => trigger.value?.focus(), trigger })
</script>

<template>
  <div
    class="dpk"
    :data-size="scale"
    :data-open="open || undefined"
    :data-invalid="hasError || undefined"
    :data-disabled="disabled || undefined"
  >
    <div v-if="hasLabel" class="dpk-head">
      <label :id="labelId" class="dpk-label" :for="triggerId"><slot name="label">{{ label }}</slot></label>
      <span v-if="optional" class="dpk-optional">Optional</span>
    </div>
    <button
      :id="triggerId"
      ref="trigger"
      type="button"
      class="dpk-trigger"
      aria-haspopup="dialog"
      :aria-expanded="open"
      :aria-controls="open ? panelId : undefined"
      :aria-label="ariaLabel ? `${ariaLabel}, ${shown}` : undefined"
      :aria-labelledby="ariaLabel ? undefined : hasLabel ? `${labelId} ${triggerId}` : undefined"
      :aria-describedby="message ? messageId : undefined"
      :aria-invalid="hasError || undefined"
      :aria-required="required || undefined"
      :disabled="disabled"
      @click="open ? hide() : show()"
      @keydown="onTriggerKey"
    >
      <svg class="dpk-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M16 2V6M8 2V6" />
        <path d="M13 4H11C7.23 4 5.34 4 4.17 5.17C3 6.34 3 8.23 3 12V14C3 17.77 3 19.66 4.17 20.83C5.34 22 7.23 22 11 22H13C16.77 22 18.66 22 19.83 20.83C21 19.66 21 17.77 21 14V12C21 8.23 21 6.34 19.83 5.17C18.66 4 16.77 4 13 4Z" />
        <path d="M3 10H21" />
        <path d="M12 14H12.01M12 18H12.01M7.5 14H7.51M7.5 18H7.51M16.5 14H16.51" stroke-width="2" />
      </svg>
      <span :key="value ? value.getTime() : 'empty'" class="dpk-value" :data-empty="value ? undefined : ''">
        {{ value ? fmt.value.format(value) : placeholder }}
      </span>
      <svg class="dpk-chevron" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M18 9C18 9 13.58 15 12 15C10.42 15 6 9 6 9" />
      </svg>
    </button>
    <input v-if="name" type="hidden" :name="name" :value="value ? iso(value) : ''">

    <div
      v-if="open"
      :id="panelId"
      ref="panel"
      class="dpk-panel"
      role="dialog"
      aria-modal="false"
      :aria-labelledby="titleId"
      popover="manual"
      @keydown="onPanelKey"
      @focusout="onPanelBlur"
    >
      <div class="dpk-nav">
        <button type="button" class="dpk-arrow" aria-label="Previous month" :disabled="!canPrev" @click="shift(-1)">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6C15 6 9 10.42 9 12C9 13.58 15 18 15 18" /></svg>
        </button>
        <div :id="titleId" class="dpk-title" aria-live="polite">
          <span :key="month.getTime()" :data-dir="dir">{{ fmt.month.format(month) }}</span>
        </div>
        <button type="button" class="dpk-arrow" aria-label="Next month" :disabled="!canNext" @click="shift(1)">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6C9 6 15 10.42 15 12C15 13.58 9 18 9 18" /></svg>
        </button>
      </div>

      <div role="grid" :aria-labelledby="titleId" class="dpk-grid" @keydown="onGridKey" @pointerdown="moveFocus = false">
        <div role="row" class="dpk-weekdays">
          <span v-for="h in heads" :key="h.key" role="columnheader" :aria-label="h.long" class="dpk-weekday">
            <abbr :title="h.long">{{ h.text }}</abbr>
          </span>
        </div>
        <div :key="month.getTime()" class="dpk-weeks" :data-dir="dir">
          <div v-for="(week, wi) in rows" :key="wi" role="row" class="dpk-week">
            <span v-for="d in week" :key="d.getTime()" role="gridcell" :aria-selected="same(d, value)" class="dpk-cell">
              <button
                type="button"
                class="dpk-day"
                :data-day="d.getTime()"
                :data-outside="!sameMonth(d, month) || undefined"
                :data-chosen="same(d, value) || undefined"
                :tabindex="same(d, tabDay) ? 0 : -1"
                :aria-label="fmt.long.format(d)"
                :aria-current="same(d, today) ? 'date' : undefined"
                :aria-disabled="blocked(d) || undefined"
                @click="pick(d)"
                @focus="same(d, focus) || (focus = d)"
              >
                {{ fmt.day(d) }}
              </button>
            </span>
          </div>
        </div>
      </div>
    </div>

    <p v-if="message" :id="messageId" :key="message" class="dpk-message" :aria-live="message === 'error' ? 'polite' : undefined">
      <slot v-if="message === 'error'" name="error">{{ error }}</slot>
      <slot v-else name="hint">{{ hint }}</slot>
    </p>
  </div>
</template>

<style>
.dpk {
  --dpk-title: rgba(0, 0, 0, 0.88);
  --dpk-strong: #000000;
  --dpk-ink: rgba(0, 0, 0, 0.88);
  --dpk-subtle: rgba(0, 0, 0, 0.45);
  --dpk-faint: rgba(0, 0, 0, 0.27);
  --dpk-icon: rgba(0, 0, 0, 0.447);
  --dpk-surface: #ffffff;
  --dpk-card: #ffffff;
  --dpk-wash: rgba(0, 0, 0, 0.045);
  --dpk-readonly: rgba(0, 0, 0, 0.02);
  --dpk-chip: rgba(0, 0, 0, 0.88);
  --dpk-on-chip: #fcfcfc;
  --dpk-accent: rgba(0, 96, 226, 0.765);
  --dpk-today-on-chip: #4fb0fe;
  --dpk-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --dpk-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.13), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 1px 2px 0 rgba(0, 0, 0, 0.06);
  --dpk-shadow-open: 0 0 0 1px rgba(0, 0, 0, 0.28), 0 1px 2px 0 rgba(0, 0, 0, 0.06);
  --dpk-shadow-pop: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 8px 24px -6px rgba(0, 0, 0, 0.14), 0 2px 6px -2px rgba(0, 0, 0, 0.06);
  --dpk-danger: #c4320a;
  --dpk-danger-edge: color-mix(in srgb, #f04438 55%, transparent);
  --dpk-focus: rgba(0, 96, 226, 0.7);
  --dpk-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --dpk-spring: cubic-bezier(0.34, 1.56, 0.64, 1);

  --dpk-h: 32px;
  --dpk-px: 10px;
  --dpk-fs: 13px;
  --dpk-radius: 7px;
  --dpk-cell: 32px;

  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--dpk-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .dpk {
  --dpk-title: rgba(255, 255, 255, 0.92);
  --dpk-strong: #ffffff;
  --dpk-ink: rgba(255, 255, 255, 0.9);
  --dpk-subtle: rgba(255, 255, 255, 0.46);
  --dpk-faint: rgba(255, 255, 255, 0.28);
  --dpk-icon: rgba(255, 255, 255, 0.5);
  --dpk-surface: #1c1c1e;
  --dpk-card: #1f1f22;
  --dpk-wash: rgba(255, 255, 255, 0.07);
  --dpk-readonly: rgba(255, 255, 255, 0.03);
  --dpk-chip: rgba(255, 255, 255, 0.9);
  --dpk-on-chip: #111113;
  --dpk-accent: #4fb0fe;
  --dpk-today-on-chip: #0070d6;
  --dpk-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --dpk-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.2), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --dpk-shadow-open: 0 0 0 1px rgba(255, 255, 255, 0.3), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --dpk-shadow-pop: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 12px 32px -8px rgba(0, 0, 0, 0.6);
  --dpk-danger: #ff8a7a;
  --dpk-danger-edge: color-mix(in srgb, #ff6b5f 50%, transparent);
  --dpk-focus: rgba(77, 141, 255, 0.8);
  color-scheme: dark;
}
.dpk[data-size="sm"] { --dpk-h: 28px; --dpk-px: 8px; --dpk-radius: 6px; }
.dpk[data-size="lg"] { --dpk-h: 36px; --dpk-px: 12px; --dpk-fs: 14px; --dpk-radius: 8px; }
@media (pointer: coarse) {
  .dpk { --dpk-fs: 16px; --dpk-cell: 40px; }
  .dpk[data-size="sm"] { --dpk-h: 34px; }
  .dpk[data-size="md"] { --dpk-h: 38px; }
  .dpk[data-size="lg"] { --dpk-h: 40px; }
}
.dpk *, .dpk *::before, .dpk *::after { box-sizing: border-box; }
:where(.dpk) button { margin: 0; padding: 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
:where(.dpk) svg { display: block; flex: none; }
.dpk button:focus-visible { outline: 2px solid var(--dpk-focus); outline-offset: 2px; }

.dpk-head { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
.dpk-label { min-width: 0; font-weight: 500; color: var(--dpk-title); overflow-wrap: anywhere; cursor: default; }
.dpk-optional { flex: none; font-size: 12px; line-height: 16px; color: var(--dpk-subtle); }

.dpk-trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: var(--dpk-h);
  min-width: 0;
  padding: 0 calc(var(--dpk-px) - 2px) 0 var(--dpk-px);
  border-radius: var(--dpk-radius);
  background: var(--dpk-surface);
  box-shadow: var(--dpk-shadow);
  font-size: var(--dpk-fs);
  color: var(--dpk-ink);
  text-align: start;
  transition: box-shadow 140ms ease, background-color 140ms ease;
}
.dpk-trigger:hover { box-shadow: var(--dpk-shadow-hover); }
.dpk[data-open] .dpk-trigger { box-shadow: var(--dpk-shadow-open); }
.dpk[data-invalid] .dpk-trigger { box-shadow: 0 0 0 1px var(--dpk-danger-edge), 0 1px 2px 0 rgba(0, 0, 0, 0.05); }
.dpk-trigger:disabled { background: var(--dpk-readonly); box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06); cursor: not-allowed; }
.dpk[data-disabled] { opacity: 0.55; }
.dpk-icon, .dpk-chevron { color: var(--dpk-icon); }
.dpk-chevron { width: 16px; padding: 0 1px; transition: transform 240ms var(--dpk-ease); }
.dpk[data-open] .dpk-chevron { transform: rotate(180deg); }
.dpk-value { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-variant-numeric: tabular-nums; animation: dpk-value 240ms var(--dpk-ease) both; }
.dpk-value[data-empty] { color: var(--dpk-faint); animation: none; }

/* The card: in the top layer, a 0.5px edge and a soft drop */
.dpk-panel {
  position: fixed;
  inset: auto;
  z-index: 1000;
  width: calc(var(--dpk-cell) * 7 + 16px);
  max-width: calc(100vw - 16px);
  margin: 0;
  padding: 8px;
  border: 0;
  border-radius: 10px;
  background: var(--dpk-card);
  box-shadow: var(--dpk-shadow-pop);
  color: var(--dpk-ink);
  font: inherit;
  font-size: 13px;
  overflow: hidden;
  transform-origin: top left;
  animation: dpk-open 200ms var(--dpk-ease) both;
}
.dpk-panel:dir(rtl) { transform-origin: top right; }
.dpk-panel[data-up] { transform-origin: bottom left; animation-name: dpk-open-up; }
.dpk-panel::backdrop { display: none; }

.dpk-nav { display: flex; align-items: center; gap: 4px; height: 28px; margin-bottom: 4px; }
.dpk-title { flex: 1; min-width: 0; overflow: hidden; text-align: center; font-weight: 500; white-space: nowrap; color: var(--dpk-strong); }
.dpk-title > span { display: block; overflow: hidden; text-overflow: ellipsis; animation: dpk-fade 220ms var(--dpk-ease) both; }
.dpk-arrow { display: grid; flex: none; place-items: center; width: 28px; height: 28px; border-radius: 6px; color: var(--dpk-icon); transition: background-color 120ms ease, color 120ms ease; }
.dpk-arrow:hover:not(:disabled) { background: var(--dpk-wash); color: var(--dpk-ink); }
.dpk-arrow:disabled { opacity: 0.35; cursor: default; }
.dpk-arrow:dir(rtl) svg { transform: scaleX(-1); }

.dpk-grid { display: grid; }
.dpk-weekdays, .dpk-week { display: grid; grid-template-columns: repeat(7, minmax(0, var(--dpk-cell))); justify-content: center; }
.dpk-weekday { height: 24px; overflow: hidden; font-size: 10px; font-weight: 500; line-height: 24px; letter-spacing: 0.5px; text-transform: uppercase; text-align: center; white-space: nowrap; color: var(--dpk-subtle); }
.dpk-weekday abbr { text-decoration: none; cursor: default; }
.dpk-weeks { animation: dpk-slide 260ms var(--dpk-ease) both; }
.dpk-weeks[data-dir="-1"] { animation-name: dpk-slide-back; }
.dpk-cell { display: grid; height: var(--dpk-cell); }
.dpk-day {
  position: relative;
  margin: 2px;
  border-radius: 6px;
  font-size: 13px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
  color: var(--dpk-ink);
  transition: background-color 120ms ease, color 120ms ease, transform 160ms var(--dpk-ease);
}
.dpk-day:hover:not([aria-disabled]):not([data-chosen]) { background: var(--dpk-wash); }
.dpk-day:active:not([aria-disabled]) { transform: scale(0.94); }
.dpk-day[data-outside] { color: var(--dpk-subtle); }
.dpk-day[aria-disabled] { color: var(--dpk-faint); cursor: default; }
.dpk .dpk-day:focus-visible { outline-offset: -2px; }
.dpk-day[aria-current="date"] { color: var(--dpk-accent); font-weight: 500; }
.dpk-day[aria-current="date"]::after { content: ""; position: absolute; left: 50%; bottom: 3px; width: 4px; height: 4px; margin-left: -2px; border-radius: 50%; background: currentColor; }
.dpk-day[data-chosen] { background: var(--dpk-chip); color: var(--dpk-on-chip); font-weight: 500; animation: dpk-pick 380ms var(--dpk-spring); }
.dpk-day[data-chosen][aria-current="date"]::after { background: var(--dpk-today-on-chip); }

.dpk-message { margin: 0; font-size: 12px; line-height: 16px; color: var(--dpk-subtle); overflow-wrap: anywhere; animation: dpk-message 260ms var(--dpk-ease); }
.dpk[data-invalid] .dpk-message { color: var(--dpk-danger); }

@keyframes dpk-open { from { opacity: 0; transform: translateY(-4px) scale(0.98); } }
@keyframes dpk-open-up { from { opacity: 0; transform: translateY(4px) scale(0.98); } }
@keyframes dpk-slide { from { opacity: 0; transform: translateX(12px); } }
@keyframes dpk-slide-back { from { opacity: 0; transform: translateX(-12px); } }
@keyframes dpk-fade { from { opacity: 0; } }
@keyframes dpk-value { from { opacity: 0; transform: translateY(3px); } }
@keyframes dpk-pick { 0% { transform: scale(0.82); } 60% { transform: scale(1.06); } 100% { transform: scale(1); } }
@keyframes dpk-message { from { opacity: 0; transform: translateY(-3px); filter: blur(2px); } }

@media (prefers-reduced-motion: reduce) {
  .dpk *, .dpk *::before, .dpk *::after { animation-duration: 1ms !important; transition-duration: 1ms !important; }
}
</style>
