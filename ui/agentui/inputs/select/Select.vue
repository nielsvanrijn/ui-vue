<script lang="ts">
export interface SelectOption {
  value: string
  label: string
  /** A quiet second line under the label */
  description?: string
  /** Iconify name for a 16px icon before the label; the `icon` slot overrides it */
  icon?: string
  disabled?: boolean
}

const SIZES = ['sm', 'md', 'lg']
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'

export interface SelectProps {
  options: SelectOption[]
  /** The chosen value, for v-model */
  modelValue?: string | null
  defaultValue?: string | null
  /** Shown while nothing is chosen */
  placeholder?: string
  /** Shown above the field and tied to it */
  label?: string
  /** A quiet line under the field – the error takes its place while there is one */
  hint?: string
  /** Marks the field invalid and shows this under it, in place of the hint */
  error?: string
  /** "Optional" next to the label */
  optional?: boolean
  /** sm 28 · md 32 · lg 36 high */
  size?: 'sm' | 'md' | 'lg'
  disabled?: boolean
  /** Sends the value with a form, through a hidden input */
  name?: string
  required?: boolean
  id?: string
  ariaLabel?: string
}

const props = withDefaults(defineProps<SelectProps>(), {
  modelValue: undefined,
  defaultValue: null,
  placeholder: 'Choose…',
  optional: false,
  size: 'md',
  disabled: false,
})
const emit = defineEmits<{ 'update:modelValue': [value: string], 'change': [value: string, option: SelectOption] }>()
defineSlots<{ icon?: (p: { option: SelectOption }) => unknown }>()

const autoId = useId()
const triggerId = computed(() => props.id ?? `${autoId}-trigger`)
const listId = `${autoId}-list`
const labelId = `${autoId}-label`
const messageId = `${autoId}-message`
const optionId = (i: number) => `${autoId}-option-${i}`

const own = ref<string | null>(props.defaultValue)
const value = computed(() => (props.modelValue !== undefined ? props.modelValue : own.value))
const chosen = computed(() => props.options.find(o => o.value === value.value) ?? null)

const open = ref(false)
const active = ref(-1)
const place = ref<{ top: number, left: number, width: number, maxHeight: number, up: boolean } | null>(null)
const glow = ref<{ top: number, height: number } | null>(null)

const trigger = ref<HTMLButtonElement>()
const list = ref<HTMLDivElement>()
const typed = { text: '', at: 0 }

const invalid = computed(() => !!props.error)
const message = computed(() => props.error || props.hint || null)
const scale = computed(() => (SIZES.includes(props.size) ? props.size : 'md'))
const enabled = (i: number) => i >= 0 && i < props.options.length && !props.options[i]!.disabled

const first = () => props.options.findIndex(o => !o.disabled)
function last() {
  for (let i = props.options.length - 1; i >= 0; i--) if (!props.options[i]!.disabled) return i
  return -1
}
function step(from: number, dir: 1 | -1) {
  for (let i = from + dir; i >= 0 && i < props.options.length; i += dir) if (!props.options[i]!.disabled) return i
  return from
}

function show(at?: number) {
  if (props.disabled || !props.options.length) return
  const chosenAt = props.options.findIndex(o => o.value === value.value)
  active.value = at ?? (enabled(chosenAt) ? chosenAt : first())
  open.value = true
}
function hide(focusBack = true) {
  open.value = false
  glow.value = null
  place.value = null
  if (focusBack) trigger.value?.focus({ preventScroll: true })
}
function pick(i: number) {
  if (!enabled(i)) return
  const o = props.options[i]!
  const changed = o.value !== value.value
  if (props.modelValue === undefined) own.value = o.value
  if (changed) {
    emit('update:modelValue', o.value)
    emit('change', o.value, o)
  }
  hide()
}

