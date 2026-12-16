<script setup lang="ts">
import { ref } from 'vue'
import Combobox, { type ComboboxOption } from './Combobox.vue'

const people: ComboboxOption[] = [
  { value: 'maya', label: 'Maya Chen', hint: 'Product Designer', avatar: true, group: 'Design' },
  { value: 'jonas', label: 'Jonas Weber', hint: 'Design Lead', avatar: true, group: 'Design' },
  { value: 'priya', label: 'Priya Raman', hint: 'Brand Designer', avatar: true, group: 'Design' },
  { value: 'sara', label: 'Sara Okafor', hint: 'Staff Engineer', avatar: true, group: 'Engineering' },
  { value: 'leo', label: 'Leo Martins', hint: 'Frontend', avatar: true, group: 'Engineering' },
  { value: 'nina', label: 'Nina Petrova', hint: 'Backend', avatar: true, group: 'Engineering' },
  { value: 'tom', label: 'Tom Becker', hint: 'iOS', avatar: true, group: 'Engineering' },
  { value: 'elif', label: 'Elif Yilmaz', hint: 'Head of Product', avatar: true, group: 'Product' },
  { value: 'daniel', label: 'Daniel Kim', hint: 'Product Manager', avatar: true, group: 'Product' },
  { value: 'lucas', label: 'Lucas Moreau', hint: 'Product Analyst', avatar: true, group: 'Product' },
]

const reviewers = ref<string[]>([])
</script>

<template>
  <div class="mx-auto flex min-h-120 w-full max-w-105 flex-col py-4">
    <Combobox
      v-model="reviewers"
      label="Reviewers"
      :options="people"
      placeholder="Add reviewers…"
      :max-visible-tags="4"
      creatable
      :create-label="text => `Invite “${text}”`"
      default-open
    />
  </div>
</template>
