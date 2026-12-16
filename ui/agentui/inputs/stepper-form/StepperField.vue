<script setup lang="ts">
import { computed, inject, provide, ref, useId, watch } from 'vue'
import { STEPPER_FIELD, STEPPER_FORM } from './stepper'

const props = defineProps<{
  /** The key its message has in the step's validate */
  name: string
  label: string
  hint?: string
  optional?: boolean
}>()

const form = inject(STEPPER_FORM, null)
const id = useId()
const local = ref<string>()
const message = computed(() => local.value || form?.errors.value[props.name] || '')
const invalid = computed(() => !!message.value)

provide(STEPPER_FIELD, {
  name: props.name,
  inputId: `${id}-input`,
  messageId: `${id}-msg`,
  hintId: props.hint ? `${id}-hint` : undefined,
  invalid,
  setLocalError: (m) => {
    local.value = m
    if (m) shake()
  },
})

// The control shakes once on every failed Continue that leaves this field invalid
const box = ref<HTMLElement>()
function shake() {
  const el = box.value
  if (!el) return
  el.classList.remove('stp-shake')
  void el.offsetWidth
  el.classList.add('stp-shake')
}
watch(() => form?.shake.value, () => {
  if (invalid.value) shake()
})
</script>

<template>
  <div class="min-w-0">
    <label :for="`${id}-input`" class="flex items-baseline justify-between gap-2 pl-0.5 text-xs leading-4 font-medium text-[var(--stp-muted)]">
      <span class="truncate">{{ label }}</span>
      <span v-if="optional" class="shrink-0 font-normal text-[var(--stp-dim)]">Optional</span>
    </label>
    <div ref="box" class="mt-1.5" @animationend="box?.classList.remove('stp-shake')">
      <slot />
    </div>
    <div class="stp-msg grid" :data-open="invalid || undefined">
      <div class="min-h-0 overflow-hidden">
        <p :id="`${id}-msg`" class="m-0 pt-1.5 pl-0.5 text-xs leading-4 text-[var(--stp-red)]">
          <span v-if="message" :key="message" class="stp-in inline-block">{{ message }}</span>
        </p>
      </div>
    </div>
    <div v-if="hint" class="stp-msg grid" :data-open="!invalid || undefined">
      <div class="min-h-0 overflow-hidden">
        <p :id="`${id}-hint`" class="m-0 pt-1.5 pl-0.5 text-xs leading-4 text-[var(--stp-dim)]">
          {{ hint }}
        </p>
      </div>
    </div>
  </div>
</template>

<style>
.stp-msg { grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease; }
.stp-msg[data-open] { grid-template-rows: 1fr; opacity: 1; }
.stp-shake { animation: stp-shake 380ms cubic-bezier(0.36, 0.07, 0.19, 0.97); }
@keyframes stp-shake {
  15%, 85% { transform: translateX(-1px); }
  30%, 70% { transform: translateX(3px); }
  45%, 55% { transform: translateX(-4px); }
}
@media (prefers-reduced-motion: reduce) {
  .stp-shake { animation: none; }
}
</style>
