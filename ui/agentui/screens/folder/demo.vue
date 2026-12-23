<script setup lang="ts">
import { ref } from 'vue'
import FolderScreen from './FolderScreen.vue'
import FilesScreen from '../files/FilesScreen.vue'
import ScreenStateBar from '../_demo/ScreenStateBar.vue'

const FOLDERS = ['Q3 Campaign', 'Brand assets', 'Hiring', 'Research']
// null shows the overview, like going back to Folders
const folder = ref<string | null>('Q3 Campaign')
const state = ref<'data' | 'loading' | 'empty'>('data')

function go(label: string) {
  if (FOLDERS.includes(label)) folder.value = label
  else if (label === 'Folders') folder.value = null
}
</script>

<template>
  <ScreenStateBar
    v-model="state"
    :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]"
  >
    <FolderScreen v-if="folder" :folder="folder" :loading="state === 'loading'" :empty="state === 'empty'" @navigate="go" />
    <FilesScreen v-else :loading="state === 'loading'" :empty="state === 'empty'" @navigate="go" />
  </ScreenStateBar>
</template>
