<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import PoolDropzoneA, { type PoolUpload, type PoolUploadContext } from './PoolDropzoneA.vue'

const SAMPLES = [
  { name: 'Harbour-moodboard.pdf', size: 4_200_000 },
  { name: 'Invoice-0231.pdf', size: 184_000 },
  { name: 'Boat-photos.zip', size: 12_600_000 },
]

const files = ref<PoolUpload[]>([
  { id: 'brief', name: 'Project-brief.pdf', size: 860_000, progress: 1, status: 'done' },
])
const dropzone = useTemplateRef<InstanceType<typeof PoolDropzoneA>>('dropzone')
let next = 0

// Stands in for a real request
function upload(file: File, { progress, signal }: PoolUploadContext) {
  return new Promise<void>((resolve, reject) => {
    let done = 0
    const timer = setInterval(() => {
      done += 0.04 + Math.random() * 0.09
      progress(done)
      if (done < 1) return
      clearInterval(timer)
      resolve()
    }, 160)
    signal.addEventListener('abort', () => {
      clearInterval(timer)
      reject(new Error('aborted'))
    })
  })
}

function sample() {
  const { name, size } = SAMPLES[next++ % SAMPLES.length]!
  dropzone.value?.add([new File([new Uint8Array(size)], name)])
}
</script>

<template>
  <div class="mx-auto w-full max-w-md">
    <div class="mb-4 flex items-end justify-between gap-4 px-1">
      <div>
        <h3 class="text-sm font-semibold text-highlighted">
          Project files
        </h3>
        <p class="mt-0.5 text-sm text-muted">
          Shared with your team
        </p>
      </div>
      <UButton label="Try a sample" icon="i-lucide-file-plus-2" size="sm" color="neutral" variant="soft" class="shrink-0" @click="sample" />
    </div>
    <PoolDropzoneA
      ref="dropzone"
      v-model="files"
      :upload="upload"
      accept=".pdf,.zip,image/*"
      :max-size="25_000_000"
      hint="PDF, ZIP or images, up to 25 MB each"
    />
  </div>
</template>
