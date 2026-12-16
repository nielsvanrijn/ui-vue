<script lang="ts">
export interface NumberInputProps {
  /** The number; null is an empty field – for v-model */
  modelValue?: number | null
  /** The starting number when the field keeps its own value */
  defaultValue?: number | null
  /** The lowest value – typing less is raised to it, − and Home stop there */
  min?: number
  /** The highest value – typing more is lowered to it, + and End stop there */
  max?: number
  /** What − / + and the arrow keys add or take away; steps land on multiples of it, counted from min */
  step?: number
  /** What Page Up / Page Down add or take away – 10 steps by default */
  largeStep?: number
  /** Quiet text right after the value, e.g. "tokens" or "%" – the unit slot overrides it */
  unit?: string
  /** Quiet text before the value, e.g. "$" – the prefix slot overrides it (a 16px icon fits) */
  prefix?: string
  /** Shows and reads the number in this locale – the browser's by default */
  locale?: string
  /** How the value is shown, e.g. { maximumFractionDigits: 2 } or { style: 'percent' } */
  formatOptions?: Intl.NumberFormatOptions
  label?: string
  /** A quiet line under the field – the error takes its place while there is one */
  hint?: string
  /** Marks the field invalid and shows this under it, in place of the hint */
  error?: string
  /** "Optional" next to the label */
  optional?: boolean
  /** sm 28 · md 32 · lg 36 high */
  size?: 'sm' | 'md' | 'lg'
  id?: string
  /** Sends the plain number (4000, not "4,000") with the form, through a hidden input */
  name?: string
  form?: string
  disabled?: boolean
  readonly?: boolean
  placeholder?: string
}

/** What can be typed: digits, separators, a minus, a percent sign – letters never show up */
const ALLOWED = /[^\d.,'’\s  \-−%]/g

/** The locale's group and decimal marks, and whether the format always shows decimals */
function separators(fmt: Intl.NumberFormat) {
  const parts = fmt.formatToParts(-12345.6789)
  return {
    group: parts.find(p => p.type === 'group')?.value ?? '',
    decimal: parts.find(p => p.type === 'decimal')?.value ?? '.',
    decimals: (fmt.resolvedOptions().minimumFractionDigits ?? 0) > 0,
  }
}

/** Rounds away float noise (0.1 + 0.2) to the step's own decimals, at least 10 */
function round(v: number, step: number) {
  const places = Math.max(10, (String(step).split('.')[1] ?? '').length)
  return Number(v.toFixed(Math.min(places, 15)))
}

/** The one motion: the new value rolls in from the direction it moved */
function roll(el: HTMLInputElement | undefined, dir: 1 | -1) {
  if (!el || typeof el.animate !== 'function') return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  el.animate(
    [
      { transform: `translateY(${dir * 5}px)`, opacity: 0.35, filter: 'blur(1.5px)' },
      { transform: 'none', opacity: 1, filter: 'none' },
    ],
    { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  )
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useAttrs, useId, watch } from 'vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<NumberInputProps>(), {
  modelValue: undefined,
  defaultValue: null,
  step: 1,
  optional: false,
  size: 'md',
  disabled: false,
  readonly: false,
})
const emit = defineEmits<{
  'update:modelValue': [value: number | null]
  'blur': [e: FocusEvent]
  'keydown': [e: KeyboardEvent]
}>()
defineSlots<{ label?: () => unknown, prefix?: () => unknown, unit?: () => unknown, hint?: () => unknown, error?: () => unknown }>()
// class goes on the wrapper, everything else (aria-*, required, style …) on the input
const attrs = useAttrs()
const inputAttrs = computed(() => {
  const { class: _c, ...rest } = attrs
  return rest
})

const autoId = useId()
const inputId = computed(() => props.id ?? `${autoId}-input`)
const messageId = `${autoId}-message`
const input = ref<HTMLInputElement>()
defineExpose({ input })

