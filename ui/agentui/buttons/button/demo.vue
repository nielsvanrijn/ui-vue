<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import Button from './Button.vue'

const state = reactive({ copied: false, copiedIcon: false, uploading: false, uploaded: false, status: '' })
const timers: ReturnType<typeof setTimeout>[] = []
const root = ref<HTMLElement>()
let observer: ResizeObserver | undefined

// Each slot keeps the widest width its button reached, so a shrinking label never reflows the row
onMounted(() => {
  observer = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const slot = target.parentElement!
      const width = target.getBoundingClientRect().width
      if (width > (parseFloat(slot.style.minWidth) || 0)) slot.style.minWidth = `${width}px`
    }
  })
  root.value?.querySelectorAll('.btnd-slot > button').forEach(el => observer!.observe(el))
})
onBeforeUnmount(() => {
  timers.forEach(clearTimeout)
  observer?.disconnect()
})

function flash(key: 'copied' | 'copiedIcon') {
  state[key] = true
  timers.push(setTimeout(() => (state[key] = false), 1600))
}

function upload() {
  state.uploading = true
  state.status = 'Uploading…'
  timers.push(setTimeout(() => {
    state.uploading = false
    state.uploaded = true
    state.status = 'Upload complete'
  }, 1800))
}
</script>

<template>
  <div ref="root" class="btnd grid justify-items-center gap-[22px]">
    <section class="grid justify-items-center gap-2.5">
      <h4 class="btnd-title">
        Styles
      </h4>
      <div class="flex flex-wrap items-center justify-center gap-2.5">
        <span class="btnd-slot">
          <Button>Save changes</Button>
        </span>
        <span class="btnd-slot">
          <Button variant="secondary">
            Secondary
          </Button>
        </span>
        <span class="btnd-slot">
          <Button variant="ghost">
            Ghost
          </Button>
        </span>
        <span class="btnd-slot">
          <Button variant="destructive" icon="i-lucide-trash-2">
            Delete
          </Button>
        </span>
      </div>
    </section>

    <section class="grid justify-items-center gap-2.5">
      <h4 class="btnd-title">
        Icons and sizes
      </h4>
      <div class="flex flex-wrap items-center justify-center gap-2.5">
        <span class="btnd-slot">
          <Button variant="secondary" size="sm" icon="i-lucide-plus">
            Add item
          </Button>
        </span>
        <span class="btnd-slot">
          <Button icon-right="i-lucide-arrow-right">
            Continue
          </Button>
        </span>
        <span class="btnd-slot">
          <Button class="btnd-dots" variant="ghost" icon="i-lucide-ellipsis" aria-label="More options" />
        </span>
        <span class="btnd-slot">
          <Button variant="secondary" size="lg">
            Large
          </Button>
        </span>
      </div>
    </section>

    <section class="grid justify-items-center gap-2.5">
      <h4 class="btnd-title">
        Feedback and states
      </h4>
      <div class="flex flex-wrap items-center justify-center gap-2.5">
        <span class="btnd-slot">
          <Button variant="secondary" :icon="state.copied ? 'i-lucide-check' : 'i-lucide-copy'" @click="flash('copied')">
            {{ state.copied ? 'Copied' : 'Copy link' }}
          </Button>
        </span>
        <span class="btnd-slot">
          <Button
            variant="secondary"
            :icon="state.copiedIcon ? 'i-lucide-check' : 'i-lucide-copy'"
            :aria-label="state.copiedIcon ? 'Copied' : 'Copy'"
            @click="flash('copiedIcon')"
          />
        </span>
        <span class="btnd-slot">
          <Button variant="secondary" :icon="state.uploaded ? 'i-lucide-check' : 'i-lucide-upload'" :loading="state.uploading" @click="upload">
            Upload file
          </Button>
        </span>
        <span class="btnd-slot">
          <Button variant="secondary" disabled>
            Disabled
          </Button>
        </span>
      </div>
      <p class="btnd-title btnd-status" aria-live="polite">
        {{ state.status }}
      </p>
    </section>
  </div>
</template>

<style>
.btnd .abtn { zoom: 1.15; }
.btnd-slot {
  display: flex;
  justify-content: center;
}
.btnd .abtn-icon svg { stroke-width: 1.6; }
.btnd .btnd-dots .abtn-icon svg { stroke-width: 2.2; }
/* Smaller, closer dots than Lucide's ellipsis */
.btnd .btnd-dots circle { r: 0.15px; }
.btnd .btnd-dots circle[cx="5"] { cx: 6px; }
.btnd .btnd-dots circle[cx="19"] { cx: 18px; }
.btnd-title {
  margin: 0;
  font-size: 13px;
  font-weight: 400;
  line-height: 1.4286;
  text-align: center;
  color: #737373;
}
.dark .btnd-title { color: #8f8f8f; }
.btnd-status {
  justify-self: stretch;
  min-height: 18.2px;
  margin-top: 4px;
}
</style>
