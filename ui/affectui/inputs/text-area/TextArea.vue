<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useAttrs, useId, useSlots, watch } from 'vue'

defineOptions({ inheritAttrs: false })

export interface TextAreaProps {
  /** Controlled text, for v-model */
  modelValue?: string
  defaultValue?: string
  /** Shown above the field and tied to it */
  label?: string
  /** A quiet line under the field – the error takes its place while there is one */
  hint?: string
  /** Marks the field invalid and shows this under it, in place of the hint */
  error?: string
  /** "Optional" next to the label */
  optional?: boolean
  /** Shows "120/2000" under the field; needs maxlength */
  counter?: boolean
  maxlength?: number
  /** Height when empty, in lines */
  minRows?: number
  /** It grows with the text up to this many lines, then scrolls */
  maxRows?: number
  /** A small button in the corner that gives the field more room (expandedRows) and back */
  expandable?: boolean
  /** Lines while expanded */
  expandedRows?: number
  /** Controls the expanded state from outside, for v-model:expanded */
  expanded?: boolean
  placeholder?: string
  disabled?: boolean
  readonly?: boolean
  /** ⌘/Ctrl+Enter – shows the shortcut to screen readers and emits submit-shortcut */
  onSubmitShortcut?: (value: string) => void
  /** Extra class on the textarea itself; class goes on the wrapper */
  inputClass?: string
  id?: string
}

const props = withDefaults(defineProps<TextAreaProps>(), {
  modelValue: undefined,
  defaultValue: '',
  optional: false,
  counter: false,
  minRows: 3,
  maxRows: 10,
  expandable: false,
  expandedRows: 16,
  expanded: undefined,
  disabled: false,
  readonly: false,
})
const emit = defineEmits<{
  'update:modelValue': [value: string]
  'update:expanded': [expanded: boolean]
}>()
const slots = useSlots()
defineSlots<{ label?: () => unknown, hint?: () => unknown, error?: () => unknown }>()

// class and style go on the wrapper, everything else (name, required, aria-*) on the textarea
const attrs = useAttrs()
const rootAttrs = computed(() => ({ class: attrs.class, style: attrs.style }))
const inputAttrs = computed(() => {
  const { class: _c, style: _s, 'aria-describedby': _d, ...rest } = attrs
  return rest
})

const autoId = useId()
const inputId = computed(() => props.id ?? `${autoId}-input`)
const messageId = `${autoId}-message`
const counterId = `${autoId}-count`
const area = ref<HTMLTextAreaElement>()

const own = ref(props.defaultValue)
const text = computed(() => props.modelValue ?? own.value)

const ownExpanded = ref(false)
const isExpanded = computed(() => props.expandable && (props.expanded ?? ownExpanded.value))
// The height glides only when the room changes on purpose – never while typing
const gliding = ref(false)
let glideTimer: ReturnType<typeof setTimeout> | undefined

const hasError = computed(() => !!(props.error || slots.error))
const hasHint = computed(() => !!(props.hint || slots.hint))
const invalid = computed(() => hasError.value || attrs['aria-invalid'] === true || attrs['aria-invalid'] === 'true')
const hasMessage = computed(() => hasError.value || hasHint.value)
const showCount = computed(() => props.counter && typeof props.maxlength === 'number')
const hasLabel = computed(() => !!(props.label || slots.label))
const fallbackName = computed(() => !hasLabel.value && !attrs['aria-label'] && !attrs['aria-labelledby'] ? props.placeholder : undefined)
const describedBy = computed(() => [attrs['aria-describedby'] as string | undefined, hasMessage.value ? messageId : null, showCount.value ? counterId : null].filter(Boolean).join(' ') || undefined)

