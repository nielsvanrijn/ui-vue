<script setup lang="ts">
import { computed, ref } from 'vue'
import Select, { type SelectOption } from './Select.vue'

const roles: SelectOption[] = [
  { value: 'design', label: 'Design', icon: 'i-lucide-pencil' },
  { value: 'engineering', label: 'Engineering', icon: 'i-lucide-code-xml' },
  { value: 'product', label: 'Product', icon: 'i-lucide-chart-column' },
  { value: 'founder', label: 'Founder', icon: 'i-lucide-rocket' },
  { value: 'other', label: 'Something else', icon: 'i-lucide-user' },
]
const models: SelectOption[] = [
  { value: 'auto', label: 'Auto', description: 'Picks the model for each message' },
  { value: 'opus', label: 'Claude Opus 5.5', description: 'Best for hard, long questions' },
  { value: 'sonnet', label: 'Claude Sonnet 5.5', description: 'Fast and strong for most work' },
  { value: 'haiku', label: 'Claude Haiku 5.5', description: 'Quickest, for short answers' },
  { value: 'custom', label: 'Your own model', description: 'Add an endpoint in Models first', disabled: true },
]
const zones: SelectOption[] = [
  'Pacific Time – Los Angeles',
  'Mountain Time – Denver',
  'Central Time – Chicago',
  'Eastern Time – New York',
  'Brasília Time – São Paulo',
  'Greenwich Time – London',
  'Central European Time – Berlin',
  'Central European Time – Warsaw',
  'Eastern European Time – Athens',
  'Gulf Time – Dubai',
  'India Time – Mumbai',
  'China Time – Shanghai',
  'Japan Time – Tokyo',
  'Australian Eastern Time – Sydney',
].map(label => ({ value: label, label }))

const role = ref('design')
const model = ref('auto')
const zone = ref<string | null>(null)
const zoneError = computed(() => (zone.value ? undefined : 'Pick one, so reminders arrive on time.'))
</script>

<template>
  <form class="seld mx-auto grid w-full max-w-90" @submit.prevent>
    <Select v-model="role" :options="roles" label="Role" hint="Helps tailor suggestions to your work." name="role" />
    <Select v-model="model" :options="models" label="Default model" name="model" />
    <Select v-model="zone" :options="zones" label="Time zone" placeholder="Choose a time zone" :error="zoneError" name="timezone" required />
  </form>
</template>

<style>
.seld {
  gap: 18px;
  padding: 20px;
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
.dark .seld {
  background: #141416;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
</style>
