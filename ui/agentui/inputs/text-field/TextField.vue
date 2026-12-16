<script lang="ts">
export interface TextFieldProps {
  /** The text – for v-model */
  modelValue?: string | number | null
  /** The starting text when the field keeps its own value */
  defaultValue?: string | number
  /** Shown above the field and tied to it */
  label?: string
  /** A quiet line under the field – the error takes its place while there is one */
  hint?: string
  /** Marks the field invalid and shows this under it, in place of the hint; true marks it without a message */
  error?: string | boolean
  /** Text inside the field before the value, e.g. "https://" – the prefix slot takes a 16px icon */
  prefix?: string
  /** Text inside the field after the value, e.g. ".acme.app" or "USD" */
  suffix?: string
  /** sm 28 · md 32 · lg 36 high */
  size?: 'sm' | 'md' | 'lg'
  /** "Optional" next to the label */
  optional?: boolean
  /** A small × (and Esc) that empties the field while it has a value */
  clearable?: boolean
  /** A copy button – for API keys, links and IDs, usually with readonly */
  copyable?: boolean
  /** Shows "12/40" under the field; needs maxlength */
  counter?: boolean
  /** Any input type – "password" adds a show/hide button, "search" drops the browser's own × */
  type?: string
  /** Extra class on the input itself; class goes on the wrapper */
  inputClass?: string
  id?: string
  disabled?: boolean
  readonly?: boolean
  maxlength?: number
  placeholder?: string
}

const SIZES = ['sm', 'md', 'lg']
/** Text only – not true, false, null or an empty string */
const shows = (v: unknown): v is string => typeof v === 'string' && v !== ''
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useAttrs, useId, useSlots } from 'vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<TextFieldProps>(), {
  modelValue: undefined,
  defaultValue: '',
  size: 'md',
  optional: false,
  clearable: false,
  copyable: false,
  counter: false,
  type: 'text',
  disabled: false,
  readonly: false,
})
const emit = defineEmits<{
  'update:modelValue': [value: string]
  'clear': []
}>()
defineSlots<{ label?: () => unknown, prefix?: () => unknown, suffix?: () => unknown, hint?: () => unknown }>()

// class goes on the wrapper, everything else (aria-*, name, required, autocomplete, on* …) on the input
const attrs = useAttrs()
const slots = useSlots()
const inputAttrs = computed(() => {
  const { class: _c, ...rest } = attrs
  return rest
})

const autoId = useId()
const inputId = computed(() => props.id ?? `${autoId}-input`)
const messageId = `${autoId}-message`
const counterId = `${autoId}-count`
const input = ref<HTMLInputElement>()
defineExpose({ input })

const own = ref(String(props.defaultValue ?? ''))
const controlled = computed(() => props.modelValue !== undefined && props.modelValue !== null)
const text = computed(() => (controlled.value ? String(props.modelValue) : own.value))

const isPassword = computed(() => props.type === 'password')
const revealed = ref(false)
const copied = ref(false)
let copyTimer: ReturnType<typeof setTimeout> | undefined

const invalid = computed(() => Boolean(props.error) || attrs['aria-invalid'] === true || attrs['aria-invalid'] === 'true')
const errorShown = computed(() => shows(props.error))
const message = computed(() => (errorShown.value ? (props.error as string) : shows(props.hint) ? props.hint : null))
const hasMessage = computed(() => !!message.value || (!errorShown.value && !!slots.hint))
const showCount = computed(() => props.counter && typeof props.maxlength === 'number')
// Without a label, the placeholder names the field for screen readers
const fallbackName = computed(() =>
  props.label == null && !slots.label && !attrs['aria-label'] && !attrs['aria-labelledby'] ? props.placeholder : undefined,
)
const describedBy = computed(() =>
  [attrs['aria-describedby'] as string | undefined, hasMessage.value ? messageId : null, showCount.value ? counterId : null].filter(Boolean).join(' ') || undefined,
)
const showClear = computed(() => props.clearable && !props.disabled && !props.readonly && text.value.length > 0)
const scale = computed(() => (SIZES.includes(props.size) ? props.size : 'md'))
const hasAffix = computed(() => props.prefix != null || !!slots.prefix || props.suffix != null || !!slots.suffix)
const hasAction = computed(() => showClear.value || (isPassword.value && !props.disabled) || props.copyable)

function set(v: string) {
  if (!controlled.value) own.value = v
  emit('update:modelValue', v)
}
function onInput(e: Event) {
  set((e.target as HTMLInputElement).value)
}

