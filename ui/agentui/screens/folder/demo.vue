<script setup lang="ts">
import { ref } from 'vue'
import FolderScreen from './FolderScreen.vue'
import FilesScreen from '../files/FilesScreen.vue'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'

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
  <div class="as-vars flex h-full flex-col bg-(--as-page)">
    <div class="min-h-0 flex-1">
      <FolderScreen v-if="folder" :folder="folder" :loading="state === 'loading'" :empty="state === 'empty'" @navigate="go" />
      <FilesScreen v-else :loading="state === 'loading'" :empty="state === 'empty'" @navigate="go" />
    </div>
    <div class="flex h-[52px] shrink-0 items-center justify-center">
      <SegmentedControl
        v-model="state"
        size="sm"
        variant="tray"
        aria-label="Demo state"
        :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]"
      />
    </div>
  </div>
</template>
