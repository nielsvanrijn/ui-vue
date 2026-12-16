<script setup lang="ts">
import { computed, ref } from 'vue'
import ColorPickerCard from './ColorPickerCard.vue'
import { FALLBACK, type ColorPreset } from './color'

// The same card as ColorPicker, without the button – for a form or a settings page
const props = withDefaults(defineProps<{
  /** The color as hex, for v-model */
  modelValue?: string
  defaultValue?: string
  alpha?: boolean
  presets?: ColorPreset[]
}>(), { modelValue: undefined, defaultValue: FALLBACK })
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const own = ref(props.defaultValue)
const value = computed(() => props.modelValue ?? own.value)
function setValue(v: string) {
  if (props.modelValue === undefined) own.value = v
  emit('update:modelValue', v)
}
</script>

<template>
  <div class="clpc clpc--inline">
    <ColorPickerCard :model-value="value" :alpha="alpha" :presets="presets" @update:model-value="setValue" />
  </div>
</template>