// Under the field, or above it when there is more room there; as wide as the field
function measure() {
  const t = trigger.value
  if (!t) return
  const r = t.getBoundingClientRect()
  const gap = 4
  const edge = 8
  const below = window.innerHeight - r.bottom - gap - edge
  const above = r.top - gap - edge
  const want = Math.min(list.value?.scrollHeight ?? 280, 288)
  const up = below < Math.min(want, 160) && above > below
  const width = Math.max(r.width, 180)
  const left = Math.min(Math.max(edge, r.left), window.innerWidth - width - edge)
  place.value = { top: up ? r.top - gap : r.bottom + gap, left, width, maxHeight: Math.max(120, Math.min(288, up ? above : below)), up }
}
const listStyle = computed(() => {
  const p = place.value
  if (!p) return undefined
  return {
    top: p.up ? undefined : `${p.top}px`,
    bottom: p.up ? `${window.innerHeight - p.top}px` : undefined,
    left: `${p.left}px`,
    width: `${p.width}px`,
    maxHeight: `${p.maxHeight}px`,
  }
})

const update = () => measure()
// A press anywhere else closes it, without taking the focus back
function outside(e: PointerEvent) {
  const target = e.target as Node
  if (trigger.value?.contains(target) || list.value?.contains(target)) return
  hide(false)
}
function detach() {
  window.removeEventListener('resize', update)
  window.removeEventListener('scroll', update, true)
  document.removeEventListener('pointerdown', outside, true)
}
watch(open, async (isOpen) => {
  if (!isOpen) {
    detach()
    return
  }
  await nextTick()
  const el = list.value
  // The top layer, so no overflow cuts it and no z-index fights it
  if (el && 'showPopover' in el && !el.matches(':popover-open')) el.showPopover()
  measure()
  window.addEventListener('resize', update)
  window.addEventListener('scroll', update, true)
  document.addEventListener('pointerdown', outside, true)
})
onBeforeUnmount(detach)

// The highlight glides to the active option, and the list scrolls it into view
watch([active, open, place], async () => {
  if (!open.value || active.value < 0) return
  await nextTick()
  const row = list.value?.querySelector<HTMLElement>(`[data-index="${active.value}"]`)
  // Before the popover shows, rows measure 0 – a glow placed then would grow in
  if (!row || !row.offsetHeight) return
  glow.value = { top: row.offsetTop, height: row.offsetHeight }
  row.scrollIntoView({ block: 'nearest' })
})

// Typing letters jumps to the next option that starts with them, like a native select
function typeahead(key: string) {
  const now = Date.now()
  typed.text = now - typed.at > 700 ? key : typed.text + key
  typed.at = now
  const q = typed.text.toLowerCase()
  const n = props.options.length
  const start = open.value ? active.value : props.options.findIndex(o => o.value === value.value)
  const order = [...props.options.keys()].map(k => (k + start + (q.length === 1 ? 1 : 0) + n) % n)
  const hit = order.find(i => enabled(i) && props.options[i]!.label.toLowerCase().startsWith(q))
  if (hit === undefined) return
  if (open.value) active.value = hit
  else pick(hit)
}

function onKeydown(e: KeyboardEvent) {
  if (props.disabled) return
  const printable = e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey
  if (!open.value) {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault()
      show()
    }
    else if (printable) {
      typeahead(e.key)
    }
    return
  }
  switch (e.key) {
    case 'ArrowDown':
      e.preventDefault()
      active.value = step(active.value, 1)
      break
    case 'ArrowUp':
      e.preventDefault()
      active.value = step(active.value, -1)
      break
    case 'Home':
    case 'PageUp':
      e.preventDefault()
      active.value = first()
      break
    case 'End':
    case 'PageDown':
      e.preventDefault()
      active.value = last()
      break
    case 'Enter':
    case ' ':
      e.preventDefault()
      if (e.key === ' ' && Date.now() - typed.at < 700) typeahead(' ')
      else pick(active.value)
      break
    case 'Escape':
      e.preventDefault()
      hide()
      break
    case 'Tab':
      hide(false)
      break
    default:
      if (printable) typeahead(e.key)
  }
}

