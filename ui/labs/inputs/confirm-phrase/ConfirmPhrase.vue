<script lang="ts">
let measurer: CanvasRenderingContext2D | null | undefined

/** Width of `text` in the input's font, to find the caret */
function textWidth(input: HTMLInputElement, text: string) {
  measurer ??= document.createElement('canvas').getContext('2d')
  if (!measurer) return 0
  const cs = getComputedStyle(input)
  measurer.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
  const spacing = parseFloat(cs.letterSpacing) || 0
  return measurer.measureText(text).width + spacing * text.length
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'
import { SPARKS_ENGINES, useElectric, type SparksEngine } from '../../effects/electric-sparks/useElectric'

const props = withDefaults(defineProps<{
  /** The text to type */
  phrase: string
  /** Replaces the default "Type <phrase> to confirm" label */
  label?: string
  /** Shown under the field while the text matches so far */
  description?: string
  /** Shown under the field while the text does not match */
  mismatchText?: string
  /** Shown under the field once the phrase is typed */
  armedText?: string
  /** Shown under the field after confirming, and announced */
  confirmedText?: string
  caseSensitive?: boolean
  /** Show the confirm button; Enter confirms either way */
  button?: boolean
  /** Accessible name of the confirm button */
  confirmLabel?: string
  /** Icon of the confirm button */
  icon?: string
  /** Icon of the confirm button once confirmed */
  confirmedIcon?: string
  /** Any CSS colour for the sparks and the meter; defaults to the theme's primary */
  color?: string
  /** Any CSS colour for the jolt on a mismatch */
  errorColor?: string
  /** Room in px around the field for sparks; defaults to each engine's own */
  spread?: number
  /** Electric engine; `random` picks another one for every attempt */
  engine?: SparksEngine | 'random'
  disabled?: boolean
  autofocus?: boolean
}>(), {
  label: undefined,
  description: undefined,
  mismatchText: 'That doesn’t match',
  armedText: 'Press Enter to confirm',
  confirmedText: 'Confirmed',
  caseSensitive: true,
  button: true,
  confirmLabel: 'Confirm',
  icon: 'i-lucide-arrow-right',
  confirmedIcon: 'i-lucide-check',
  color: 'var(--ui-primary)',
  errorColor: 'var(--ui-error)',
  spread: undefined,
  engine: 'random',
  disabled: false,
  autofocus: false,
})

const model = defineModel<string>({ default: '' })
const emit = defineEmits<{
  /** The typed text matches the phrase */
  complete: [value: string]
  /** Confirmed with Enter or the button */
  confirm: [value: string]
}>()

defineSlots<{
  label?: (props: { phrase: string }) => unknown
  icon?: (props: { armed: boolean, confirmed: boolean }) => unknown
}>()

const id = useId()
const hintId = `${id}-hint`

const norm = (s: string) => props.caseSensitive ? s : s.toLocaleLowerCase()

/** Length of the correctly typed start of the phrase */
function matchedLength(value: string) {
  const a = norm(value)
  const b = norm(props.phrase)
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  return i
}

const confirmed = ref(false)
const matched = computed(() => matchedLength(model.value))
const complete = computed(() => norm(model.value) === norm(props.phrase))
const mismatch = computed(() => model.value.length > matched.value)
const armed = computed(() => complete.value && !confirmed.value && !props.disabled)
const progress = computed(() => props.phrase.length ? matched.value / props.phrase.length : 0)

const hint = computed(() => confirmed.value
  ? props.confirmedText
  : complete.value ? props.armedText : mismatch.value ? props.mismatchText : props.description)

// A value set from outside that no longer matches undoes the confirmation
watch(complete, (on) => {
  if (!on) confirmed.value = false
})

const root = useTemplateRef<HTMLElement>('root')
const field = useTemplateRef<HTMLElement>('field')
const buttonWrap = useTemplateRef<HTMLElement>('buttonWrap')
const { trigger, next: nextEngine, canvasRef, room } = useElectric(
  () => field.value,
  computed(() => ({ color: props.color })),
  computed(() => ({ engine: props.engine, spread: props.spread })),
)
// An attempt starts on focus from outside or when typing into an emptied field; it keeps one engine
let typedSincePick = false
function newAttempt() {
  nextEngine()
  typedSincePick = false
}

function inputEl() {
  return field.value?.querySelector('input') ?? null
}

function caretPoint() {
  const input = inputEl()
  if (!input) return undefined
  const cs = getComputedStyle(input)
  const rect = input.getBoundingClientRect()
  const before = input.value.slice(0, input.selectionStart ?? input.value.length)
  const x = rect.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft) + textWidth(input, before) - input.scrollLeft
  return { x: Math.min(x, rect.right - parseFloat(cs.paddingRight)), y: rect.top + rect.height / 2 }
}

/** Lightning around the button, or the field when there is none */
function armTarget() {
  return buttonWrap.value ?? field.value ?? undefined
}

// Small repeat zaps on the armed button while focus is inside the component
const focusedWithin = ref(false)
let zapTimer: ReturnType<typeof setTimeout> | undefined

