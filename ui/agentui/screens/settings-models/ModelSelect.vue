<script setup lang="ts">
import Select from '../../inputs/select/Select.vue'
import type { ModelOption } from './models'

withDefaults(defineProps<{
  modelValue: string | null
  options: ModelOption[]
  placeholder?: string
  disabled?: boolean
  /** Names the picker for screen readers */
  label: string
}>(), { placeholder: 'Choose…' })

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
</script>

<!-- A default-model picker: brand marks in their own colours -->
<template>
  <Select
    :model-value="modelValue"
    :options="options"
    :placeholder="placeholder"
    :disabled="disabled"
    :aria-label="label"
    class="w-50"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <template #icon="{ option }">
      <UIcon :name="option.icon!" class="size-[15px]" :style="(option as ModelOption).color ? { color: (option as ModelOption).color } : undefined" />
    </template>
  </Select>
</template>
