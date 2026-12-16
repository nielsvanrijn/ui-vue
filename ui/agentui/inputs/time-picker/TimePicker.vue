<script lang="ts">
export interface TimePickerProps {
  /** The chosen time as "HH:mm" (24 h), for v-model; null shows the placeholder */
  modelValue?: string | null
  /** Starting time when the picker keeps its own value */
  defaultValue?: string | null
  /** Minutes between the times in the list – typing can still set any minute */
  step?: number
  /** The earliest time, "HH:mm" – the list starts here */
  min?: string
  /** The latest time, "HH:mm" */
  max?: string
  /** 12 (9:30 PM) or 24 (21:30) hours – defaults to the locale's */
  hourCycle?: 12 | 24
  /** BCP 47 locale for how times are written – defaults to the browser's */
  locale?: string
  /** Shown while nothing is chosen – defaults to an example time in the right format */
  placeholder?: string
  /** Shown above the field and tied to it */
  label?: string
  /** A quiet line under the field – the error takes its place while there is one */
  hint?: string
  /** Marks the field invalid and shows this under it, in place of the hint */
  error?: string | boolean
  /** "Optional" next to the label */
  optional?: boolean
  /** sm 28 · md 32 · lg 36 high */
  size?: 'sm' | 'md' | 'lg'
  disabled?: boolean
  /** Sends "HH:mm" with a form, through a hidden input */
  name?: string
  required?: boolean
  id?: string
  ariaLabel?: string
}

const SIZES = ['sm', 'md', 'lg']
const shows = (v: unknown): v is string => typeof v === 'string' && v !== ''
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { DAY, fromValue, latinDigits, norm, parseTime, place, safeLocale, timeFormat, toValue } from './time'

const props = withDefaults(defineProps<TimePickerProps>(), {
  modelValue: undefined,
  defaultValue: null,
  step: 15,
  optional: false,
  size: 'md',
  disabled: false,
})
const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>()

const autoId = useId()
const inputId = computed(() => props.id ?? `${autoId}-input`)
const listId = `${autoId}-list`
const labelId = `${autoId}-label`
const messageId = `${autoId}-message`
const optionId = (i: number) => `${autoId}-option-${i}`

const fmt = computed(() => timeFormat(safeLocale(props.locale), props.hourCycle))
const format = (t: number) => fmt.value.format(t)

const stepMin = computed(() => (Number.isFinite(props.step) ? Math.min(DAY, Math.max(1, Math.round(props.step))) : 15))
const minT = computed(() => fromValue(props.min) ?? 0)
const maxT = computed(() => {
  const raw = fromValue(props.max)
  return raw != null && raw >= minT.value ? raw : DAY - 1
})
const times = computed(() => {
  const out: number[] = []
  for (let t = minT.value; t <= maxT.value; t += stepMin.value) out.push(t)
  return out
})

const own = ref<number | null>(fromValue(props.defaultValue))
const value = computed(() => (props.modelValue !== undefined ? fromValue(props.modelValue) : own.value))
const shown = computed(() => (value.value != null ? format(value.value) : ''))

const text = ref(shown.value)
const editing = ref(false)
const open = ref(false)
const active = ref(-1)
const glow = ref<{ top: number, height: number } | null>(null)
let navigated = false
let center = false

const input = ref<HTMLInputElement>()
const box = ref<HTMLDivElement>()
const list = ref<HTMLDivElement>()
defineExpose({ input })

// While not typing, the field shows the chosen time in the locale's format
const fieldText = computed(() => (editing.value ? text.value : shown.value))
const invalid = computed(() => Boolean(props.error))
const errorShown = computed(() => shows(props.error))
const message = computed(() => (errorShown.value ? (props.error as string) : shows(props.hint) ? props.hint : null))
const scale = computed(() => (SIZES.includes(props.size) ? props.size : 'md'))
const ph = computed(() => props.placeholder ?? format(9 * 60))

/** The list row closest to a time (the first one at or after it, else the last) */
function nearest(t: number) {
  const i = times.value.findIndex(x => x >= t)
  return i < 0 ? times.value.length - 1 : i
}
function now() {
  const d = new Date()
  return d.getHours() * 60 + d.getMinutes()
}

