<script setup lang="ts">
import { onBeforeUnmount, reactive } from 'vue'
import Button from './Button.vue'

const state = reactive({ copied: false, copiedIcon: false, uploading: false })
const timers: ReturnType<typeof setTimeout>[] = []
onBeforeUnmount(() => timers.forEach(clearTimeout))

function flash(key: keyof typeof state, ms = 1600) {
  state[key] = true
  timers.push(setTimeout(() => (state[key] = false), ms))
}
</script>

<template>
  <div class="grid justify-items-center gap-5">
    <section class="grid justify-items-center gap-2.5">
      <p class="text-[13px]/[1.4286] text-muted">
        Styles
      </p>
      <div class="flex flex-wrap items-center justify-center gap-2.5">
        <Button>Save changes</Button>
        <Button variant="secondary">
          Secondary
        </Button>
        <Button variant="ghost">
          Ghost
        </Button>
        <Button variant="destructive" icon="i-lucide-trash-2">
          Delete
        </Button>
      </div>
    </section>

    <section class="grid justify-items-center gap-2.5">
      <p class="text-[13px]/[1.4286] text-muted">
        Icons and sizes
      </p>
      <div class="flex flex-wrap items-center justify-center gap-2.5">
        <Button variant="secondary" size="sm" icon="i-lucide-plus">
          Add item
        </Button>
        <Button icon-right="i-lucide-arrow-right">
          Continue
        </Button>
        <Button variant="ghost" size="sm" icon="i-lucide-ellipsis" aria-label="More actions" />
        <Button variant="secondary" size="lg">
          Large
        </Button>
      </div>
    </section>

    <section class="grid justify-items-center gap-2.5">
      <p class="text-[13px]/[1.4286] text-muted">
        Feedback and states
      </p>
      <div class="flex flex-wrap items-center justify-center gap-2.5">
        <Button variant="secondary" :icon="state.copied ? 'i-lucide-check' : 'i-lucide-copy'" @click="flash('copied')">
          {{ state.copied ? 'Copied' : 'Copy link' }}
        </Button>
        <Button
          variant="secondary"
          :icon="state.copiedIcon ? 'i-lucide-check' : 'i-lucide-copy'"
          :aria-label="state.copiedIcon ? 'Copied' : 'Copy link'"
          @click="flash('copiedIcon')"
        />
        <Button variant="secondary" icon="i-lucide-upload" :loading="state.uploading" @click="flash('uploading', 2400)">
          {{ state.uploading ? 'Uploading…' : 'Upload file' }}
        </Button>
        <Button variant="secondary" disabled>
          Disabled
        </Button>
      </div>
    </section>
  </div>
</template>