const own = ref<number | null>(props.defaultValue)
const controlled = computed(() => props.modelValue !== undefined)
const num = computed(() => {
  const v = controlled.value ? props.modelValue : own.value
  return v != null && Number.isFinite(v) ? v : null
})
// What's typed while the field is being edited; null shows the formatted value
const draft = ref<string | null>(null)

const stepSize = computed(() => (props.step > 0 && Number.isFinite(props.step) ? props.step : 1))
const bigStep = computed(() => (props.largeStep && props.largeStep > 0 ? props.largeStep : stepSize.value * 10))
const lo = computed(() => props.min ?? -Infinity)
const hi = computed(() => props.max ?? Infinity)

const fmt = computed(() => {
  try {
    return new Intl.NumberFormat(props.locale, props.formatOptions)
  }
  catch {
    return new Intl.NumberFormat(undefined, props.formatOptions)
  }
})
const percent = computed(() => props.formatOptions?.style === 'percent')
const marks = computed(() => separators(fmt.value))

const shown = computed(() => draft.value ?? (num.value === null ? '' : fmt.value.format(num.value)))
const invalid = computed(() => !!props.error || attrs['aria-invalid'] === true || attrs['aria-invalid'] === 'true')
const hasError = computed(() => !!props.error)
const hasMessage = computed(() => hasError.value || !!props.hint)
const fallbackName = computed(() => (props.label == null && !attrs['aria-label'] && !attrs['aria-labelledby'] && props.placeholder ? props.placeholder : undefined))

const clamp = (v: number) => Math.min(hi.value, Math.max(lo.value, v))
function set(next: number | null) {
  const prev = num.value
  if (!controlled.value) own.value = next
  if (next !== prev) emit('update:modelValue', next)
}

/** Reads what's typed: the locale's separators, a minus, a percent – null when empty, NaN when it's no number */
function read(text: string): number | null {
  let t = text.replace(/[\s  ]/g, '')
  if (t === '') return null
  if (marks.value.group) t = t.split(marks.value.group).join('')
  if (marks.value.decimal !== '.') t = t.split(marks.value.decimal).join('.')
  const negative = /^[-−]|[-−]$|^\(.*\)$/.test(t)
  t = t.replace(/[^\d.]/g, '')
  if (t === '' || t === '.' || (t.match(/\./g)?.length ?? 0) > 1) return Number.NaN
  const n = Number(t) * (negative ? -1 : 1)
  return percent.value ? n / 100 : n
}

/** Takes what's typed: clamped, formatted; something unreadable goes back to the last value */
function commit() {
  if (draft.value === null) return
  const parsed = read(draft.value)
  draft.value = null
  if (parsed === null) return set(null)
  if (!Number.isFinite(parsed)) return
  set(clamp(round(parsed, stepSize.value)))
}

/** One step up or down from the current (or typed) value, onto the step grid */
function nudge(dir: 1 | -1, by = stepSize.value) {
  if (props.disabled || props.readonly) return
  const typed = draft.value !== null ? read(draft.value) : num.value
  const base = typed !== null && Number.isFinite(typed) ? typed : null
  // An empty field starts at min (or 0) – the first press doesn't skip a step
  const origin = Number.isFinite(lo.value) ? lo.value : 0
  let next: number
  if (base === null) {
    next = clamp(origin)
  }
  else if (by !== stepSize.value) {
    next = clamp(round(origin + Math.round((base + dir * by - origin) / stepSize.value) * stepSize.value, stepSize.value))
  }
  else {
    const k = (base - origin) / by
    // Off the grid: the first step lands on it instead of jumping past
    const snapped = dir > 0 ? Math.floor(k + 1e-9) + 1 : Math.ceil(k - 1e-9) - 1
    next = clamp(round(origin + snapped * by, by))
  }
  const hadDraft = draft.value !== null
  draft.value = null
  if (next === base) {
    if (hadDraft) set(next)
    return
  }
  set(next)
  roll(input.value, dir)
}