function scheduleZap() {
  clearTimeout(zapTimer)
  zapTimer = undefined
  if (!armed.value || !focusedWithin.value || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  zapTimer = setTimeout(() => {
    trigger(undefined, { preset: 'zap', target: armTarget() })
    scheduleZap()
  }, 400 + Math.random() * 800)
}

watch([armed, focusedWithin], scheduleZap)
onBeforeUnmount(() => clearTimeout(zapTimer))

function onFocusIn(e: FocusEvent) {
  const from = e.relatedTarget as Node | null
  const fromOutside = !from || !root.value?.contains(from)
  focusedWithin.value = true
  if (fromOutside && e.target === inputEl() && !confirmed.value) {
    newAttempt()
    trigger(undefined, { preset: 'trace' })
  }
}

function onFocusOut(e: FocusEvent) {
  const to = e.relatedTarget as Node | null
  if (!to || !root.value?.contains(to)) focusedWithin.value = false
}

// Effects follow typing only; a value set from outside updates the state quietly
function onUpdate(value: string | number | null | undefined) {
  if (confirmed.value) return
  const next = String(value ?? '')
  const prev = model.value
  const wasComplete = complete.value
  const wasMismatch = mismatch.value
  model.value = next
  if (!prev && next && typedSincePick) newAttempt()
  typedSincePick = true

  const nowMatched = matchedLength(next)
  const nowComplete = norm(next) === norm(props.phrase)
  if (nowComplete && !wasComplete) {
    trigger(caretPoint(), { preset: 'tick' })
    trigger(undefined, { preset: 'trace', target: armTarget(), intensity: 1.3 })
    trigger(undefined, { preset: 'burst', target: armTarget(), intensity: 0.6 })
    emit('complete', next)
  }
  else if (next.length > nowMatched) {
    if (next.length > prev.length || !wasMismatch) trigger(undefined, { preset: 'jolt', color: props.errorColor })
  }
  else if (nowMatched > matchedLength(prev)) {
    trigger(caretPoint(), { preset: 'tick' })
  }
}

function confirm() {
  if (props.disabled || confirmed.value) return
  if (!complete.value) {
    trigger(undefined, { preset: 'jolt', color: props.errorColor })
    return
  }
  confirmed.value = true
  const button = buttonWrap.value ?? undefined
  trigger(undefined, { preset: 'trace', intensity: 1.6 })
  trigger(undefined, { preset: 'burst', intensity: 1.6 })
  if (button) {
    trigger(undefined, { preset: 'trace', target: button, intensity: 1.6 })
    trigger(undefined, { preset: 'burst', target: button, intensity: 1.2 })
  }
  emit('confirm', model.value)
}

defineExpose({
  focus: () => inputEl()?.focus(),
  /** Clears the text and the confirmed state */
  reset: () => {
    confirmed.value = false
    model.value = ''
  },
})
</script>

<template>
  <div ref="root" class="cph flex w-full flex-col gap-2" @focusin="onFocusIn" @focusout="onFocusOut">
    <label :for="id" class="text-sm text-default">
      <slot name="label" :phrase="phrase">
        <template v-if="label">{{ label }}</template>
        <template v-else>
          Type <span class="cph-phrase font-medium text-highlighted">{{ phrase }}</span> to confirm
        </template>
      </slot>
    </label>

    <div class="relative flex items-stretch gap-2">
      <div ref="field" class="relative min-w-0 flex-1 rounded-md">
        <UInput
          :id="id"
          :model-value="model"
          :placeholder="phrase"
          :disabled="disabled"
          :readonly="confirmed"
          :autofocus="autofocus"
          size="lg"
          :color="mismatch ? 'error' : 'primary'"
          :highlight="mismatch || complete"
          :aria-invalid="mismatch || undefined"
          :aria-describedby="hintId"
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          class="w-full"
          :ui="{ base: 'cph-phrase' }"
          @update:model-value="onUpdate"
          @keydown.enter.prevent="confirm"
        />
      </div>

      <div v-if="button" ref="buttonWrap" class="flex rounded-md">
        <UButton
          size="lg"
          square
          :aria-label="confirmLabel"
          :color="confirmed ? 'success' : 'primary'"
          :variant="armed || confirmed ? 'solid' : 'outline'"
          :disabled="disabled || !complete"
          :aria-describedby="hintId"
          @click="confirm"
        >
          <slot name="icon" :armed="armed" :confirmed="confirmed">
            <UIcon :name="confirmed ? confirmedIcon : icon" class="size-5" />
          </slot>
        </UButton>
      </div>

      <canvas
        v-for="name in SPARKS_ENGINES"
        :key="name"
        :ref="canvasRef(name)"
        :data-engine="name"
        width="0"
        height="0"
        aria-hidden="true"
        class="pointer-events-none absolute z-10"
        :style="room(name)"
      />
    </div>

    <div class="h-0.5 rounded-full bg-accented" aria-hidden="true">
      <div
        class="cph-meter h-full rounded-full"
        :class="{ 'cph-meter-full': complete }"
        :style="{ width: `${(mismatch ? Math.max(progress, 0.04) : progress) * 100}%`, background: mismatch ? errorColor : color, '--cph-color': color }"
      />
    </div>

    <div class="flex min-h-5 items-start justify-between gap-3 text-xs">
      <p :id="hintId" aria-live="polite" :class="confirmed ? 'font-medium text-success' : complete ? 'font-medium text-highlighted' : mismatch ? 'text-error' : 'text-muted'">
        {{ hint }}
      </p>
      <span class="shrink-0 tabular-nums text-dimmed" aria-hidden="true">{{ matched }}/{{ phrase.length }}</span>
    </div>
  </div>
</template>

<style>
.cph-phrase {
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
}

.cph-meter {
  transition: width 0.18s cubic-bezier(0.2, 0.8, 0.2, 1), background-color 0.18s;
}

.cph-meter-full {
  box-shadow: 0 0 8px var(--cph-color);
}

@media (prefers-reduced-motion: reduce) {
  .cph-meter {
    transition: none;
  }
}
</style>