// Fits the height to the text: at least minRows (expandedRows while expanded), at most maxRows, then it scrolls
function fit() {
  const el = area.value
  if (!el) return
  const cs = getComputedStyle(el)
  const line = parseFloat(cs.lineHeight) || 20
  const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)
  const min = (isExpanded.value ? Math.max(props.expandedRows, props.minRows) : props.minRows) * line + pad
  const max = (isExpanded.value ? Math.max(props.expandedRows, props.maxRows) : Math.max(props.maxRows, props.minRows)) * line + pad
  const before = el.style.height
  el.style.height = 'auto'
  const needed = el.scrollHeight
  const next = Math.min(Math.max(needed, min), max)
  // Back to the old height and a read, so a glide starts from there and not from "auto"
  el.style.height = before
  void el.offsetHeight
  el.style.height = `${next}px`
  el.style.overflowY = needed > max + 1 ? 'auto' : 'hidden'
}

watch([text, isExpanded, () => props.minRows, () => props.maxRows, () => props.expandedRows], () => nextTick(fit), { flush: 'post' })

let ro: ResizeObserver | undefined
let mq: MediaQueryList | undefined
function onReset() {
  setTimeout(() => { own.value = area.value?.value ?? '' })
}
onMounted(() => {
  const el = area.value
  if (!el) return
  fit()
  // A narrower or wider field wraps differently – measure again
  let width = el.clientWidth
  ro = new ResizeObserver(() => {
    if (el.clientWidth === width) return
    width = el.clientWidth
    fit()
  })
  ro.observe(el)
  // A new text size (a touch screen, a zoom) changes the line height too
  mq = window.matchMedia('(pointer: coarse)')
  mq.addEventListener('change', fit)
  // An uncontrolled field follows form.reset()
  el.form?.addEventListener('reset', onReset)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  mq?.removeEventListener('change', fit)
  area.value?.form?.removeEventListener('reset', onReset)
  clearTimeout(glideTimer)
})

function onInput(e: Event) {
  const v = (e.target as HTMLTextAreaElement).value
  if (props.modelValue === undefined) own.value = v
  emit('update:modelValue', v)
}

function onKeydown(e: KeyboardEvent) {
  if (props.onSubmitShortcut && e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.isComposing) {
    e.preventDefault()
    props.onSubmitShortcut((e.currentTarget as HTMLTextAreaElement).value)
  }
}

function toggle() {
  const next = !isExpanded.value
  gliding.value = true
  clearTimeout(glideTimer)
  glideTimer = setTimeout(() => { gliding.value = false }, 320)
  if (props.expanded === undefined) ownExpanded.value = next
  emit('update:expanded', next)
}
</script>

<template>
  <div
    v-bind="rootAttrs"
    class="tac"
    :data-invalid="invalid || undefined"
    :data-disabled="disabled || undefined"
    :data-readonly="readonly || undefined"
    :data-expandable="expandable || undefined"
  >
    <div v-if="hasLabel" class="tac-head">
      <label class="tac-label" :for="inputId"><slot name="label">{{ label }}</slot></label>
      <span v-if="optional" class="tac-optional">Optional</span>
    </div>
    <div class="tac-box">
      <textarea
        v-bind="inputAttrs"
        :id="inputId"
        ref="area"
        :class="['tac-input', inputClass]"
        :rows="minRows"
        :value="text"
        :placeholder="placeholder"
        :disabled="disabled"
        :readonly="readonly"
        :maxlength="maxlength"
        :dir="(attrs.dir as string | undefined) ?? 'auto'"
        :aria-label="(attrs['aria-label'] as string | undefined) ?? fallbackName"
        :aria-invalid="invalid || undefined"
        :aria-describedby="describedBy"
        :aria-keyshortcuts="onSubmitShortcut ? 'Meta+Enter Control+Enter' : (attrs['aria-keyshortcuts'] as string | undefined)"
        :data-gliding="gliding || undefined"
        @input="onInput"
        @keydown="onKeydown"
      />
      <button
        v-if="expandable && !disabled"
        type="button"
        class="tac-expand"
        :aria-label="isExpanded ? 'Less room' : 'More room'"
        :aria-pressed="isExpanded"
        :aria-controls="inputId"
        @click="toggle"
      >
        <span :key="isExpanded ? 'less' : 'more'" class="tac-swap">
          <svg v-if="isExpanded" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M14.5 5v4.5H19M14.5 9.5 20 4M9.5 19v-4.5H5M9.5 14.5 4 20" />
          </svg>
          <svg v-else viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M16.5 3h4.5v4.5M21 3l-6 6M7.5 21H3v-4.5M3 21l6-6" />
          </svg>
        </span>
      </button>
    </div>
    <div v-if="hasMessage || showCount" class="tac-foot">
      <!-- The error swaps in where the hint was, so the form below doesn't move -->
      <p
        :id="messageId"
        :key="hasError ? 'error' : `hint-${hint}`"
        class="tac-message"
        dir="auto"
        :aria-live="hasError ? 'polite' : undefined"
      >
        <slot v-if="hasError" name="error">{{ error }}</slot>
        <slot v-else name="hint">{{ hint }}</slot>
      </p>
      <span
        v-if="showCount"
        :id="counterId"
        class="tac-count"
        :data-full="text.length === maxlength || undefined"
        :data-over="text.length > maxlength! || undefined"
      >{{ text.length.toLocaleString('en-US') }}/{{ maxlength!.toLocaleString('en-US') }}</span>
    </div>
  </div>
