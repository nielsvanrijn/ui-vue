<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, TransitionGroup, useId, useTemplateRef } from 'vue'

const props = withDefaults(defineProps<{
  /** The chips, for v-model */
  modelValue: string[]
  placeholder?: string
  /** Accessible name of the text field */
  inputLabel: string
  /** Label of the + button */
  addLabel: string
  /** Accessible name of the chip list */
  listLabel: string
  /** Turns typed text into a chip value, or returns an error to show under the field */
  normalize?: (raw: string) => { value?: string, error?: string }
  /** Quiet line under the chips when there is no error */
  hint?: string
  /** A letter tile before each chip */
  mono?: boolean
  /** Space also adds a chip (comma and Enter always do) */
  spaceAdds?: boolean
  /** Shown when Continue is pressed without any chip */
  emptyError?: string
  inputmode?: 'text' | 'url'
  autocomplete?: string
  autoFocus?: boolean
  /** Types this once on load, then adds it; stops when someone types */
  autoType?: string
}>(), {
  placeholder: '',
  normalize: (raw: string) => ({ value: raw.trim() }),
  hint: '',
  mono: false,
  spaceAdds: false,
  emptyError: undefined,
  inputmode: 'text',
  autocomplete: 'off',
  autoFocus: false,
  autoType: undefined,
})
const emit = defineEmits<{ 'update:modelValue': [chips: string[]], 'draft': [text: string], 'submit': [chips: string[]] }>()

const input = useTemplateRef<HTMLInputElement>('input')
const hintId = useId()
const draft = ref('')
const error = ref('')
let typing: ReturnType<typeof setTimeout> | undefined

const canAdd = computed(() => draft.value.trim().length > 0)
const canGo = computed(() => props.modelValue.length > 0 || canAdd.value)

function setDraft(text: string) {
  draft.value = text
  error.value = ''
  emit('draft', text)
}

/** Adds each text as a chip; stops at the first one that isn't valid and leaves it in the field */
function add(texts: string[]): boolean {
  const next = [...props.modelValue]
  for (const [i, text] of texts.entries()) {
    const raw = text.trim()
    if (!raw) continue
    const { value, error: problem } = props.normalize(raw)
    const problemText = !value
      ? problem ?? 'That doesn\'t look right'
      : next.some(c => c.toLowerCase() === value.toLowerCase()) ? `${value} is already added` : ''
    if (problemText) {
      if (next.length !== props.modelValue.length) emit('update:modelValue', next)
      draft.value = texts.slice(i).join(', ')
      emit('draft', draft.value)
      error.value = problemText
      return false
    }
    next.push(value!)
  }
  if (next.length !== props.modelValue.length) emit('update:modelValue', next)
  return true
}

function commit(): boolean {
  if (!add([draft.value])) return false
  setDraft('')
  return true
}

function remove(index: number) {
  emit('update:modelValue', props.modelValue.filter((_, i) => i !== index))
  error.value = ''
  input.value?.focus()
}

function submit() {
  stopTyping()
  if (draft.value.trim()) {
    if (!commit()) return
    // The new chip arrives through v-model on the next tick
    nextTick(() => emit('submit', props.modelValue))
    return
  }
  if (!props.modelValue.length) {
    error.value = props.emptyError ?? 'Add at least one'
    return
  }
  emit('submit', props.modelValue)
}

function onInput(e: Event) {
  stopTyping()
  const value = (e.target as HTMLInputElement).value
  const parts = value.split(props.spaceAdds ? /[,\s]+/ : /,/)
  if (parts.length < 2) return setDraft(value)
  const rest = parts.pop() ?? ''
  if (add(parts)) setDraft(rest)
}

function onKeydown(e: KeyboardEvent) {
  stopTyping()
  if (e.key === 'Enter') {
    e.preventDefault()
    if (draft.value.trim()) commit()
    else submit()
  }
  else if (e.key === 'Backspace' && !draft.value && props.modelValue.length) {
    e.preventDefault()
    const last = props.modelValue[props.modelValue.length - 1]!
    emit('update:modelValue', props.modelValue.slice(0, -1))
    setDraft(last)
  }
}

function stopTyping() {
  clearTimeout(typing)
  typing = undefined
}

function autoTypeStep(text: string, i: number) {
  if (i <= text.length) {
    setDraft(text.slice(0, i))
    typing = setTimeout(() => autoTypeStep(text, i + 1), 70 + Math.random() * 50)
  }
  else {
    typing = setTimeout(() => {
      typing = undefined
      commit()
    }, 700)
  }
}

onMounted(() => {
  if (props.autoFocus) input.value?.focus({ preventScroll: true })
  if (props.autoType && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    typing = setTimeout(() => autoTypeStep(props.autoType!, 1), 1000)
  }
  else if (props.autoType) {
    setDraft(props.autoType)
    commit()
  }
})
onBeforeUnmount(stopTyping)
</script>