function hover(i: number) {
  if (!props.options[i]!.disabled && i !== active.value) active.value = i
}

defineExpose({ trigger })
</script>

<template>
  <div
    class="selc"
    :data-size="scale"
    :data-open="open || undefined"
    :data-invalid="invalid || undefined"
    :data-disabled="disabled || undefined"
  >
    <div v-if="label != null" class="selc-head">
      <label :id="labelId" class="selc-label" :for="triggerId">{{ label }}</label>
      <span v-if="optional" class="selc-optional">Optional</span>
    </div>
    <button
      :id="triggerId"
      ref="trigger"
      type="button"
      class="selc-trigger"
      role="combobox"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="listId"
      :aria-activedescendant="open && active >= 0 ? optionId(active) : undefined"
      :aria-label="ariaLabel"
      :aria-labelledby="ariaLabel ? undefined : label != null ? `${labelId} ${triggerId}` : undefined"
      :aria-describedby="message ? messageId : undefined"
      :aria-invalid="invalid || undefined"
      :aria-required="required || undefined"
      :disabled="disabled"
      @click="open ? hide() : show()"
      @keydown="onKeydown"
    >
      <span v-if="chosen && (chosen.icon || $slots.icon)" class="selc-icon" aria-hidden="true">
        <slot name="icon" :option="chosen"><UIcon :name="chosen.icon!" class="selc-glyph" /></slot>
      </span>
      <span class="selc-value" :data-empty="chosen ? undefined : ''" :title="chosen?.label">{{ chosen ? chosen.label : placeholder }}</span>
      <span class="selc-chevron" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m7 10 5 5 5-5" /></svg>
      </span>
    </button>
    <input v-if="name" type="hidden" :name="name" :value="value ?? ''">
    <div
      v-if="open"
      :id="listId"
      ref="list"
      class="selc-list"
      role="listbox"
      :aria-labelledby="label != null ? labelId : undefined"
      :aria-label="label == null ? ariaLabel ?? placeholder : undefined"
      popover="manual"
      :data-up="place?.up || undefined"
      :style="listStyle"
      @pointerleave="active = -1"
    >
      <span v-if="glow" class="selc-glow" aria-hidden="true" :style="{ transform: `translateY(${glow.top}px)`, height: `${glow.height}px` }" />
      <div
        v-for="(o, i) in options"
        :id="optionId(i)"
        :key="o.value"
        class="selc-option"
        role="option"
        :data-index="i"
        :aria-selected="o.value === value"
        :aria-disabled="o.disabled || undefined"
        :data-active="i === active || undefined"
        @pointermove="hover(i)"
        @pointerdown.prevent
        @click="pick(i)"
      >
        <span v-if="o.icon || $slots.icon" class="selc-icon" aria-hidden="true">
          <slot name="icon" :option="o"><UIcon v-if="o.icon" :name="o.icon" class="selc-glyph" /></slot>
        </span>
        <span class="selc-text">
          <span class="selc-option-label">{{ o.label }}</span>
          <span v-if="o.description" class="selc-option-hint">{{ o.description }}</span>
        </span>
        <span class="selc-check" aria-hidden="true">
          <svg v-if="o.value === value" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path class="selc-tick" d="M5 12.5 9.5 17 19 7" pathLength="1" /></svg>
        </span>
      </div>
    </div>
    <p v-if="message" :id="messageId" :key="error ? 'error' : 'hint'" class="selc-message" :aria-live="error ? 'polite' : undefined">
      {{ message }}
    </p>
  </div>
</template>