const atMin = computed(() => num.value !== null && num.value <= lo.value)
const atMax = computed(() => num.value !== null && num.value >= hi.value)

// Hold − or + to keep stepping: a pause, then faster
let hold: { timer: ReturnType<typeof setTimeout>, dir: 1 | -1 } | null = null
function stop() {
  if (hold) clearTimeout(hold.timer)
  hold = null
}
function press(dir: 1 | -1) {
  stop()
  nudge(dir)
  const tick = (delay: number) => {
    hold = {
      dir,
      timer: setTimeout(() => {
        nudge(dir)
        tick(delay >= 400 ? 120 : Math.max(40, delay * 0.9))
      }, delay),
    }
  }
  tick(400)
}
onBeforeUnmount(stop)
// Stops at the limit, so a held button doesn't keep firing at nothing
watch([atMax, atMin], () => {
  if (hold && ((hold.dir > 0 && atMax.value) || (hold.dir < 0 && atMin.value))) stop()
})

const valueText = computed(() => (num.value === null ? undefined : `${props.prefix ?? ''}${fmt.value.format(num.value)}${props.unit ? ` ${props.unit}` : ''}`))
const inputMode = computed(() => (lo.value < 0 ? 'text' : !Number.isInteger(stepSize.value) || marks.value.decimals || percent.value ? 'decimal' : 'numeric'))
const describedBy = computed(() => [attrs['aria-describedby'] as string | undefined, hasMessage.value ? messageId : null].filter(Boolean).join(' ') || undefined)

const blocked = (dir: 1 | -1) => props.disabled || props.readonly || (dir > 0 ? atMax.value : atMin.value)
function onStepDown(e: PointerEvent, dir: 1 | -1) {
  if (e.button !== 0) return
  // Keeps the caret in the field while you click
  e.preventDefault()
  if (!blocked(dir)) press(dir)
}
// Enter or Space on a focused button (pointer clicks are handled on pointerdown)
function onStepClick(e: MouseEvent, dir: 1 | -1) {
  if (e.detail === 0 && !blocked(dir)) nudge(dir)
}

function onBoxDown(e: PointerEvent) {
  if (e.target === input.value || (e.target as HTMLElement).closest('button')) return
  e.preventDefault()
  input.value?.focus()
}

function onInput(e: Event) {
  const el = e.target as HTMLInputElement
  const clean = el.value.replace(ALLOWED, '')
  if (clean !== el.value) el.value = clean
  draft.value = clean
}
function onBlur(e: FocusEvent) {
  commit()
  emit('blur', e)
}
function onKeydown(e: KeyboardEvent) {
  emit('keydown', e)
  if (e.defaultPrevented || e.isComposing) return
  const keys: Record<string, () => void> = {
    ArrowUp: () => nudge(1),
    ArrowDown: () => nudge(-1),
    PageUp: () => nudge(1, bigStep.value),
    PageDown: () => nudge(-1, bigStep.value),
    Enter: () => commit(),
    Escape: () => (draft.value = null),
  }
  if (Number.isFinite(lo.value)) {
    keys.Home = () => {
      draft.value = null
      set(lo.value)
      roll(input.value, -1)
    }
  }
  if (Number.isFinite(hi.value)) {
    keys.End = () => {
      draft.value = null
      set(hi.value)
      roll(input.value, 1)
    }
  }
  const run = keys[e.key]
  if (!run || props.readonly) return
  // Enter still submits the form; Escape only counts while something was typed
  if (e.key === 'Escape' && draft.value === null) return
  if (e.key !== 'Enter') e.preventDefault()
  run()
}
</script>

