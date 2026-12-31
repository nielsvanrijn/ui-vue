<script setup lang="ts">
import { onBeforeUnmount, ref, useTemplateRef } from 'vue'
import AvatarUpload from './AvatarUpload.vue'
import type { AvatarUploadContext } from './AvatarUpload.vue'
import { man46, woman10, woman26, woman71 } from '../../../agentui/portraits'

const SAMPLES = [
  { name: 'Ines Okafor', photo: woman10 },
  { name: 'Ruben Dahl', photo: man46 },
  { name: 'Lena Moreau', photo: woman71 },
]
const photo = ref<string | undefined>(woman26)
const failNext = ref(false)
const uploader = useTemplateRef<InstanceType<typeof AvatarUpload>>('uploader')

async function sample(item: typeof SAMPLES[number]) {
  const blob = await fetch(item.photo).then(r => r.blob())
  uploader.value?.selectFile(new File([blob], `${item.name}.webp`, { type: 'image/webp' }))
}
const large = () => uploader.value?.selectFile(new File([new Uint8Array(13_002_342)], 'terrace.jpg', { type: 'image/jpeg' }))
const paper = () => uploader.value?.selectFile(new File(['%PDF-'], 'contract.pdf', { type: 'application/pdf' }))

/** Stands in for a server: counts up and sends nothing */
let timer: ReturnType<typeof setInterval> | undefined
function upload(_image: Blob, { report, signal }: AvatarUploadContext) {
  const fails = failNext.value
  failNext.value = false
  return new Promise<void>((resolve, reject) => {
    let sent = 0
    const wait = 380
    const started = Date.now()
    clearInterval(timer)
    timer = setInterval(() => {
      if (Date.now() - started < wait) return
      sent = Math.min(1, sent + 0.03 + Math.random() * 0.05)
      report(sent)
      if (fails && sent > 0.6) {
        clearInterval(timer)
        reject(new Error('Upload failed. Your previous photo is unchanged.'))
      }
      else if (sent === 1) {
        clearInterval(timer)
        resolve()
      }
    }, 80)
    signal.addEventListener('abort', () => {
      clearInterval(timer)
      reject(signal.reason)
    }, { once: true })
  })
}
onBeforeUnmount(() => clearInterval(timer))

const BUTTON = 'flex h-8 cursor-pointer items-center rounded-[13px] border border-default/65 bg-default px-3 text-[13px]/[1.45] font-medium whitespace-nowrap text-highlighted outline-offset-2 transition-colors duration-140 hover:border-accented hover:bg-elevated/70 focus-visible:outline-2 focus-visible:outline-(--arc-accent)/72 @min-[361px]:h-11'
</script>

<template>
  <section class="@container mx-auto w-full max-w-140 text-sm/[1.45] tracking-[-0.005em]" aria-label="Profile photo settings">
    <div class="grid gap-4.5 rounded-[20px] bg-default px-4 py-4.5 shadow-(--arc-shadow-resting) ring ring-default ring-inset @min-[361px]:rounded-3xl @min-[361px]:p-[21px]">
      <AvatarUpload ref="uploader" name="Clara Nystrom" :src="photo" :on-upload="upload" :on-remove="() => { photo = undefined }" />

      <div class="flex flex-wrap gap-3 border-t border-default/50 pt-4.5">
        <div class="grid content-start gap-2">
          <span id="avatar-samples" class="text-xs/[1.45] text-muted">Try a sample</span>
          <div class="flex gap-2" role="group" aria-labelledby="avatar-samples">
            <button
              v-for="s in SAMPLES"
              :key="s.name"
              type="button"
              class="size-11 cursor-pointer overflow-hidden rounded-full border border-default bg-elevated outline-offset-2 transition-transform duration-240 ease-(--arc-ease-spring) focus-visible:outline-2 focus-visible:outline-(--arc-accent)/72 active:scale-95"
              :aria-label="`Use photo of ${s.name}`"
              @click="sample(s)"
            >
              <img :src="s.photo" alt="" class="size-full object-cover" draggable="false">
            </button>
          </div>
        </div>
        <div class="grid content-start gap-2">
          <span class="text-xs/[1.45] text-muted">Test errors</span>
          <div class="flex flex-wrap gap-2">
            <button type="button" :class="BUTTON" @click="large">
              12 MB photo
            </button>
            <button type="button" :class="BUTTON" @click="paper">
              PDF file
            </button>
            <button
              type="button"
              class="flex h-11 cursor-pointer items-center gap-2 rounded-full border bg-default px-3 text-xs/[1.45] font-medium whitespace-nowrap outline-offset-2 transition-colors duration-140 hover:bg-elevated focus-visible:outline-2 focus-visible:outline-(--arc-accent)/72"
              :class="failNext ? 'border-accented text-highlighted' : 'border-default text-toned hover:text-highlighted'"
              :aria-pressed="failNext"
              @click="failNext = !failNext"
            >
              <span class="grid size-3.5 place-items-center rounded-sm border transition-colors duration-140" :class="failNext ? 'border-(--arc-accent) bg-(--arc-accent)' : 'border-accented bg-default'" aria-hidden="true">
                <UIcon v-if="failNext" name="i-lucide-check" class="size-2.5 text-white" :style="{ '--icon-stroke': 3.5 }" />
              </span>
              Fail next upload
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