<style>
.selc {
  --selc-title: rgba(0, 0, 0, 0.88);
  --selc-ink: rgba(0, 0, 0, 0.88);
  --selc-subtle: rgba(0, 0, 0, 0.45);
  --selc-faint: rgba(0, 0, 0, 0.3);
  --selc-icon-color: rgba(0, 0, 0, 0.447);
  --selc-surface: #fff;
  --selc-menu: #fff;
  --selc-glow: rgba(0, 0, 0, 0.045);
  --selc-readonly: rgba(0, 0, 0, 0.02);
  --selc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --selc-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.13), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 1px 2px 0 rgba(0, 0, 0, 0.06);
  --selc-shadow-open: 0 0 0 1px rgba(0, 0, 0, 0.28), 0 1px 2px 0 rgba(0, 0, 0, 0.06);
  --selc-shadow-menu: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 8px 24px -6px rgba(0, 0, 0, 0.14), 0 2px 6px -2px rgba(0, 0, 0, 0.06);
  --selc-danger: #c4320a;
  --selc-danger-edge: color-mix(in srgb, #f04438 55%, transparent);
  --selc-focus: rgba(0, 96, 226, 0.7);
  --selc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --selc-h: 32px;
  --selc-px: 10px;
  --selc-fs: 13px;
  --selc-radius: 7px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--selc-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .selc {
  --selc-title: rgba(255, 255, 255, 0.92);
  --selc-ink: rgba(255, 255, 255, 0.9);
  --selc-subtle: rgba(255, 255, 255, 0.46);
  --selc-faint: rgba(255, 255, 255, 0.3);
  --selc-icon-color: rgba(255, 255, 255, 0.5);
  --selc-surface: #1c1c1e;
  --selc-menu: #1f1f22;
  --selc-glow: rgba(255, 255, 255, 0.07);
  --selc-readonly: rgba(255, 255, 255, 0.03);
  --selc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --selc-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.2), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --selc-shadow-open: 0 0 0 1px rgba(255, 255, 255, 0.3), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --selc-shadow-menu: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 12px 32px -8px rgba(0, 0, 0, 0.6);
  --selc-danger: #ff8a7a;
  --selc-danger-edge: color-mix(in srgb, #ff6b5f 50%, transparent);
  --selc-focus: rgba(77, 141, 255, 0.8);
}
.selc[data-size="sm"] { --selc-h: 28px; --selc-px: 8px; --selc-radius: 6px; }
.selc[data-size="lg"] { --selc-h: 36px; --selc-px: 12px; --selc-fs: 14px; --selc-radius: 8px; }
/* Touch screens: a comfortable tap height and 16px text */
@media (pointer: coarse) {
  .selc { --selc-fs: 16px; }
  .selc[data-size="sm"] { --selc-h: 34px; }
  .selc[data-size="md"] { --selc-h: 38px; }
  .selc[data-size="lg"] { --selc-h: 40px; }
}

.selc-head { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
.selc-label { min-width: 0; font-weight: 500; color: var(--selc-title); overflow-wrap: anywhere; cursor: default; }
.selc-optional { flex: none; font-size: 12px; line-height: 16px; color: var(--selc-subtle); }

/* The Text Field's look: a hairline edge that firms up on hover and while open */
.selc-trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  box-sizing: border-box;
  width: 100%;
  height: var(--selc-h);
  min-width: 0;
  margin: 0;
  padding: 0 calc(var(--selc-px) - 2px) 0 var(--selc-px);
  border: 0;
  border-radius: var(--selc-radius);
  background: var(--selc-surface);
  box-shadow: var(--selc-shadow);
  font: inherit;
  font-size: var(--selc-fs);
  color: var(--selc-ink);
  text-align: start;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: box-shadow 140ms ease, background-color 140ms ease;
}
.selc-trigger:hover { box-shadow: var(--selc-shadow-hover); }
.selc[data-open] .selc-trigger { box-shadow: var(--selc-shadow-open); }
.selc-trigger:focus-visible { outline: 2px solid var(--selc-focus); outline-offset: 2px; }
.selc[data-invalid] .selc-trigger { box-shadow: 0 0 0 1px var(--selc-danger-edge), 0 1px 2px 0 rgba(0, 0, 0, 0.05); }
.selc-trigger:disabled { background: var(--selc-readonly); box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06); cursor: not-allowed; }
.selc[data-disabled] { opacity: 0.55; }

