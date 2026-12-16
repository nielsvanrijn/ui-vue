<script setup lang="ts">
import { computed, inject } from 'vue'
import { STEPPER_FIELD } from './stepper'

defineOptions({ inheritAttrs: false })
defineProps<{
  /** Fixed text in front, e.g. "acme.app/" */
  prefix?: string
}>()
const model = defineModel<string>({ default: '' })

const field = inject(STEPPER_FIELD, null)
const describedBy = computed(() => [field?.invalid.value && field.messageId, field?.hintId].filter(Boolean).join(' ') || undefined)
</script>

<template>
  <div class="stp-field flex h-8 min-w-0 items-center rounded-lg pointer-coarse:h-10" :data-invalid="field?.invalid.value || undefined">
    <span v-if="prefix" class="shrink-0 pl-2.5 text-[var(--stp-dim)] select-none pointer-coarse:text-base">{{ prefix }}</span>
    <input
      :id="field?.inputId"
      v-model="model"
      v-bind="$attrs"
      :name="($attrs.name as string | undefined) ?? field?.name"
      class="h-full w-full min-w-0 bg-transparent text-[var(--stp-text)] outline-none placeholder:text-[var(--stp-faint)] pointer-coarse:text-base"
      :class="prefix ? 'pr-2.5' : 'px-2.5'"
      :aria-invalid="field?.invalid.value || undefined"
      :aria-describedby="describedBy"
    >
  </div>
</template>

<style>
.stp-field {
  background: var(--stp-field);
  box-shadow: var(--stp-sh);
  transition: box-shadow 120ms ease;
}
.stp-field:focus-within { box-shadow: var(--stp-sh-focus); }
.stp-field[data-invalid] { box-shadow: 0 0 0 0.5px var(--stp-red), 0 1px 2px rgba(240, 68, 56, 0.08); }
.stp-field[data-invalid]:focus-within { box-shadow: 0 0 0 0.5px var(--stp-red), 0 0 0 3px color-mix(in oklab, var(--stp-red) 14%, transparent); }
</style>