function clear() {
  if (input.value) input.value.value = ''
  set('')
  input.value?.focus()
  emit('clear')
}

function onKeydown(e: KeyboardEvent) {
  // Esc empties a clearable field, like a search field on macOS and iOS
  if (e.key === 'Escape' && showClear.value) {
    e.preventDefault()
    clear()
  }
}

async function copy() {
  try {
    await navigator.clipboard.writeText(text.value)
  }
  catch {
    // No clipboard (an insecure page or a denied permission): select the text, so ⌘C works
    input.value?.select()
    return
  }
  copied.value = true
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => (copied.value = false), 1600)
}

// A click anywhere on the box – the prefix, the padding – puts the caret in the input
function onBoxDown(e: PointerEvent) {
  const t = e.target as HTMLElement
  if (t === input.value || t.closest('button')) return
  e.preventDefault()
  input.value?.focus()
}

// An uncontrolled field follows form.reset(), so the count and the × don't show the old text
let form: HTMLFormElement | null = null
const onReset = () => setTimeout(() => (own.value = input.value?.value ?? ''))
onMounted(() => {
  form = input.value?.form ?? null
  form?.addEventListener('reset', onReset)
})
onBeforeUnmount(() => {
  form?.removeEventListener('reset', onReset)
  clearTimeout(copyTimer)
})
</script>

<template>
  <div
    class="tfc"
    :class="attrs.class as never"
    :data-size="scale"
    :data-invalid="invalid || undefined"
    :data-disabled="disabled || undefined"
    :data-readonly="readonly || undefined"
  >
    <div v-if="label != null || $slots.label" class="tfc__head">
      <label class="tfc__label" :for="inputId"><slot name="label">{{ label }}</slot></label>
      <span v-if="optional" class="tfc__optional">Optional</span>
    </div>
    <div class="tfc__box" :data-affix="hasAffix || undefined" :data-action="hasAction || undefined" @pointerdown="onBoxDown">
      <span v-if="prefix != null || $slots.prefix" class="tfc__affix" data-side="start">
        <slot name="prefix">
          <!-- Long text is cut at its start – the part next to the value is the one that matters -->
          <span class="tfc__affix-text">{{ prefix }}</span>
        </slot>
      </span>
      <input
        v-bind="inputAttrs"
        :id="inputId"
        ref="input"
        class="tfc__input"
        :class="inputClass"
        :type="isPassword && revealed ? 'text' : type"
        :value="text"
        :placeholder="placeholder"
        :disabled="disabled"
        :readonly="readonly"
        :maxlength="maxlength"
        :aria-label="(attrs['aria-label'] as string | undefined) ?? fallbackName"
        :aria-invalid="invalid || undefined"
        :aria-describedby="describedBy"
        :dir="(attrs.dir as string | undefined) ?? 'auto'"
        :data-revealed="isPassword ? String(revealed) : undefined"
        @input="onInput"
        @keydown="onKeydown"
      >
      <span v-if="suffix != null || $slots.suffix" class="tfc__affix" data-side="end"><slot name="suffix">{{ suffix }}</slot></span>
      <button v-if="showClear" type="button" class="tfc__action" aria-label="Clear" tabindex="-1" @click="clear">
        <!-- Icons: Hugeicons Free (MIT, © Hugeicons, hugeicons.com) -->
        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
          <path d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25Zm3.53 12.22a.75.75 0 1 1-1.06 1.06L12 13.06l-2.47 2.47a.75.75 0 0 1-1.06-1.06L10.94 12 8.47 9.53a.75.75 0 0 1 1.06-1.06L12 10.94l2.47-2.47a.75.75 0 1 1 1.06 1.06L13.06 12l2.47 2.47Z" />
        </svg>
      </button>
      <button
        v-if="isPassword && !disabled"
        type="button"
        class="tfc__action"
        :aria-label="revealed ? 'Hide password' : 'Show password'"
        :aria-pressed="revealed"
        @click="revealed = !revealed"
      >
        <span :key="revealed ? 'hide' : 'show'" class="tfc__swap">
          <svg v-if="revealed" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M19.439 15.439c.996-.91 1.719-1.82 2.105-2.36.304-.426.456-.64.456-.955 0-.316-.152-.529-.456-.955C20.178 9.253 16.689 5.124 12 5.124c-.908 0-1.77.155-2.582.418M6.74 6.869c-2.09 1.267-3.6 3.083-4.284 4.04-.304.426-.456.64-.456.955 0 .316.152.529.456.955C3.822 14.735 7.311 18.864 12 18.864c2.008 0 3.786-.757 5.26-1.746" />
            <path d="M9.858 10a2.98 2.98 0 0 0-.858 2.124 3 3 0 0 0 5.124 2.12M3 3l18 18" />
          </svg>
          <svg v-else viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21.544 11.045C21.848 11.471 22 11.685 22 12c0 .316-.152.529-.456.955C20.178 14.871 16.689 19 12 19c-4.69 0-8.178-4.13-9.544-6.045C2.152 12.529 2 12.315 2 12c0-.316.152-.529.456-.955C3.822 9.129 7.311 5 12 5c4.69 0 8.178 4.13 9.544 6.045Z" />
            <path d="M15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z" />
          </svg>
        </span>
      </button>
      <button
        v-if="copyable"
        type="button"
        class="tfc__action"
        :data-copied="copied || undefined"
        :aria-label="copied ? 'Copied' : 'Copy'"
        :disabled="disabled || !text"
        @click="copy"
      >
        <span :key="copied ? 'done' : 'copy'" class="tfc__swap">
          <svg v-if="copied" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path class="tfc__check" d="M5 12.5 9.5 17 19 7" pathLength="1" />
          </svg>
          <svg v-else viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M9 15c0-2.828 0-4.243.879-5.121C10.757 9 12.172 9 15 9h1c2.828 0 4.243 0 5.121.879C22 10.757 22 12.172 22 15v1c0 2.828 0 4.243-.879 5.121C20.243 22 18.828 22 16 22h-1c-2.828 0-4.243 0-5.121-.879C9 20.243 9 18.828 9 16v-1Z" />
            <path d="M17 9c-.003-2.957-.047-4.489-.908-5.538a4 4 0 0 0-.554-.554C14.43 2 12.788 2 9.5 2c-3.287 0-4.931 0-6.038.908a4 4 0 0 0-.554.554C2 4.57 2 6.212 2 9.5c0 3.287 0 4.931.908 6.038a4 4 0 0 0 .554.554c1.05.86 2.58.906 5.538.908" />
          </svg>
        </span>
      </button>
      <span v-if="copyable" class="sr-only" role="status">{{ copied ? 'Copied' : '' }}</span>
    </div>
    <div v-if="hasMessage || showCount" class="tfc__foot">
      <!-- The error swaps in where the hint was, so the form below doesn't move -->
      <p
        :id="messageId"
        :key="errorShown ? 'error' : 'hint'"
        class="tfc__message"
        dir="auto"
        :aria-live="errorShown ? 'polite' : undefined"
      >
        <template v-if="errorShown">{{ error }}</template>
        <slot v-else name="hint">{{ hint }}</slot>
      </p>
      <span
        v-if="showCount"
        :id="counterId"
        class="tfc__count"
        :data-full="text.length === maxlength || undefined"
        :data-over="text.length > (maxlength ?? Infinity) || undefined"
      >{{ text.length }}/{{ maxlength }}</span>
    </div>
  </div>
