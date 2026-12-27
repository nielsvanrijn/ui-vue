<script setup lang="ts">
import { ref } from 'vue'
import BurnFileListA, { type BurnFile } from './BurnFileListA.vue'

const all: BurnFile[] = [
  { id: 1, name: 'Brand film – final v7.mp4', meta: '1.2 GB · Edited yesterday', icon: 'i-lucide-film' },
  { id: 2, name: 'Quarterly forecast.xlsx', meta: '84 KB · Edited 2 hours ago', icon: 'i-lucide-file-spreadsheet' },
  { id: 3, name: 'Awkward team photo.heic', meta: '6.1 MB · Added on Friday', icon: 'i-lucide-image' },
  { id: 4, name: 'Notes to self.md', meta: '3 KB · Edited in March', icon: 'i-lucide-file-text' },
]
const files = ref([...all])
</script>

<template>
  <div class="flex w-full justify-center">
    <BurnFileListA v-model="files" title="Downloads">
      <template #empty>
        <p>Nothing left to burn.</p>
        <UButton class="mt-3" label="Bring them back" size="sm" color="neutral" variant="soft" @click="files = [...all]" />
      </template>
    </BurnFileListA>
  </div>
</template>
