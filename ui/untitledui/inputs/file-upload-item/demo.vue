<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import DraggableFile from './DraggableFile.vue'
import FileUploadDropZone from './FileUploadDropZone.vue'
import FileUploadItem from './FileUploadItem.vue'

interface UploadedFile { id: string, name: string, size: number, progress: number, type?: string, failed?: boolean }

const files = ref<UploadedFile[]>([
  { id: 'file-01', name: 'Example dashboard screenshot.jpg', type: 'jpg', size: 720 * 1024, progress: 50 },
  { id: 'file-02', name: 'Tech design requirements_2.pdf', type: 'pdf', size: 720 * 1024, progress: 100 },
  { id: 'file-03', name: 'Tech design requirements.pdf', type: 'pdf', size: 1024 * 1024, progress: 0, failed: true },
])

// A fake upload: one percent every 100 ms
const timers = new Set<ReturnType<typeof setInterval>>()
function upload(id: string) {
  const timer = setInterval(() => {
    const file = files.value.find(f => f.id === id)
    if (!file || file.progress >= 100) {
      clearInterval(timer)
      timers.delete(timer)
      return
    }
    file.progress++
  }, 100)
  timers.add(timer)
}
onBeforeUnmount(() => timers.forEach(clearInterval))

function onDrop(dropped: File[]) {
  const added = dropped.map(f => ({ id: Math.random().toString(36).slice(2), name: f.name, size: f.size, type: f.type, progress: 0 }))
  files.value = [...added, ...files.value]
  added.forEach(f => upload(f.id))
}

function retry(file: UploadedFile) {
  file.failed = false
  file.progress = 0
  upload(file.id)
}
</script>

<template>
  <div data-drag-constraint class="mx-auto flex w-full max-w-lg flex-col gap-6">
    <div class="hidden max-w-full grid-cols-[repeat(3,146px)] justify-between gap-2 md:grid">
      <DraggableFile name="chatgpt-clone.ts" type="application/typescript" :size="512 * 1024" @drop="onDrop([$event])" />
      <DraggableFile name="commercial.mp4" type="video/mp4" :size="2253 * 1024" @drop="onDrop([$event])" />
      <DraggableFile name="invoice.pdf" type="application/pdf" :size="1229 * 1024" @drop="onDrop([$event])" />
    </div>
    <div class="flex flex-col gap-4">
      <FileUploadDropZone @drop="onDrop" />
      <TransitionGroup tag="ul" class="relative flex flex-col gap-3" move-class="transition duration-200" enter-from-class="opacity-0" leave-to-class="opacity-0" enter-active-class="transition duration-200" leave-active-class="absolute w-full transition duration-200">
        <FileUploadItem
          v-for="file in files"
          :key="file.id"
          v-bind="file"
          @delete="files = files.filter(f => f.id !== file.id)"
          @retry="retry(file)"
        />
      </TransitionGroup>
    </div>
  </div>
</template>
