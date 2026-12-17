<script lang="ts">
const trim = (t: string) => t.trim()
</script>

<script setup lang="ts">
import { computed, ref, useId, useSlots } from 'vue'

export interface TagInputProps {
  /** The chips – makes it controlled, for v-model */
  modelValue?: string[]
  defaultValue?: string[]
  /** Shown above the field and tied to it */
  label?: string
  /** A quiet line under the field – a message takes its place while there is one */
  hint?: string
  /** Marks the field invalid and shows this under it */
  error?: string
  /** "Optional" next to the label */
  optional?: boolean
  placeholder?: string
  /** Checks a value before it becomes a chip: true to accept, or a message that says what's wrong */
  validate?: (tag: string) => true | string
  /** Cleans a value before it's checked, e.g. trims and lowercases an email (default: trim) */
  normalize?: (tag: string) => string
  /** Also split on spaces – right for emails and single words, wrong for names with spaces */
  splitOnSpace?: boolean
  /** At most this many chips */
  max?: number
  /** A small circle with the first letter on every chip, e.g. for people */
  avatar?: boolean
  disabled?: boolean
  /** Sends the chips with a form, as one hidden input per chip */
  name?: string
  id?: string
  ariaLabel?: string
}

const props = withDefaults(defineProps<TagInputProps>(), {
  modelValue: undefined,
  defaultValue: () => [],
  optional: false,
  placeholder: 'Add…',
  normalize: trim,
  splitOnSpace: false,
  avatar: false,
  disabled: false,
})
const emit = defineEmits<{ 'update:modelValue': [tags: string[]] }>()
const slots = useSlots()
defineSlots<{ label?: () => unknown, hint?: () => unknown, error?: () => unknown }>()

const autoId = useId()
const inputId = computed(() => props.id ?? `${autoId}-input`)
const labelId = `${autoId}-label`
const messageId = `${autoId}-message`
const liveId = `${autoId}-live`

const own = ref<string[]>([...props.defaultValue])
const tags = computed(() => props.modelValue ?? own.value)
const draft = ref('')
const problem = ref('')
const armed = ref(false)
const flash = ref<{ tag: string, n: number } | null>(null)
const said = ref('')
const input = ref<HTMLInputElement>()
const box = ref<HTMLDivElement>()

const full = computed(() => props.max != null && tags.value.length >= props.max)
const hasError = computed(() => !!(props.error || slots.error))
const showsError = computed(() => hasError.value || !!problem.value)
const invalid = showsError
const hasMessage = computed(() => showsError.value || !!(props.hint || slots.hint))
const split = computed(() => props.splitOnSpace ? /[\s,;]+/ : /[,;\n]+/)
const joiner = computed(() => props.splitOnSpace ? ' ' : ', ')

function set(next: string[]) {
  if (props.modelValue === undefined) own.value = next
  emit('update:modelValue', next)
}

// Adds every good value in the text; whatever doesn't pass stays in the field with a message, ahead of `rest`
function commit(text: string, rest = '') {
  const parts = text.split(split.value).map(props.normalize).filter(Boolean)
  if (!parts.length) {
    draft.value = rest
    return
  }
  const added: string[] = []
  const left: string[] = []
  let why = ''
  for (const p of parts) {
    const check = props.validate ? props.validate(p) : true
    if (check !== true) {
      left.push(p)
      why ||= check
    }
    else if (tags.value.includes(p) || added.includes(p)) {
      flash.value = { tag: p, n: Date.now() }
    }
    else if (props.max != null && tags.value.length + added.length >= props.max) {
      left.push(p)
      why ||= `Up to ${props.max} at a time.`
    }
    else {
      added.push(p)
    }
  }
  if (added.length) {
    set([...tags.value, ...added])
    said.value = added.length === 1 ? `${added[0]} added` : `${added.length} added`
  }
  draft.value = [left.join(joiner.value), rest].filter(Boolean).join(joiner.value)
  problem.value = why
}

function remove(tag: string, focusInput = true) {
  set(tags.value.filter(t => t !== tag))
  said.value = `${tag} removed`
  if (focusInput) input.value?.focus()
}

const chips = () => [...(box.value?.querySelectorAll<HTMLElement>('.tagc-chip') ?? [])]

