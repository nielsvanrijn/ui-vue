<script setup lang="ts">
import { ref } from 'vue'
import FolderScreen from './FolderScreen.vue'
import FilesScreen from '../files/FilesScreen.vue'

const FOLDERS = ['Q3 Campaign', 'Brand assets', 'Hiring', 'Research']
// null shows the overview, like going back to Folders
const folder = ref<string | null>('Q3 Campaign')

function go(label: string) {
  if (FOLDERS.includes(label)) folder.value = label
  else if (label === 'Folders') folder.value = null
}
</script>

<template>
  <FolderScreen v-if="folder" :folder="folder" @navigate="go" />
  <FilesScreen v-else @navigate="go" />
</template>