<template>
  <div
    class="nmic"
    :class="attrs.class as never"
    :data-size="size"
    :data-invalid="invalid || undefined"
    :data-disabled="disabled || undefined"
    :data-readonly="readonly || undefined"
  >
    <div v-if="label != null || $slots.label" class="nmic__head">
      <label class="nmic__label" :for="inputId"><slot name="label">{{ label }}</slot></label>
      <span v-if="optional" class="nmic__optional">Optional</span>
    </div>
    <!-- A click anywhere on the box – the unit, the padding – puts the caret in the input -->
    <div class="nmic__box" @pointerdown="onBoxDown">
      <span v-if="prefix != null || $slots.prefix" class="nmic__affix" data-side="start"><slot name="prefix">{{ prefix }}</slot></span>
      <input
        v-bind="inputAttrs"
        :id="inputId"
        ref="input"
        class="nmic__input"
        type="text"
        :inputmode="inputMode"
        role="spinbutton"
        autocomplete="off"
        autocorrect="off"
        :spellcheck="false"
        :value="shown"
        :placeholder="placeholder"
        :disabled="disabled"
        :readonly="readonly"
        :form="form"
        :aria-label="(attrs['aria-label'] as string | undefined) ?? fallbackName"
        :aria-valuenow="num ?? undefined"
        :aria-valuemin="Number.isFinite(lo) ? lo : undefined"
        :aria-valuemax="Number.isFinite(hi) ? hi : undefined"
        :aria-valuetext="valueText"
        :aria-invalid="invalid || undefined"
        :aria-describedby="describedBy"
        :style="[{ width: `calc(${Math.max(2, (shown || placeholder || '').length)}ch + 2px)` }, attrs.style as never]"
        @input="onInput"
        @blur="onBlur"
        @keydown="onKeydown"
      >
      <span v-if="unit != null || $slots.unit" class="nmic__affix" data-side="end"><slot name="unit">{{ unit }}</slot></span>
      <span class="nmic__steps">
        <!-- One tab stop per field, as in the spinbutton pattern: the arrow keys step, the buttons are for the pointer -->
        <button
          v-for="dir in ([-1, 1] as const)"
          :key="dir"
          type="button"
          class="nmic__step"
          tabindex="-1"
          :aria-label="dir > 0 ? 'Increase' : 'Decrease'"
          :aria-controls="inputId"
          :aria-disabled="blocked(dir) || undefined"
          :disabled="disabled"
          @pointerdown="onStepDown($event, dir)"
          @pointerup="stop"
          @pointerleave="stop"
          @pointercancel="stop"
          @contextmenu.prevent
          @click="onStepClick($event, dir)"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
            <path :d="dir > 0 ? 'M12 4v16M20 12H4' : 'M20 12H4'" />
          </svg>
        </button>
      </span>
    </div>
    <!-- The plain number goes with the form, not the formatted text -->
    <input v-if="name" type="hidden" :name="name" :form="form" :value="num ?? ''" :disabled="disabled">
    <p
      v-if="hasMessage"
      :id="messageId"
      :key="hasError ? 'error' : 'hint'"
      class="nmic__message"
      dir="auto"
      :aria-live="hasError ? 'polite' : undefined"
    >
      <slot v-if="hasError" name="error">{{ error }}</slot>
      <slot v-else name="hint">{{ hint }}</slot>
    </p>
  </div>
</template>