function onKeydown(e: KeyboardEvent) {
  if (e.isComposing) return
  const sep = e.key === ',' || e.key === ';' || (props.splitOnSpace && e.key === ' ')
  if ((e.key === 'Enter' || e.key === 'Tab' || sep) && draft.value.trim()) {
    e.preventDefault()
    commit(draft.value)
    return
  }
  if (sep) {
    e.preventDefault()
    return
  }
  if (e.key === 'Backspace' && !draft.value && tags.value.length) {
    // First press marks the last chip, the second takes it out
    e.preventDefault()
    if (armed.value) {
      remove(tags.value[tags.value.length - 1]!)
      armed.value = false
    }
    else {
      armed.value = true
    }
    return
  }
  if (e.key === 'ArrowLeft' && (e.currentTarget as HTMLInputElement).selectionStart === 0 && tags.value.length) {
    e.preventDefault()
    chips().at(-1)?.focus()
    return
  }
  if (e.key === 'Escape' && draft.value) {
    e.preventDefault()
    draft.value = ''
    problem.value = ''
  }
  armed.value = false
}

function onChipKey(e: KeyboardEvent, i: number) {
  const list = chips()
  if (e.key === 'ArrowLeft') {
    e.preventDefault()
    list[Math.max(0, i - 1)]?.focus()
  }
  else if (e.key === 'ArrowRight') {
    e.preventDefault()
    if (i + 1 < list.length) list[i + 1]!.focus()
    else input.value?.focus()
  }
  else if (e.key === 'Backspace' || e.key === 'Delete') {
    e.preventDefault()
    const next = list[i + 1] ?? null
    remove(tags.value[i]!, false)
    // Focus moves on to the next chip, or back to the field
    setTimeout(() => (next && next.isConnected ? next.focus() : input.value?.focus()))
  }
}

function onInput(e: Event) {
  const el = e.target as HTMLInputElement
  const v = el.value
  armed.value = false
  if (problem.value) problem.value = ''
  // A separator typed anywhere – also by phone keyboards that don't report the key – turns what's before it into chips
  const parts = v.split(split.value)
  if (parts.length > 1) commit(parts.slice(0, -1).join(','), parts[parts.length - 1])
  else draft.value = v
  // Keep the DOM in step when the draft didn't change as a ref value
  if (el.value !== draft.value) el.value = draft.value
}

function onPaste(e: ClipboardEvent) {
  const text = e.clipboardData?.getData('text') ?? ''
  if (!split.value.test(text.trim())) return
  e.preventDefault()
  commit(draft.value + (draft.value ? (props.splitOnSpace ? ' ' : ',') : '') + text)
}

function onBlur() {
  armed.value = false
  if (draft.value.trim()) commit(draft.value)
}

function onBoxDown(e: PointerEvent) {
  // A click on the box's empty space puts the caret in the field
  if (e.target === e.currentTarget) {
    e.preventDefault()
    input.value?.focus()
  }
}

function onAnimationEnd(e: AnimationEvent) {
  if (e.animationName === 'tagc-flash') flash.value = null
}

const initial = (t: string) => (Array.from(t)[0] ?? '').toUpperCase()
</script>

