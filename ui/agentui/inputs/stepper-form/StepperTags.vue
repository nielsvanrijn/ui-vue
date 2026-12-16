<script setup lang="ts">
import { computed, inject, nextTick, ref } from 'vue'
import { EMAIL, STEPPER_FIELD } from './stepper'

const props = withDefaults(defineProps<{
  /** Returns a message for an entry that can't be added; emails by default */
  validate?: (entry: string) => string | undefined
  max?: number
  placeholder?: string
  /** Placeholder once there are chips */
  addPlaceholder?: string
}>(), {
  validate: (e: string) => (EMAIL.test(e) ? undefined : 'That doesn\'t look like an email address'),
  placeholder: 'name@company.com',
  addPlaceholder: 'Add another',
})
const model = defineModel<string[]>({ default: () => [] })

const field = inject(STEPPER_FIELD, null)
const text = ref('')
const input = ref<HTMLInputElement>()
const scroller = ref<HTMLElement>()
const full = computed(() => props.max !== undefined && model.value.length >= props.max)
const describedBy = computed(() => [field?.invalid.value && field.messageId, field?.hintId].filter(Boolean).join(' ') || undefined)

// Adds every entry in the text; keeps the ones that fail in the field with their message
function commit(raw: string) {
  const parts = raw.split(/[,;\s]+/).map(s => s.trim()).filter(Boolean)
  if (!parts.length) return true
  const next = [...model.value]
  const bad: string[] = []
  let message: string | undefined
  for (const p of parts) {
    if (next.some(v => v.toLowerCase() === p.toLowerCase())) continue
    if (props.max !== undefined && next.length >= props.max) {
      message = `Up to ${props.max}`
      bad.push(p)
      continue
    }
    const m = props.validate(p)
    if (m) {
      message ??= m
      bad.push(p)
    }
    else next.push(p)
  }
  if (next.length !== model.value.length) model.value = next
  text.value = bad.join(', ')
  field?.setLocalError(message)
  nextTick(() => scroller.value?.scrollTo({ left: scroller.value.scrollWidth, behavior: 'smooth' }))
  return !bad.length
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter') {
    // Empty: let the form's own submit continue
    if (!text.value.trim()) return
    e.preventDefault()
    commit(text.value)
  }
  else if (e.key === ',' || e.key === ';') {
    e.preventDefault()
    commit(text.value)
  }
  else if (e.key === 'Backspace' && !text.value && model.value.length) {
    e.preventDefault()
    remove(model.value.length - 1)
  }
}
function onInput() {
  if (field && text.value === '') field.setLocalError(undefined)
}
function onPaste(e: ClipboardEvent) {
  const data = e.clipboardData?.getData('text') ?? ''
  if (!/[,;\s]/.test(data.trim())) return
  e.preventDefault()
  commit(`${text.value}${data}`)
}
function remove(i: number) {
  model.value = model.value.filter((_, j) => j !== i)
  input.value?.focus()
}
</script>

<template>
  <div class="stp-field flex h-8 min-w-0 items-center rounded-lg pointer-coarse:h-10" :data-invalid="field?.invalid.value || undefined" @click.self="input?.focus()">
    <div ref="scroller" class="stp-tags flex h-full min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1 [scrollbar-width:none]" @click.self="input?.focus()">
      <TransitionGroup name="stp-chip" tag="ul" class="m-0 flex shrink-0 list-none gap-1 p-0" aria-label="Added">
        <li
          v-for="(v, i) in model"
          :key="v"
          class="stp-tag inline-flex h-6 shrink-0 items-center gap-0.5 rounded-md pr-[3px] pl-2 text-xs leading-4 font-medium whitespace-nowrap"
        >
          {{ v }}
          <button type="button" class="stp-x grid size-[18px] cursor-pointer place-items-center rounded outline-none" :aria-label="`Remove ${v}`" @click="remove(i)">
            <svg class="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" /></svg>
          </button>
        </li>
      </TransitionGroup>
      <input
        :id="field?.inputId"
        ref="input"
        v-model="text"
        type="text"
        inputmode="email"
        autocomplete="off"
        :disabled="full"
        class="h-full min-w-[120px] flex-1 bg-transparent px-1.5 text-[var(--stp-text)] outline-none placeholder:text-[var(--stp-faint)] pointer-coarse:text-base"
        :placeholder="model.length ? addPlaceholder : placeholder"
        :aria-invalid="field?.invalid.value || undefined"
        :aria-describedby="describedBy"
        @keydown="onKey"
        @input="onInput"
        @paste="onPaste"
        @blur="text.trim() && commit(text)"
      >
    </div>
  </div>
</template>

<style>
.stp-tag { background: var(--stp-track); color: var(--stp-text); }
.stp-x { color: var(--stp-icon); transition: color 100ms ease, background-color 100ms ease; }
.stp-x:hover { color: var(--stp-strong); background: var(--stp-track); }
.stp-x:focus-visible { box-shadow: 0 0 0 2px var(--ui-primary); }
.stp-chip-enter-active { animation: stp-chip 260ms cubic-bezier(0.22, 1, 0.36, 1); }
.stp-chip-leave-active { transition: opacity 180ms ease, max-width 220ms cubic-bezier(0.22, 1, 0.36, 1), padding 220ms ease, margin 220ms ease; max-width: 240px; overflow: hidden; }
.stp-chip-leave-to { opacity: 0; max-width: 0; padding-left: 0; padding-right: 0; margin-right: -4px; }
@keyframes stp-chip { from { opacity: 0; transform: scale(0.8); } }
@media (prefers-reduced-motion: reduce) {
  .stp-chip-enter-active, .stp-chip-leave-active { animation: none; transition: none; }
}
</style>
