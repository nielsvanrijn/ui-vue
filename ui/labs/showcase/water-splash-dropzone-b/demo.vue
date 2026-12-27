<script lang="ts">
interface Scene { name: string, sky: [string, string], sun: [number, number, string], hills: [string, string, string] }

const SCENES: Scene[] = [
  { name: 'Lake at dawn', sky: ['#5b7fb8', '#ffd3a8'], sun: [62, 46, '#fff1d6'], hills: ['#8d8fb0', '#5d6b8f', '#2f4463'] },
  { name: 'Pine ridge', sky: ['#9fd0d8', '#f3f0d9'], sun: [28, 30, '#fffbe8'], hills: ['#8fb3a2', '#4f8172', '#1f4a45'] },
  { name: 'Red dunes', sky: ['#f2b27a', '#fbe3bd'], sun: [70, 34, '#fff6e0'], hills: ['#e08a55', '#bd5a37', '#7b3126'] },
  { name: 'Lavender hour', sky: ['#4b3f7d', '#f0a4b4'], sun: [40, 50, '#ffe3d3'], hills: ['#8c6aa5', '#5f4486', '#2e2456'] },
  { name: 'Moss valley', sky: ['#b9dcef', '#f7f7e4'], sun: [76, 26, '#ffffff'], hills: ['#b7c987', '#7f9e52', '#3f6235'] },
  { name: 'Night bay', sky: ['#101b3f', '#44639b'], sun: [30, 28, '#f3f0dd'], hills: ['#2f4a7d', '#1b2e58', '#0b1530'] },
]

function svg({ sky, sun, hills }: Scene, i: number) {
  const s = i * 7 % 18
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 100 100"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="${sky[0]}"/><stop offset=".75" stop-color="${sky[1]}"/></linearGradient></defs><path fill="url(#g)" d="M0 0h100v100H0z"/><circle cx="${sun[0]}" cy="${sun[1]}" r="9" fill="${sun[2]}"/><path fill="${hills[0]}" d="M0 ${62 - s / 2}Q18 ${44 + s / 2} 36 58T72 ${54 - s / 3}T100 56V100H0Z"/><path fill="${hills[1]}" d="M0 72Q22 ${56 + s / 3} 48 70T100 ${64 + s / 4}V100H0Z"/><path fill="${hills[2]}" d="M0 ${88 - s / 3}Q30 74 58 86T100 80V100H0Z"/></svg>`
}
</script>

<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import BrimUploaderB, { type BrimPhoto, type BrimUploadContext } from './BrimUploaderB.vue'

const photos = ref<BrimPhoto[]>(SCENES.slice(0, 3).map((scene, i) => ({
  id: `sample-${i}`,
  name: scene.name,
  src: `data:image/svg+xml,${encodeURIComponent(svg(scene, i))}`,
  progress: 1,
  status: 'done',
})))
const uploader = useTemplateRef<InstanceType<typeof BrimUploaderB>>('uploader')
let next = 3

// Stands in for a real request
function upload(file: File, { progress, signal }: BrimUploadContext) {
  const speed = 0.03 + Math.random() * 0.035
  return new Promise<void>((resolve, reject) => {
    let done = 0
    const timer = setInterval(() => {
      done += speed * (0.5 + Math.random())
      progress(done)
      if (done < 1) return
      clearInterval(timer)
      resolve()
    }, 90)
    signal.addEventListener('abort', () => {
      clearInterval(timer)
      reject(new Error('aborted'))
    })
  })
}

function samples() {
  uploader.value?.add(Array.from({ length: Math.min(3, 8 - photos.value.length) }, () => {
    const i = next++ % SCENES.length
    const scene = SCENES[i]!
    return new File([svg(scene, i)], `${scene.name}.svg`, { type: 'image/svg+xml' })
  }))
}
</script>

<template>
  <div class="mx-auto min-h-[27.5rem] w-full max-w-lg min-[480px]:min-h-[20.5rem]">
    <div class="mb-4 flex items-end justify-between gap-4 px-1">
      <div>
        <h3 class="text-sm font-semibold text-highlighted">
          Listing photos
        </h3>
        <p class="mt-0.5 text-sm text-muted">
          {{ photos.length }} of 8, drop more anywhere
        </p>
      </div>
      <UButton label="Add samples" icon="i-lucide-images" size="sm" color="neutral" variant="soft" class="shrink-0" :disabled="photos.length >= 8" @click="samples" />
    </div>
    <BrimUploaderB ref="uploader" v-model="photos" :upload="upload" />
  </div>
</template>