<template>
  <div class="tagc" :data-invalid="invalid || undefined" :data-disabled="disabled || undefined">
    <div v-if="label || $slots.label" class="tagc-head">
      <label :id="labelId" class="tagc-label" :for="inputId"><slot name="label">{{ label }}</slot></label>
      <span v-if="optional" class="tagc-optional">Optional</span>
    </div>
    <div ref="box" class="tagc-box" @pointerdown="onBoxDown">
      <span
        v-for="(t, i) in tags"
        :key="flash?.tag === t ? `${t}-${flash.n}` : t"
        class="tagc-chip"
        tabindex="-1"
        :title="t"
        :data-armed="(armed && i === tags.length - 1) || undefined"
        :data-flash="flash?.tag === t ? flash.n : undefined"
        @keydown="onChipKey($event, i)"
        @animationend="onAnimationEnd"
      >
        <span v-if="avatar" class="tagc-avatar" aria-hidden="true">{{ initial(t) }}</span>
        <span class="tagc-text">{{ t }}</span>
        <button
          v-if="!disabled"
          type="button"
          class="tagc-remove"
          tabindex="-1"
          :aria-label="`Remove ${t}`"
          @pointerdown.prevent
          @click="remove(t)"
        >
          <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" /></svg>
        </button>
      </span>
      <input
        :id="inputId"
        ref="input"
        class="tagc-input"
        :value="draft"
        :placeholder="full ? '' : tags.length ? 'Add more…' : placeholder"
        :disabled="disabled || full"
        dir="auto"
        autocomplete="off"
        :spellcheck="false"
        :aria-label="ariaLabel"
        :aria-invalid="invalid || undefined"
        :aria-describedby="[hasMessage ? messageId : null, liveId].filter(Boolean).join(' ')"
        @input="onInput"
        @keydown="onKeydown"
        @paste="onPaste"
        @blur="onBlur"
      >
    </div>
    <template v-if="name">
      <input v-for="t in tags" :key="t" type="hidden" :name="name" :value="t">
    </template>
    <div v-if="hasMessage || max != null" class="tagc-foot">
      <p
        v-if="hasMessage"
        :id="messageId"
        :key="showsError ? `error-${problem}` : 'hint'"
        class="tagc-message"
        :aria-live="showsError ? 'polite' : undefined"
      >
        <slot v-if="hasError" name="error">{{ error }}</slot>
        <template v-else-if="problem">{{ problem }}</template>
        <slot v-else name="hint">{{ hint }}</slot>
      </p>
      <span v-if="max != null" class="tagc-count" :data-full="full || undefined">{{ tags.length }}/{{ max }}</span>
    </div>
    <span :id="liveId" class="tagc-sr" role="status">{{ said }}</span>
  </div>
</template>