function show(at?: number) {
  if (props.disabled || !times.value.length) return
  const exact = value.value != null ? times.value.indexOf(value.value) : -1
  active.value = at ?? (exact >= 0 ? exact : nearest(value.value ?? now()))
  navigated = false
  center = true
  open.value = true
}
function hide() {
  open.value = false
  glow.value = null
}
function commit(t: number | null) {
  const prev = value.value
  if (props.modelValue === undefined) own.value = t
  if (t !== prev) emit('update:modelValue', t == null ? null : toValue(t))
  editing.value = false
}
function pick(i: number) {
  const t = times.value[i]
  if (t == null) return
  commit(t)
  hide()
}
/** The typed text: a time inside min / max is kept, an empty field clears, anything else puts the last time back */
function settle() {
  if (!editing.value) return
  const raw = text.value.trim()
  const t = raw ? parseTime(text.value, fmt.value.am, fmt.value.pm) : null
  if (!raw) commit(null)
  else if (t != null && t >= minT.value && t <= maxT.value) commit(t)
  else editing.value = false
}

function onInput(e: Event) {
  const next = (e.target as HTMLInputElement).value
  text.value = next
  editing.value = true
  navigated = false
  if (!times.value.length) return
  // The list follows what is typed: the time it reads as, or the first row that starts with it
  const t = next.trim() ? parseTime(next, fmt.value.am, fmt.value.pm) : null
  const q = norm(latinDigits(next))
  const hit = t != null ? nearest(t) : q ? times.value.findIndex(x => norm(latinDigits(format(x))).startsWith(q)) : -1
  if (!open.value) {
    center = true
    open.value = true
  }
  if (hit >= 0) active.value = hit
}

// Into the top layer, under the field (or above it when there is more room there); it follows on scroll
function update(e?: Event) {
  const el = list.value
  if (!el) return
  // The list's own scrolling doesn't move it
  if (e?.type === 'scroll' && e.target instanceof Node && el.contains(e.target)) return
  if (box.value) place(el, box.value)
}
// A press anywhere else closes it; what was typed is settled when the field loses the focus
function outside(e: PointerEvent) {
  const target = e.target as Node
  if (box.value?.contains(target) || list.value?.contains(target)) return
  hide()
}
function unlisten() {
  window.removeEventListener('resize', update)
  window.removeEventListener('scroll', update, true)
  document.removeEventListener('pointerdown', outside, true)
}
watch(open, async (o) => {
  unlisten()
  if (!o) return
  await nextTick()
  const el = list.value
  if (!el) return
  if ('showPopover' in el && !el.matches(':popover-open')) el.showPopover()
  update()
  window.addEventListener('resize', update)
  window.addEventListener('scroll', update, true)
  document.addEventListener('pointerdown', outside, true)
  center = true
  follow()
})
onBeforeUnmount(unlisten)

// The highlight glides to the active time; the list keeps it in view (centred when it opens)
function follow() {
  if (!open.value || active.value < 0) return
  const el = list.value
  const row = el?.querySelector<HTMLElement>(`[data-index="${active.value}"]`)
  // Until the popover is shown the rows have no layout; measuring then would make the highlight slide in from the top
  if (!el || !row || !row.offsetHeight) return
  glow.value = { top: row.offsetTop, height: row.offsetHeight }
  if (center) {
    el.scrollTop = row.offsetTop - (el.clientHeight - row.offsetHeight) / 2
    center = false
  }
  else row.scrollIntoView({ block: 'nearest' })
}
watch(active, follow, { flush: 'post' })

function move(by: number) {
  if (!open.value) return show()
  navigated = true
  active.value = Math.min(times.value.length - 1, Math.max(0, (active.value < 0 ? 0 : active.value) + by))
}

function onKeydown(e: KeyboardEvent) {
  if (props.disabled) return
  const page = Math.max(1, Math.round(60 / stepMin.value))
  switch (e.key) {
    case 'ArrowDown':
      e.preventDefault()
      if (e.altKey && !open.value) show()
      else move(1)
      break
    case 'ArrowUp':
      e.preventDefault()
      move(-1)
      break
    case 'PageDown':
      if (!open.value) return
      e.preventDefault()
      move(page)
      break
    case 'PageUp':
      if (!open.value) return
      e.preventDefault()
      move(-page)
      break
    case 'Enter':
      if (open.value && navigated && active.value >= 0) {
        e.preventDefault()
        pick(active.value)
      }
      else if (editing.value || open.value) {
        e.preventDefault()
        settle()
        hide()
      }
      break
    case 'Escape':
      if (open.value) {
        e.preventDefault()
        e.stopPropagation()
        hide()
      }
      else if (editing.value) {
        e.preventDefault()
        editing.value = false
      }
      break
    case 'Tab':
      hide()
      break
  }
}