<template>
  <form class="obf-field" novalidate @submit.prevent="submit">
    <div class="obf-wrap">
      <span class="obf-glow" aria-hidden="true" />
      <div class="obf-box">
        <input
          ref="input"
          class="obf-input"
          :value="draft"
          :placeholder="placeholder"
          :aria-label="inputLabel"
          :aria-describedby="hintId"
          :aria-invalid="error ? 'true' : undefined"
          :inputmode="inputmode"
          :autocomplete="autocomplete"
          autocapitalize="off"
          spellcheck="false"
          @input="onInput"
          @keydown="onKeydown"
        >
        <button type="button" class="obf-btn" :aria-label="addLabel" :title="addLabel" :disabled="!canAdd" @click="commit(); input?.focus()">
          <UIcon name="i-hugeicons-add-01" class="size-3.5" />
        </button>
        <button type="submit" class="obf-btn obf-btn-go" aria-label="Continue" title="Continue" :data-idle="!canGo || undefined">
          <UIcon name="i-hugeicons-arrow-right-02" class="size-3.5" />
        </button>
      </div>
    </div>
    <TransitionGroup tag="ul" name="obf-chip" class="obf-chips" :aria-label="listLabel">
      <li v-for="(chip, i) in modelValue" :key="chip" class="obf-chip" :data-mono="mono || undefined">
        <span v-if="mono" class="obd-mono obd-mono-sm" aria-hidden="true">{{ chip.charAt(0).toUpperCase() }}</span>
        <span class="obf-chip-text" :title="chip">{{ chip }}</span>
        <button type="button" class="obf-chip-x" :aria-label="`Remove ${chip}`" @click="remove(i)">
          <UIcon name="i-hugeicons-cancel-01" class="size-3" />
        </button>
      </li>
    </TransitionGroup>
    <p :id="hintId" class="obf-hint" :data-error="error ? '' : undefined" aria-live="polite">
      {{ error || hint }}
    </p>
  </form>
</template>

<style>
.obf-field {
  position: relative;
  display: grid;
}
.obf-wrap {
  position: relative;
}
.obf-glow {
  position: absolute;
  z-index: 0;
  inset: -14px -24px;
  border-radius: 40px;
  background:
    radial-gradient(40% 70% at 18% 60%, var(--ob-blue), transparent 70%),
    radial-gradient(40% 70% at 52% 50%, var(--ob-purple), transparent 70%),
    radial-gradient(40% 70% at 86% 45%, var(--ob-pink), transparent 70%);
  filter: blur(28px);
  opacity: var(--ob-glow);
  pointer-events: none;
  animation: obf-drift 9s ease-in-out infinite alternate;
}
.obf-box {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 44px;
  padding: 0 8px 0 14px;
  border-radius: 12px;
  background: var(--ob-card);
  box-shadow: var(--ob-shadow-firm);
  transition: box-shadow 0.16s;
}
.obf-box:has(.obf-input[aria-invalid]) {
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--ob-red) 60%, transparent), 0 2px 6px rgba(0, 0, 0, 0.1);
}
.obf-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  background: transparent;
  outline: none;
}
.ob-root .obf-input:focus-visible {
  outline: none;
}
.obf-input::placeholder {
  color: var(--ob-faint);
}
.obf-btn {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--ob-card);
  box-shadow: var(--ob-shadow);
  transition: opacity 0.16s, transform 0.16s cubic-bezier(0.23, 1, 0.32, 1), box-shadow 0.16s;
}
.obf-btn:active:not(:disabled) {
  transform: scale(0.94);
}
.obf-btn:disabled,
.obf-btn[data-idle] {
  opacity: 0.45;
}
.obf-btn-go {
  background: var(--ob-dark);
  color: var(--ob-on-dark);
  box-shadow: none;
}
.obf-chips {
  position: relative;
  min-height: 26px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  margin-top: 10px;
}
.obf-chip {
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  height: 26px;
  padding: 0 4px 0 9px;
  border-radius: 7px;
  background: var(--ob-card);
  box-shadow: var(--ob-shadow);
  font-weight: 500;
  animation: obd-in 0.36s cubic-bezier(0.23, 1, 0.32, 1) backwards;
}
/* Chips already there glide aside when one is added or removed */
.obf-chip-move {
  transition: transform 0.42s cubic-bezier(0.23, 1, 0.32, 1);
}
.obf-chip[data-mono] {
  padding-left: 6px;
}
.obf-chip-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.obf-chip-x {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  margin-left: -2px;
  border-radius: 4px;
  color: var(--ob-faint);
}
.obf-chip-x:hover {
  background: var(--ob-line);
  color: var(--ob-ink);
}
.obf-hint {
  position: absolute;
  top: 100%;
  right: 0;
  left: 0;
  margin-top: 12px;
  color: var(--ob-faint);
  font-size: 12px;
  line-height: 16px;
  text-align: center;
}
.obf-hint[data-error] {
  color: var(--ob-red);
}
@keyframes obf-drift {
  to { transform: translateX(12px) scale(1.04); }
}
@media (prefers-reduced-motion: reduce) {
  .obf-glow, .obf-chip { animation: none; }
  .obf-chip-move { transition: none; }
}
</style>