<style>
/* Colors and motion as variables – override them on .nmic */
.nmic {
  --nmic-title: rgba(0, 0, 0, 0.88);
  --nmic-ink: rgba(0, 0, 0, 0.88);
  --nmic-subtle: rgba(0, 0, 0, 0.45);
  --nmic-faint: rgba(0, 0, 0, 0.3);
  --nmic-icon: rgba(0, 0, 0, 0.447);
  --nmic-surface: #ffffff;
  --nmic-wash: rgba(0, 0, 0, 0.04);
  --nmic-press: rgba(0, 0, 0, 0.07);
  --nmic-readonly: rgba(0, 0, 0, 0.02);
  --nmic-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --nmic-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.13), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 1px 2px 0 rgba(0, 0, 0, 0.06);
  --nmic-shadow-focus: 0 0 0 1px rgba(0, 0, 0, 0.28), 0 1px 2px 0 rgba(0, 0, 0, 0.06);
  --nmic-plain-edge: rgba(0, 0, 0, 0.08);
  --nmic-danger: #c4320a;
  --nmic-danger-edge: color-mix(in srgb, #f04438 55%, transparent);
  --nmic-danger-edge-focus: rgba(229, 72, 77, 0.8);
  --nmic-focus: rgba(0, 96, 226, 0.7);
  --nmic-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --nmic-h: 32px;
  --nmic-px: 10px;
  --nmic-fs: 13px;
  --nmic-radius: 7px;

  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--nmic-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .nmic {
  --nmic-title: rgba(255, 255, 255, 0.92);
  --nmic-ink: rgba(255, 255, 255, 0.9);
  --nmic-subtle: rgba(255, 255, 255, 0.46);
  --nmic-faint: rgba(255, 255, 255, 0.3);
  --nmic-icon: rgba(255, 255, 255, 0.5);
  --nmic-surface: #1c1c1e;
  --nmic-wash: rgba(255, 255, 255, 0.07);
  --nmic-press: rgba(255, 255, 255, 0.11);
  --nmic-readonly: rgba(255, 255, 255, 0.03);
  --nmic-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --nmic-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.2), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --nmic-shadow-focus: 0 0 0 1px rgba(255, 255, 255, 0.3), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --nmic-plain-edge: rgba(255, 255, 255, 0.12);
  --nmic-danger: #ff8a7a;
  --nmic-danger-edge: color-mix(in srgb, #ff6b5f 50%, transparent);
  --nmic-danger-edge-focus: rgba(255, 99, 105, 0.75);
  --nmic-focus: rgba(77, 141, 255, 0.8);
}
.nmic[data-size="sm"] { --nmic-h: 28px; --nmic-px: 8px; --nmic-radius: 6px; }
.nmic[data-size="lg"] { --nmic-h: 36px; --nmic-px: 12px; --nmic-fs: 14px; --nmic-radius: 8px; }
/* Touch screens: a comfortable tap height, and 16px text so iOS doesn't zoom in on focus */
@media (pointer: coarse) {
  .nmic { --nmic-fs: 16px; }
  .nmic[data-size="sm"] { --nmic-h: 36px; }
  .nmic[data-size="md"] { --nmic-h: 40px; }
  .nmic[data-size="lg"] { --nmic-h: 44px; }
}

.nmic__head { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
.nmic__label { min-width: 0; font-weight: 500; color: var(--nmic-title); overflow-wrap: anywhere; cursor: default; }
.nmic__optional { flex: none; font-size: 12px; line-height: 16px; color: var(--nmic-subtle); }

/* The box: a hairline shadow as its edge; hover and focus only make that edge firmer – no ring */
.nmic__box {
  display: flex;
  align-items: center;
  gap: 4px;
  box-sizing: border-box;
  height: var(--nmic-h);
  min-width: 0;
  padding-inline: var(--nmic-px) 4px;
  border-radius: var(--nmic-radius);
  background: var(--nmic-surface);
  box-shadow: var(--nmic-shadow);
  cursor: text;
  transition: box-shadow 140ms ease, background-color 140ms ease;
}
.nmic__box:hover { box-shadow: var(--nmic-shadow-hover); }
.nmic__box:has(.nmic__input:focus) { box-shadow: var(--nmic-shadow-focus); }
.nmic[data-invalid] .nmic__box { box-shadow: 0 0 0 1px var(--nmic-danger-edge), 0 1px 2px 0 rgba(0, 0, 0, 0.05); }
.nmic[data-invalid] .nmic__box:has(.nmic__input:focus) { box-shadow: 0 0 0 1px var(--nmic-danger-edge-focus), 0 1px 2px 0 rgba(0, 0, 0, 0.05); }
.nmic[data-readonly] .nmic__box { background: var(--nmic-readonly); box-shadow: 0 0 0 0.5px var(--nmic-plain-edge); cursor: default; }
.nmic[data-disabled] .nmic__box { background: var(--nmic-readonly); box-shadow: 0 0 0 0.5px var(--nmic-plain-edge); cursor: not-allowed; }
.nmic[data-disabled] { opacity: 0.55; }

/* The value is as wide as its text (set inline), so the unit follows it; it shrinks before the buttons do */
.nmic__input {
  flex: 0 1 auto;
  min-width: 2ch;
  max-width: 100%;
  height: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  outline: 0;
  background: transparent;
  font: inherit;
  font-size: var(--nmic-fs);
  font-variant-numeric: tabular-nums;
  color: var(--nmic-ink);
  text-overflow: ellipsis;
  -webkit-appearance: none;
  appearance: none;
}
.nmic__input::placeholder { color: var(--nmic-faint); opacity: 1; }
.nmic__input:disabled { cursor: not-allowed; }

.nmic__affix {
  display: inline-flex;
  flex: 0 1 auto;
  align-items: center;
  min-width: 0;
  max-width: 40%;
  font-size: var(--nmic-fs);
  color: var(--nmic-subtle);
  white-space: nowrap;
  user-select: none;
  overflow: hidden;
  text-overflow: ellipsis;
}
.nmic__affix[data-side="start"] { margin-inline-end: -2px; }
.nmic__affix > svg, .nmic__affix > .iconify { display: block; width: 16px; height: 16px; flex: none; color: var(--nmic-icon); }

/* − and +: two small ghost buttons at the end */
.nmic__steps { display: flex; flex: none; gap: 2px; margin-inline-start: auto; padding-inline-start: 4px; }
.nmic__step {
  display: grid;
  place-items: center;
  position: relative;
  width: calc(var(--nmic-h) - 8px);
  height: calc(var(--nmic-h) - 8px);
  max-width: 26px;
  max-height: 26px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: calc(var(--nmic-radius) - 3px);
  background: transparent;
  color: var(--nmic-icon);
  cursor: pointer;
  touch-action: manipulation;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 140ms ease, color 140ms ease;
}
.nmic__step:hover:not([aria-disabled]):not(:disabled) { background: var(--nmic-wash); color: var(--nmic-ink); }
.nmic__step:active:not([aria-disabled]):not(:disabled) { background: var(--nmic-press); }
.nmic__step:focus-visible { outline: 2px solid var(--nmic-focus); outline-offset: -2px; }
.nmic__step[aria-disabled], .nmic__step:disabled { opacity: 0.35; cursor: default; }
.nmic__step svg { display: block; transition: transform 120ms var(--nmic-ease); }
.nmic__step:active:not([aria-disabled]):not(:disabled) svg { transform: scale(0.86); }
.nmic[data-readonly] .nmic__steps { display: none; }
@media (pointer: coarse) {
  .nmic__step { width: 32px; height: 32px; max-width: none; max-height: none; }
  .nmic__step::before { content: ""; position: absolute; inset: -4px 0; }
}

/* Under the field: the hint, or the error in its place */
.nmic__message {
  margin: 0;
  font-size: 12px;
  line-height: 16px;
  color: var(--nmic-subtle);
  overflow-wrap: anywhere;
  animation: nmic-message 260ms var(--nmic-ease);
}
.nmic[data-invalid] .nmic__message { color: var(--nmic-danger); }
@keyframes nmic-message {
  from { opacity: 0; transform: translateY(-3px); filter: blur(2px); }
}
@media (prefers-reduced-motion: reduce) {
  .nmic *, .nmic__box { animation-duration: 1ms !important; transition-duration: 1ms !important; }
}
</style>