function onBlur() {
  settle()
  hide()
}
/** Focus from a click beside the text, with the caret after it */
function focusField() {
  const el = input.value
  if (!el || document.activeElement === el) return
  el.focus()
  el.setSelectionRange(el.value.length, el.value.length)
}
function toggle() {
  focusField()
  if (open.value) hide()
  else show()
}
function hover(i: number) {
  navigated = true
  if (i !== active.value) active.value = i
}
</script>

<template>
  <div
    class="tpkc"
    :data-size="scale"
    :data-open="open || undefined"
    :data-invalid="invalid || undefined"
    :data-disabled="disabled || undefined"
  >
    <div v-if="label != null" class="tpkc__head">
      <label :id="labelId" class="tpkc__label" :for="inputId">{{ label }}</label>
      <span v-if="optional" class="tpkc__optional">Optional</span>
    </div>
    <div ref="box" class="tpkc__box" @click="focusField">
      <span class="tpkc__icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 8V12L14 14" />
        </svg>
      </span>
      <input
        :id="inputId"
        ref="input"
        class="tpkc__input"
        type="text"
        role="combobox"
        inputmode="text"
        autocomplete="off"
        autocorrect="off"
        :spellcheck="false"
        aria-autocomplete="list"
        :aria-expanded="open"
        :aria-controls="listId"
        :aria-activedescendant="open && active >= 0 ? optionId(active) : undefined"
        :aria-label="ariaLabel"
        :aria-describedby="message ? messageId : undefined"
        :aria-invalid="invalid || undefined"
        :aria-required="required || undefined"
        :placeholder="ph"
        :disabled="disabled"
        :value="fieldText"
        @input="onInput"
        @keydown="onKeydown"
        @pointerdown="!open && show()"
        @blur="onBlur"
      >
      <button
        type="button"
        class="tpkc__toggle"
        tabindex="-1"
        :aria-label="open ? 'Hide times' : 'Show times'"
        :disabled="disabled"
        @pointerdown.prevent
        @click.stop="toggle"
      >
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M18 9C18 9 13.58 15 12 15C10.42 15 6 9 6 9" />
        </svg>
      </button>
    </div>
    <input v-if="name" type="hidden" :name="name" :value="value != null ? toValue(value) : ''">
    <div
      v-if="open"
      :id="listId"
      ref="list"
      class="tpkc__list"
      role="listbox"
      :aria-labelledby="label != null ? labelId : undefined"
      :aria-label="label == null ? ariaLabel ?? 'Times' : undefined"
      popover="manual"
    >
      <span v-if="glow" class="tpkc__glow" aria-hidden="true" :style="{ transform: `translateY(${glow.top}px)`, height: `${glow.height}px` }" />
      <div
        v-for="(t, i) in times"
        :id="optionId(i)"
        :key="t"
        class="tpkc__option"
        role="option"
        :data-index="i"
        :aria-selected="t === value"
        :data-active="i === active || undefined"
        @pointermove="hover(i)"
        @pointerdown.prevent
        @click="pick(i)"
      >
        <span class="tpkc__time">{{ format(t) }}</span>
        <span class="tpkc__check" aria-hidden="true">
          <svg v-if="t === value" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path class="tpkc__tick" d="M5 14L8.5 17.5L19 6.5" pathLength="1" />
          </svg>
        </span>
      </div>
    </div>
    <p
      v-if="message"
      :id="messageId"
      :key="errorShown ? 'error' : 'hint'"
      class="tpkc__message"
      :aria-live="errorShown ? 'polite' : undefined"
    >
      {{ message }}
    </p>
  </div>
</template>