</template>

<style>
/* Colors and motion as variables – override them on .tfc */
.tfc {
  --tfc-title: rgba(0, 0, 0, 0.88);
  --tfc-ink: rgba(0, 0, 0, 0.88);
  --tfc-muted: rgba(0, 0, 0, 0.61);
  --tfc-subtle: rgba(0, 0, 0, 0.45);
  --tfc-faint: rgba(0, 0, 0, 0.3);
  --tfc-icon: rgba(0, 0, 0, 0.447);
  --tfc-surface: #ffffff;
  --tfc-wash: rgba(0, 0, 0, 0.04);
  --tfc-readonly: rgba(0, 0, 0, 0.02);
  --tfc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --tfc-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.13), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 1px 2px 0 rgba(0, 0, 0, 0.06);
  --tfc-shadow-focus: 0 0 0 1px rgba(0, 0, 0, 0.28), 0 1px 2px 0 rgba(0, 0, 0, 0.06);
  --tfc-plain-edge: rgba(0, 0, 0, 0.08);
  --tfc-danger: #c4320a;
  --tfc-danger-edge: color-mix(in srgb, #f04438 55%, transparent);
  --tfc-danger-edge-focus: rgba(229, 72, 77, 0.8);
  --tfc-success: #1e8a4f;
  --tfc-focus: rgba(0, 96, 226, 0.7);
  --tfc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --tfc-h: 32px;
  --tfc-px: 10px;
  --tfc-fs: 13px;
  --tfc-radius: 7px;

  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--tfc-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .tfc {
  --tfc-title: rgba(255, 255, 255, 0.92);
  --tfc-ink: rgba(255, 255, 255, 0.9);
  --tfc-muted: rgba(255, 255, 255, 0.62);
  --tfc-subtle: rgba(255, 255, 255, 0.46);
  --tfc-faint: rgba(255, 255, 255, 0.3);
  --tfc-icon: rgba(255, 255, 255, 0.5);
  --tfc-surface: #1c1c1e;
  --tfc-wash: rgba(255, 255, 255, 0.07);
  --tfc-readonly: rgba(255, 255, 255, 0.03);
  --tfc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --tfc-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.2), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --tfc-shadow-focus: 0 0 0 1px rgba(255, 255, 255, 0.3), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --tfc-plain-edge: rgba(255, 255, 255, 0.12);
  --tfc-danger: #ff8a7a;
  --tfc-danger-edge: color-mix(in srgb, #ff6b5f 50%, transparent);
  --tfc-danger-edge-focus: rgba(255, 99, 105, 0.75);
  --tfc-success: #7dcf9f;
  --tfc-focus: rgba(77, 141, 255, 0.8);
}
.tfc[data-size="sm"] { --tfc-h: 28px; --tfc-px: 8px; --tfc-radius: 6px; }
.tfc[data-size="lg"] { --tfc-h: 36px; --tfc-px: 12px; --tfc-fs: 14px; --tfc-radius: 8px; }
/* Touch screens: a comfortable tap height, and 16px text so iOS doesn't zoom in on focus */
@media (pointer: coarse) {
  .tfc { --tfc-fs: 16px; }
  .tfc[data-size="sm"] { --tfc-h: 34px; }
  .tfc[data-size="md"] { --tfc-h: 38px; }
  .tfc[data-size="lg"] { --tfc-h: 40px; }
}

.tfc__head { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
.tfc__label { min-width: 0; font-weight: 500; color: var(--tfc-title); overflow-wrap: anywhere; cursor: default; }
.tfc__optional { flex: none; font-size: 12px; line-height: 16px; color: var(--tfc-subtle); }

/* The box: white, a hairline shadow as its edge; hover and focus only make that edge firmer */
.tfc__box {
  display: flex;
  align-items: center;
  gap: 6px;
  box-sizing: border-box;
  height: var(--tfc-h);
  min-width: 0;
  padding-block: 0;
  padding-inline: var(--tfc-px);
  border-radius: var(--tfc-radius);
  background: var(--tfc-surface);
  box-shadow: var(--tfc-shadow);
  cursor: text;
  transition: box-shadow 140ms ease, background-color 140ms ease;
}
.tfc__box[data-action] { padding-inline-end: calc(var(--tfc-px) - 4px); }
.tfc__box:hover { box-shadow: var(--tfc-shadow-hover); }
.tfc__box:focus-within { box-shadow: var(--tfc-shadow-focus); }
.tfc[data-invalid] .tfc__box { box-shadow: 0 0 0 1px var(--tfc-danger-edge), 0 1px 2px 0 rgba(0, 0, 0, 0.05); animation: tfc-nudge 320ms var(--tfc-ease); }
.tfc[data-invalid] .tfc__box:focus-within { box-shadow: 0 0 0 1px var(--tfc-danger-edge-focus), 0 1px 2px 0 rgba(0, 0, 0, 0.05); }
.tfc[data-readonly] .tfc__box { background: var(--tfc-readonly); box-shadow: 0 0 0 0.5px var(--tfc-plain-edge); cursor: default; }
.tfc[data-disabled] .tfc__box { background: var(--tfc-readonly); box-shadow: 0 0 0 0.5px var(--tfc-plain-edge); cursor: not-allowed; }
.tfc[data-disabled] { opacity: 0.55; }

.tfc__input {
  flex: 1;
  min-width: 0;
  height: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  outline: 0;
  background: transparent;
  font: inherit;
  font-size: var(--tfc-fs);
  color: var(--tfc-ink);
  text-overflow: ellipsis;
  -webkit-appearance: none;
  appearance: none;
}
/* Next to a prefix or suffix the value keeps at least 6em – they shrink first */
.tfc__box[data-affix] .tfc__input { flex: 1 0 6em; min-width: 6em; }
.tfc__input::placeholder { color: var(--tfc-faint); opacity: 1; }
.tfc__input:disabled { cursor: not-allowed; }
.tfc__input[type="search"]::-webkit-search-cancel-button { display: none; }
.tfc__input[type="number"] { -moz-appearance: textfield; font-variant-numeric: tabular-nums; }
.tfc__input[type="number"]::-webkit-inner-spin-button,
.tfc__input[type="number"]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
/* Revealing a password: the characters come out of a short blur */
.tfc__input[data-revealed="true"] { animation: tfc-reveal 260ms var(--tfc-ease); }
.tfc__input[data-revealed="false"] { animation: tfc-reveal-hide 260ms var(--tfc-ease); }

/* Prefix and suffix: quiet text or an icon inside the box */
.tfc__affix {
  display: inline-flex;
  flex: 0 1 auto;
  align-items: center;
  min-width: 0;
  max-width: 70%;
  font-size: var(--tfc-fs);
  color: var(--tfc-subtle);
  white-space: nowrap;
  user-select: none;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* Text right against the value, as if it were part of it ("https://" + "acme") */
.tfc__affix[data-side="start"] { margin-inline-end: -6px; }
.tfc__affix[data-side="end"] { max-width: 40%; margin-inline-start: -6px; }
/* A long prefix loses its start: "…/workspaces/" stays next to the value */
.tfc__affix-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tfc__affix[data-side="start"]:dir(ltr) .tfc__affix-text { direction: rtl; text-align: left; }
.tfc__affix[data-side="start"]:dir(ltr) .tfc__affix-text::after { content: "\200E"; }
/* An icon keeps its distance */
.tfc__affix:has(> svg, > .iconify, > [class*="i-"]) { margin: 0; color: var(--tfc-icon); }
.tfc__affix > svg, .tfc__affix > .iconify { display: block; width: 16px; height: 16px; flex: none; }

/* Clear, reveal and copy: small ghost buttons at the end */
.tfc__action {
  display: grid;
  place-items: center;
  flex: none;
  position: relative;
  width: calc(var(--tfc-h) - 8px);
  height: calc(var(--tfc-h) - 8px);
  max-width: 26px;
  max-height: 26px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--tfc-icon);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 140ms ease, color 140ms ease;
}
.tfc__action + .tfc__action { margin-left: -4px; }
@media (pointer: coarse) {
  .tfc__action { width: 32px; height: 32px; max-width: none; max-height: none; }
  .tfc__action::before { content: ""; position: absolute; inset: -4px; }
}
.tfc__action:hover:not(:disabled) { background: var(--tfc-wash); color: var(--tfc-ink); }
.tfc__action:focus-visible { outline: 2px solid var(--tfc-focus); outline-offset: -2px; }
.tfc__action:disabled { opacity: 0.4; cursor: default; }
.tfc__action[data-copied] { color: var(--tfc-success); }
.tfc__action svg { display: block; }
.tfc__swap { display: grid; animation: tfc-swap 280ms var(--tfc-ease); }
.tfc__check { stroke-dasharray: 1; animation: tfc-draw 320ms 60ms var(--tfc-ease) both; }

/* Under the field: the hint, or the error in its place, and the count */
.tfc__foot { display: flex; align-items: flex-start; gap: 12px; min-width: 0; }
.tfc__message {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 12px;
  line-height: 16px;
  color: var(--tfc-subtle);
  overflow-wrap: anywhere;
  animation: tfc-message 260ms var(--tfc-ease);
}
.tfc[data-invalid] .tfc__message { color: var(--tfc-danger); }
.tfc__count { flex: none; margin-left: auto; font-size: 12px; line-height: 16px; font-variant-numeric: tabular-nums; color: var(--tfc-faint); transition: color 140ms ease; }
.tfc__count[data-full] { color: var(--tfc-muted); }
.tfc__count[data-over] { color: var(--tfc-danger); }

@keyframes tfc-nudge {
  30% { transform: translateX(-3px); }
  65% { transform: translateX(2px); }
}
@keyframes tfc-message { from { opacity: 0; transform: translateY(-3px); filter: blur(2px); } }
@keyframes tfc-reveal { from { filter: blur(4px); opacity: 0.4; } }
@keyframes tfc-reveal-hide { from { filter: blur(3px); opacity: 0.5; } }
@keyframes tfc-swap { from { opacity: 0; transform: scale(0.6); filter: blur(2px); } }
@keyframes tfc-draw {
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .tfc *, .tfc[data-invalid] .tfc__box { animation-duration: 1ms !important; }
  .tfc__box { transition-duration: 1ms; }
}
</style>
