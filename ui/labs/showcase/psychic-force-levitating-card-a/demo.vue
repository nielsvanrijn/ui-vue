<script setup lang="ts">
import { ref } from 'vue'
import PsychicBoardA, { type BoardColumn } from './PsychicBoardA.vue'

const columns = ref<BoardColumn[]>([
  {
    id: 'next',
    title: 'Up next',
    color: '#a1a1aa',
    cards: [
      { id: 'ui-214', code: 'UI-214', title: 'Command palette', label: 'Feature', assignee: 'MK' },
      { id: 'ui-221', code: 'UI-221', title: 'Empty states for reports', label: 'Design', assignee: 'JO' },
    ],
  },
  {
    id: 'doing',
    title: 'In progress',
    color: '#8b5cf6',
    cards: [
      { id: 'ui-208', code: 'UI-208', title: 'Bulk edit in tables', label: 'Feature', assignee: 'SR' },
    ],
  },
  {
    id: 'done',
    title: 'Done',
    color: '#22c55e',
    cards: [
      { id: 'ui-197', code: 'UI-197', title: 'Faster search index', label: 'Backend', assignee: 'TB' },
    ],
  },
])
</script>

<template>
  <div class="mx-auto w-full max-w-180">
    <PsychicBoardA v-model="columns" label="Sprint board" />
  </div>
</template>