<style>
/* Colors and motion as variables – override them on .tpkc; the list lives in the top layer, so it reads them from the field */
.tpkc {
  --tpkc-title: rgba(0, 0, 0, 0.88);
  --tpkc-ink: rgba(0, 0, 0, 0.88);
  --tpkc-subtle: rgba(0, 0, 0, 0.45);
  --tpkc-faint: rgba(0, 0, 0, 0.3);
  --tpkc-icon: rgba(0, 0, 0, 0.447);
  --tpkc-surface: #ffffff;
  --tpkc-menu: #ffffff;
  --tpkc-glow: rgba(0, 0, 0, 0.045);
  --tpkc-readonly: rgba(0, 0, 0, 0.02);
  --tpkc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --tpkc-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.13), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 1px 2px 0 rgba(0, 0, 0, 0.06);
  --tpkc-edge-focus: 0 0 0 1px rgba(0, 0, 0, 0.28), 0 1px 2px 0 rgba(0, 0, 0, 0.06);
  --tpkc-shadow-menu: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 8px 24px -6px rgba(0, 0, 0, 0.14), 0 2px 6px -2px rgba(0, 0, 0, 0.06);
  --tpkc-plain-edge: rgba(0, 0, 0, 0.06);
  --tpkc-danger: #c4320a;
  --tpkc-danger-edge: color-mix(in srgb, #f04438 55%, transparent);
  --tpkc-focus: rgba(0, 96, 226, 0.7);
  --tpkc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --tpkc-h: 32px;
  --tpkc-px: 10px;
  --tpkc-fs: 13px;
  --tpkc-radius: 7px;

  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--tpkc-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .tpkc {
  --tpkc-title: rgba(255, 255, 255, 0.92);
  --tpkc-ink: rgba(255, 255, 255, 0.9);
  --tpkc-subtle: rgba(255, 255, 255, 0.46);
  --tpkc-faint: rgba(255, 255, 255, 0.3);
  --tpkc-icon: rgba(255, 255, 255, 0.5);
  --tpkc-surface: #1c1c1e;
  --tpkc-menu: #1f1f22;
  --tpkc-glow: rgba(255, 255, 255, 0.07);
  --tpkc-readonly: rgba(255, 255, 255, 0.03);
  --tpkc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --tpkc-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.2), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --tpkc-edge-focus: 0 0 0 1px rgba(255, 255, 255, 0.3), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --tpkc-shadow-menu: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 12px 32px -8px rgba(0, 0, 0, 0.6);
  --tpkc-plain-edge: rgba(255, 255, 255, 0.12);
  --tpkc-danger: #ff8a7a;
  --tpkc-danger-edge: color-mix(in srgb, #ff6b5f 50%, transparent);
  --tpkc-focus: rgba(77, 141, 255, 0.8);
  color-scheme: dark;
}
.tpkc[data-size="sm"] { --tpkc-h: 28px; --tpkc-px: 8px; --tpkc-radius: 6px; }
.tpkc[data-size="lg"] { --tpkc-h: 36px; --tpkc-px: 12px; --tpkc-fs: 14px; --tpkc-radius: 8px; }
@media (pointer: coarse) {
  .tpkc { --tpkc-fs: 16px; }
  .tpkc[data-size="sm"] { --tpkc-h: 34px; }
  .tpkc[data-size="md"] { --tpkc-h: 38px; }
  .tpkc[data-size="lg"] { --tpkc-h: 40px; }
}
.tpkc *, .tpkc *::before, .tpkc *::after { box-sizing: border-box; }

.tpkc__head { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
.tpkc__label { min-width: 0; font-weight: 500; color: var(--tpkc-title); overflow-wrap: anywhere; cursor: default; }
.tpkc__optional { flex: none; font-size: 12px; line-height: 16px; color: var(--tpkc-subtle); }

/* The field: white, a hairline edge that firms up on hover and while typing – no ring on a text field */
.tpkc__box {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: var(--tpkc-h);
  min-width: 0;
  padding: 0 calc(var(--tpkc-px) - 6px) 0 var(--tpkc-px);
  border-radius: var(--tpkc-radius);
  background: var(--tpkc-surface);
  box-shadow: var(--tpkc-shadow);
  cursor: text;
  transition: box-shadow 140ms ease, background-color 140ms ease;
}
.tpkc__box:hover { box-shadow: var(--tpkc-shadow-hover); }
.tpkc__box:focus-within, .tpkc[data-open] .tpkc__box { box-shadow: var(--tpkc-edge-focus); }
.tpkc[data-invalid] .tpkc__box { box-shadow: 0 0 0 1px var(--tpkc-danger-edge), 0 1px 2px 0 rgba(0, 0, 0, 0.05); }
.tpkc[data-disabled] .tpkc__box { background: var(--tpkc-readonly); box-shadow: 0 0 0 0.5px var(--tpkc-plain-edge); cursor: not-allowed; }
.tpkc[data-disabled] { opacity: 0.55; }
.tpkc__icon { display: grid; flex: none; place-items: center; width: 16px; height: 16px; color: var(--tpkc-icon); }
.tpkc__icon svg { display: block; }
.tpkc__input {
  flex: 1;
  width: 100%;
  min-width: 0;
  height: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  outline: none;
  background: none;
  font: inherit;
  font-size: var(--tpkc-fs);
  font-variant-numeric: tabular-nums;
  color: var(--tpkc-ink);
  text-overflow: ellipsis;
}
.tpkc__input::placeholder { color: var(--tpkc-faint); opacity: 1; }
.tpkc__input:disabled { cursor: not-allowed; }
.tpkc__toggle {
  display: grid;
  flex: none;
  place-items: center;
  width: 24px;
  height: 24px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 5px;
  background: none;
  color: var(--tpkc-icon);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 120ms ease, color 120ms ease;
}
.tpkc__toggle svg { display: block; transition: transform 240ms var(--tpkc-ease); }
.tpkc__toggle:hover:not(:disabled) { background: var(--tpkc-glow); color: var(--tpkc-ink); }
.tpkc__toggle:focus-visible { outline: 2px solid var(--tpkc-focus); outline-offset: -2px; }
.tpkc__toggle:disabled { cursor: not-allowed; }
.tpkc[data-open] .tpkc__toggle svg { transform: rotate(180deg); }

/* The list: a white card in the top layer, at the field's edge */
.tpkc__list {
  position: fixed;
  inset: auto;
  z-index: 1000;
  margin: 0;
  padding: 4px;
  border: 0;
  border-radius: 10px;
  background: var(--tpkc-menu);
  box-shadow: var(--tpkc-shadow-menu);
  color: var(--tpkc-ink);
  font: inherit;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  transform-origin: top center;
  animation: tpkc-in 200ms var(--tpkc-ease) both;
}
.tpkc__list[data-up] { transform-origin: bottom center; animation-name: tpkc-in-up; }
.tpkc__list::backdrop { display: none; }

/* One soft highlight that glides between the rows */
.tpkc__glow {
  position: absolute;
  top: 0;
  left: 4px;
  right: 4px;
  border-radius: 6px;
  background: var(--tpkc-glow);
  pointer-events: none;
  transition: transform 160ms var(--tpkc-ease), height 160ms var(--tpkc-ease);
}
.tpkc__option {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 13px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
}
.tpkc__time { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.tpkc__option[aria-selected="true"] .tpkc__time { font-weight: 500; }
.tpkc__check { display: grid; flex: none; place-items: center; width: 16px; height: 16px; color: var(--tpkc-ink); }
.tpkc__check svg { display: block; }
.tpkc__tick { stroke-dasharray: 1; animation: tpkc-draw 280ms 40ms var(--tpkc-ease) both; }
@media (pointer: coarse) {
  .tpkc__option { height: 40px; font-size: 15px; }
  .tpkc__toggle { width: 32px; height: 32px; }
}

.tpkc__message { margin: 0; font-size: 12px; line-height: 16px; color: var(--tpkc-subtle); overflow-wrap: anywhere; animation: tpkc-message 260ms var(--tpkc-ease); }
.tpkc[data-invalid] .tpkc__message { color: var(--tpkc-danger); }

@keyframes tpkc-in { from { opacity: 0; transform: translateY(-4px) scale(0.98); } }
@keyframes tpkc-in-up { from { opacity: 0; transform: translateY(4px) scale(0.98); } }
@keyframes tpkc-draw {
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
}
@keyframes tpkc-message { from { opacity: 0; transform: translateY(-3px); filter: blur(2px); } }

@media (prefers-reduced-motion: reduce) {
  .tpkc *, .tpkc *::before, .tpkc *::after { animation-duration: 1ms !important; transition-duration: 1ms !important; }
}
</style>