<style>
.tagc {
  --tagc-title: rgba(0, 0, 0, 0.88);
  --tagc-ink: rgba(0, 0, 0, 0.88);
  --tagc-muted: rgba(0, 0, 0, 0.61);
  --tagc-subtle: rgba(0, 0, 0, 0.45);
  --tagc-faint: rgba(0, 0, 0, 0.3);
  --tagc-surface: #ffffff;
  --tagc-chip: rgba(0, 0, 0, 0.045);
  --tagc-chip-edge: rgba(0, 0, 0, 0.06);
  --tagc-chip-armed: rgba(0, 0, 0, 0.1);
  --tagc-avatar: rgba(0, 0, 0, 0.08);
  --tagc-flash: rgba(0, 96, 226, 0.14);
  --tagc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --tagc-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.13), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 1px 2px 0 rgba(0, 0, 0, 0.06);
  --tagc-shadow-focus: 0 0 0 1px rgba(0, 0, 0, 0.28), 0 1px 2px 0 rgba(0, 0, 0, 0.06);
  --tagc-danger: #c4320a;
  --tagc-danger-edge: color-mix(in srgb, #f04438 55%, transparent);
  --tagc-focus: rgba(0, 96, 226, 0.7);
  --tagc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --tagc-fs: 13px;

  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--tagc-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .tagc {
  --tagc-title: rgba(255, 255, 255, 0.92);
  --tagc-ink: rgba(255, 255, 255, 0.9);
  --tagc-muted: rgba(255, 255, 255, 0.62);
  --tagc-subtle: rgba(255, 255, 255, 0.46);
  --tagc-faint: rgba(255, 255, 255, 0.3);
  --tagc-surface: #1c1c1e;
  --tagc-chip: rgba(255, 255, 255, 0.07);
  --tagc-chip-edge: rgba(255, 255, 255, 0.08);
  --tagc-chip-armed: rgba(255, 255, 255, 0.14);
  --tagc-avatar: rgba(255, 255, 255, 0.12);
  --tagc-flash: rgba(77, 141, 255, 0.28);
  --tagc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --tagc-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.2), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --tagc-shadow-focus: 0 0 0 1px rgba(255, 255, 255, 0.3), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --tagc-danger: #ff8a7a;
  --tagc-danger-edge: color-mix(in srgb, #ff6b5f 50%, transparent);
  --tagc-focus: rgba(77, 141, 255, 0.8);
}
@media (pointer: coarse) {
  .tagc { --tagc-fs: 16px; }
}

.tagc-head { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
.tagc-label { min-width: 0; font-weight: 500; color: var(--tagc-title); overflow-wrap: anywhere; cursor: default; }
.tagc-optional { flex: none; font-size: 12px; line-height: 16px; color: var(--tagc-subtle); }

/* The box: the Text Field's look; chips wrap onto new lines and it grows with them */
.tagc-box {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  box-sizing: border-box;
  min-height: 32px;
  min-width: 0;
  max-height: 156px;
  padding: 3px 4px;
  border-radius: 7px;
  background: var(--tagc-surface);
  box-shadow: var(--tagc-shadow);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  cursor: text;
  transition: box-shadow 140ms ease;
}
.tagc-box:hover { box-shadow: var(--tagc-shadow-hover); }
.tagc-box:focus-within { box-shadow: var(--tagc-shadow-focus); }
.tagc[data-invalid] .tagc-box { box-shadow: 0 0 0 1px var(--tagc-danger-edge), 0 1px 2px 0 rgba(0, 0, 0, 0.05); }
.tagc[data-disabled] { opacity: 0.55; }
.tagc[data-disabled] .tagc-box { cursor: not-allowed; }

/* A chip: a soft gray pill with the text and a small × */
.tagc-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  height: 24px;
  box-sizing: border-box;
  padding: 0 3px 0 8px;
  border-radius: 5px;
  background: var(--tagc-chip);
  box-shadow: inset 0 0 0 0.5px var(--tagc-chip-edge);
  font-size: 12.5px;
  color: var(--tagc-ink);
  outline: none;
  animation: tagc-in 220ms var(--tagc-ease) backwards;
  transition: background-color 140ms ease;
}
.tagc-chip:has(.tagc-avatar) { padding-left: 3px; }
.tagc-chip:focus-visible { outline: 2px solid var(--tagc-focus); outline-offset: 2px; }
.tagc-chip[data-armed] { background: var(--tagc-chip-armed); }
.tagc-chip[data-flash] { animation: tagc-flash 700ms ease; }
.tagc-avatar { display: grid; flex: none; place-items: center; width: 18px; height: 18px; border-radius: 50%; background: var(--tagc-avatar); font-size: 10px; font-weight: 500; color: var(--tagc-muted); }
.tagc-text { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.tagc-remove {
  position: relative;
  display: grid;
  flex: none;
  place-items: center;
  width: 18px;
  height: 18px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--tagc-subtle);
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}
.tagc-remove::before { content: ""; position: absolute; inset: -4px; }
.tagc-remove:hover { background: var(--tagc-chip-armed); color: var(--tagc-ink); }
.tagc-remove svg { display: block; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; }

.tagc-input {
  flex: 1 0 80px;
  min-width: 80px;
  height: 24px;
  margin: 0;
  padding: 0 6px;
  border: 0;
  outline: 0;
  background: transparent;
  font: inherit;
  font-size: var(--tagc-fs);
  color: var(--tagc-ink);
}
.tagc-input::placeholder { color: var(--tagc-faint); opacity: 1; }
.tagc-input:disabled { cursor: not-allowed; }

.tagc-foot { display: flex; align-items: flex-start; gap: 12px; min-width: 0; }
.tagc-message { flex: 1; min-width: 0; margin: 0; font-size: 12px; line-height: 16px; color: var(--tagc-subtle); overflow-wrap: anywhere; animation: tagc-message 260ms var(--tagc-ease); }
.tagc[data-invalid] .tagc-message { color: var(--tagc-danger); }
.tagc-count { flex: none; margin-left: auto; font-size: 12px; line-height: 16px; font-variant-numeric: tabular-nums; color: var(--tagc-faint); }
.tagc-count[data-full] { color: var(--tagc-muted); }
.tagc-sr { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }

/* Touch screens: taller chips and a bigger × */
@media (pointer: coarse) {
  .tagc-box { min-height: 40px; }
  .tagc-chip { height: 30px; font-size: 14px; }
  .tagc-remove { width: 24px; height: 24px; }
  .tagc-input { height: 30px; }
}

@keyframes tagc-in {
  from { opacity: 0; transform: scale(0.85); filter: blur(2px); }
}
@keyframes tagc-flash {
  20%, 60% { background: var(--tagc-flash); }
}
@keyframes tagc-message {
  from { opacity: 0; transform: translateY(-3px); filter: blur(2px); }
}

@media (prefers-reduced-motion: reduce) {
  .tagc * { animation-duration: 1ms !important; transition-duration: 1ms !important; }
}
</style>