.selc-value { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.selc-value[data-empty] { color: var(--selc-faint); }
.selc-icon { display: grid; flex: none; place-items: center; width: 16px; height: 16px; color: var(--selc-icon-color); }
.selc-icon > * { display: block; width: 16px; height: 16px; }
/* Lucide draws larger than the original's icons: 14px matches their size, 1.8 their 1.6 stroke at 16px */
.selc-icon > .selc-glyph { width: 14px; height: 14px; --icon-stroke: 1.8; }
.selc-chevron { display: grid; flex: none; place-items: center; width: 16px; height: 16px; color: var(--selc-icon-color); transition: transform 240ms var(--selc-ease); }
.selc[data-open] .selc-chevron { transform: rotate(180deg); }

/* A card in the top layer, at the field's edge */
.selc-list {
  position: fixed;
  inset: auto;
  z-index: 1000;
  box-sizing: border-box;
  margin: 0;
  padding: 4px;
  border: 0;
  border-radius: 10px;
  background: var(--selc-menu);
  box-shadow: var(--selc-shadow-menu);
  color: var(--selc-ink);
  font: inherit;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  transform-origin: top center;
  animation: selc-in 200ms var(--selc-ease) backwards;
}
.selc-list[data-up] { transform-origin: bottom center; animation-name: selc-in-up; }
.selc-list::backdrop { display: none; }

/* One soft highlight that glides between the rows */
.selc-glow {
  position: absolute;
  top: 0;
  left: 4px;
  right: 4px;
  border-radius: 6px;
  background: var(--selc-glow);
  pointer-events: none;
  transition: transform 180ms var(--selc-ease), height 180ms var(--selc-ease);
}
.selc-option {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
  padding: 6px 8px;
  box-sizing: border-box;
  border-radius: 6px;
  font-size: 13px;
  line-height: 20px;
  cursor: pointer;
  user-select: none;
}
.selc-option[aria-disabled] { color: var(--selc-faint); cursor: default; }
.selc-option[aria-disabled] .selc-icon { opacity: 0.5; }
.selc-text { display: grid; flex: 1; min-width: 0; }
.selc-option-label { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.selc-option[aria-selected="true"] .selc-option-label { font-weight: 500; }
.selc-option-hint { overflow: hidden; font-size: 12px; line-height: 16px; white-space: nowrap; text-overflow: ellipsis; color: var(--selc-subtle); }
.selc-check { display: grid; flex: none; place-items: center; width: 16px; height: 16px; color: var(--selc-ink); }
.selc-tick { stroke-dasharray: 1; animation: selc-draw 280ms 40ms var(--selc-ease) backwards; }
@media (pointer: coarse) {
  .selc-option { min-height: 40px; font-size: 15px; }
}

.selc-message { margin: 0; font-size: 12px; line-height: 16px; color: var(--selc-subtle); overflow-wrap: anywhere; animation: selc-message 260ms var(--selc-ease); }
.selc[data-invalid] .selc-message { color: var(--selc-danger); }

@keyframes selc-in { from { opacity: 0; transform: translateY(-4px) scale(0.98); } }
@keyframes selc-in-up { from { opacity: 0; transform: translateY(4px) scale(0.98); } }
@keyframes selc-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes selc-message { from { opacity: 0; transform: translateY(-3px); filter: blur(2px); } }

@media (prefers-reduced-motion: reduce) {
  .selc *, .selc-list { animation-duration: 1ms !important; }
  .selc-glow, .selc-chevron, .selc-trigger { transition-duration: 1ms; }
}
</style>
