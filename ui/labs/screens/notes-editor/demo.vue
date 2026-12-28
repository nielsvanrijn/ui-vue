<script setup lang="ts">
import { computed, ref } from 'vue'
import ScreenStateBar from '../../../agentui/screens/_demo/ScreenStateBar.vue'
import NotesEditorScreen from './NotesEditorScreen.vue'
import { DOCS, type NoteDoc } from './data'

const state = ref<'draft' | 'published' | 'private'>('draft')

const docs = computed<NoteDoc[]>(() => DOCS.map((d) => {
  if (d.id !== 'fridays' || state.value === 'draft') return d
  if (state.value === 'private') return { ...d, onlyMe: true }
  return { ...d, published: '28 December', sections: d.sections.map(s => s.id === 'fridays-2' ? { ...s, private: true } : s) }
}))
</script>

<template>
  <ScreenStateBar
    v-model="state"
    :options="[{ value: 'draft', label: 'Draft' }, { value: 'published', label: 'Published' }, { value: 'private', label: 'Private' }]"
  >
    <NotesEditorScreen :key="state" :docs="docs" />
  </ScreenStateBar>
</template>
