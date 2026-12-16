<script setup lang="ts">
import { ref } from 'vue'
import FilterMenu, { type FilterGroup, type FilterValue } from './FilterMenu.vue'

const groups: FilterGroup[] = [
  {
    id: 'stage',
    label: 'Stage',
    options: [
      { id: 'new', label: 'New lead' },
      { id: 'qualified', label: 'Qualified' },
      { id: 'proposal', label: 'Proposal sent' },
      { id: 'negotiation', label: 'Negotiation' },
    ],
  },
  {
    id: 'size',
    label: 'Deal size',
    chipPrefix: 'Deal: ',
    options: [
      { id: 'xs', label: 'Under $5k' },
      { id: 's', label: '$5k–20k' },
      { id: 'm', label: '$20k–50k' },
      { id: 'l', label: 'Over $50k' },
    ],
  },
  {
    id: 'region',
    label: 'Region',
    options: [
      { id: 'dach', label: 'DACH' },
      { id: 'nordics', label: 'Nordics' },
      { id: 'uki', label: 'UK & Ireland' },
      { id: 'na', label: 'North America' },
      { id: 'apac', label: 'APAC' },
    ],
  },
]

const filters = ref<FilterValue>({ stage: ['qualified'], size: ['s'], region: ['dach'] })
</script>

<template>
  <!-- Like the original's preview: a 430px frame that centres the card at 1.1x, top-aligns it once it grows taller and clips 45px below -->
  <div class="grid h-[430px] w-full [place-items:safe_center] [clip-path:inset(-45px_-100vw)]">
    <FilterMenu v-model="filters" class="[zoom:1.1]" :groups="groups" />
  </div>
</template>