</template>

<style>
.tac {
  --tac-title: rgba(0, 0, 0, 0.88);
  --tac-ink: rgba(0, 0, 0, 0.88);
  --tac-muted: rgba(0, 0, 0, 0.61);
  --tac-subtle: rgba(0, 0, 0, 0.45);
  --tac-faint: rgba(0, 0, 0, 0.3);
  --tac-icon: rgba(0, 0, 0, 0.447);
  --tac-surface: #ffffff;
  --tac-wash: rgba(0, 0, 0, 0.04);
  --tac-readonly: rgba(0, 0, 0, 0.02);
  --tac-quiet-edge: rgba(0, 0, 0, 0.08);
  --tac-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --tac-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.13), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 1px 2px 0 rgba(0, 0, 0, 0.06);
  --tac-shadow-focus: 0 0 0 1px rgba(0, 0, 0, 0.28), 0 1px 2px 0 rgba(0, 0, 0, 0.06);
  --tac-danger: #c4320a;
  --tac-danger-edge: color-mix(in srgb, #f04438 55%, transparent);
  --tac-danger-edge-focus: rgba(229, 72, 77, 0.8);
  --tac-focus: rgba(0, 96, 226, 0.7);
  --tac-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --tac-fs: 13px;
  --tac-lh: 20px;

  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--tac-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .tac {
  --tac-title: rgba(255, 255, 255, 0.92);
  --tac-ink: rgba(255, 255, 255, 0.9);
  --tac-muted: rgba(255, 255, 255, 0.62);
  --tac-subtle: rgba(255, 255, 255, 0.46);
  --tac-faint: rgba(255, 255, 255, 0.3);
  --tac-icon: rgba(255, 255, 255, 0.5);
  --tac-surface: #1c1c1e;
  --tac-wash: rgba(255, 255, 255, 0.07);
  --tac-readonly: rgba(255, 255, 255, 0.03);
  --tac-quiet-edge: rgba(255, 255, 255, 0.12);
  --tac-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --tac-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.2), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --tac-shadow-focus: 0 0 0 1px rgba(255, 255, 255, 0.3), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --tac-danger: #ff8a7a;
  --tac-danger-edge: color-mix(in srgb, #ff6b5f 50%, transparent);
  --tac-danger-edge-focus: rgba(255, 99, 105, 0.75);
  --tac-focus: rgba(77, 141, 255, 0.8);
}
/* Touch screens: 16px text, so iOS doesn't zoom in on focus */
@media (pointer: coarse) {
  .tac { --tac-fs: 16px; --tac-lh: 24px; }
}

.tac-head { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
.tac-label { min-width: 0; font-weight: 500; color: var(--tac-title); overflow-wrap: anywhere; cursor: default; }
.tac-optional { flex: none; font-size: 12px; line-height: 16px; color: var(--tac-subtle); }

/* The box: white, a hairline shadow as its edge; hover and focus only make that edge firmer */
.tac-box {
  position: relative;
  display: flex;
  min-width: 0;
  border-radius: 8px;
  background: var(--tac-surface);
  box-shadow: var(--tac-shadow);
  cursor: text;
  transition: box-shadow 140ms ease, background-color 140ms ease;
}
.tac-box:hover { box-shadow: var(--tac-shadow-hover); }
.tac-box:focus-within { box-shadow: var(--tac-shadow-focus); }
.tac[data-invalid] .tac-box { box-shadow: 0 0 0 1px var(--tac-danger-edge), 0 1px 2px 0 rgba(0, 0, 0, 0.05); animation: tac-nudge 320ms var(--tac-ease); }
.tac[data-invalid] .tac-box:focus-within { box-shadow: 0 0 0 1px var(--tac-danger-edge-focus), 0 1px 2px 0 rgba(0, 0, 0, 0.05); }
.tac[data-readonly] .tac-box { background: var(--tac-readonly); box-shadow: 0 0 0 0.5px var(--tac-quiet-edge); cursor: default; }
.tac[data-disabled] .tac-box { background: var(--tac-readonly); box-shadow: 0 0 0 0.5px var(--tac-quiet-edge); cursor: not-allowed; }
.tac[data-disabled] { opacity: 0.55; }

.tac-input {
  display: block;
  flex: 1;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  margin: 0;
  padding: 7px 10px;
  border: 0;
  border-radius: inherit;
  outline: 0;
  background: transparent;
  font: inherit;
  font-size: var(--tac-fs);
  line-height: var(--tac-lh);
  color: var(--tac-ink);
  overflow-wrap: anywhere;
  resize: none;
  overflow-y: hidden;
  scrollbar-width: thin;
  -webkit-appearance: none;
  appearance: none;
}
/* The corner button keeps clear of the text */
.tac[data-expandable] .tac-input { padding-inline-end: 36px; }
.tac-input::placeholder { color: var(--tac-faint); opacity: 1; }
.tac-input:disabled { cursor: not-allowed; }
.tac-input[data-gliding] { transition: height 300ms var(--tac-ease); }

/* More room: a small ghost button in the top corner */
.tac-expand {
  position: absolute;
  top: 4px;
  inset-inline-end: 4px;
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--tac-icon);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 140ms ease, color 140ms ease;
}
.tac-expand:hover { background: var(--tac-wash); color: var(--tac-ink); }
.tac-expand:focus-visible { outline: 2px solid var(--tac-focus); outline-offset: -2px; }
.tac-expand svg { display: block; }
.tac-swap { display: grid; animation: tac-swap 280ms var(--tac-ease); }
@media (pointer: coarse) {
  .tac-expand { width: 32px; height: 32px; }
  .tac-expand::before { content: ""; position: absolute; inset: -4px; }
  .tac[data-expandable] .tac-input { padding-inline-end: 42px; }
}

/* Under the field: the hint, or the error in its place, and the count */
.tac-foot { display: flex; align-items: flex-start; gap: 12px; min-width: 0; }
.tac-message {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 12px;
  line-height: 16px;
  color: var(--tac-subtle);
  overflow-wrap: anywhere;
  animation: tac-message 260ms var(--tac-ease);
}
.tac[data-invalid] .tac-message { color: var(--tac-danger); }
.tac-count { flex: none; margin-left: auto; font-size: 12px; line-height: 16px; font-variant-numeric: tabular-nums; color: var(--tac-faint); transition: color 140ms ease; }
.tac-count[data-full] { color: var(--tac-muted); }
.tac-count[data-over] { color: var(--tac-danger); }

@keyframes tac-nudge {
  30% { transform: translateX(-3px); }
  65% { transform: translateX(2px); }
}
@keyframes tac-message {
  from { opacity: 0; transform: translateY(-3px); filter: blur(2px); }
}
@keyframes tac-swap {
  from { opacity: 0; transform: scale(0.6); filter: blur(2px); }
}

@media (prefers-reduced-motion: reduce) {
  .tac *, .tac[data-invalid] .tac-box { animation-duration: 1ms !important; }
  .tac-box, .tac-input[data-gliding] { transition-duration: 1ms; }
}
</style>
