<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import Toaster from './Toaster.vue'
import { toast } from './toast'

const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms))

function save() {
  toast.success('Draft saved', { description: 'Q3 Board Report · all changes kept' })
}
function remove() {
  toast('File moved to trash', {
    description: 'Budget-2027.xlsx',
    icon: 'i-lucide-trash-2',
    action: { label: 'Undo', onClick: () => toast('File restored', { description: 'Budget-2027.xlsx', icon: 'i-lucide-undo-2' }) },
  })
}
function upload() {
  toast.promise(wait(2400).then(() => ({ people: 4 })), {
    loading: { title: 'Uploading report…', description: 'Q3-Board-Report.pdf · 4.2 MB' },
    success: res => ({ title: 'Report uploaded', description: `Shared with ${res.people} people in Finance` }),
    error: () => 'Upload failed',
  }).catch(() => {})
}
function sync() {
  toast.promise(wait(2000).then(() => Promise.reject(new Error('timeout'))), {
    loading: { title: 'Syncing…', description: 'Syncing with Google Drive…' },
    success: 'Synced',
    error: () => ({ title: 'Couldn\'t sync', description: 'Google Drive didn\'t respond. Try again in a minute.' }),
  }).catch(() => {})
}

// Plays the first three once, like someone working on the report
const timers: ReturnType<typeof setTimeout>[] = []
onMounted(() => {
  timers.push(setTimeout(save, 800), setTimeout(remove, 1600), setTimeout(upload, 2400))
})
onBeforeUnmount(() => {
  timers.forEach(clearTimeout)
  toast.dismiss()
})

const actions = [
  { label: 'Save draft', icon: 'i-lucide-save', run: save },
  { label: 'Delete file', icon: 'i-lucide-trash-2', run: remove },
  { label: 'Upload report', icon: 'i-lucide-upload', run: upload },
  { label: 'Sync', icon: 'i-lucide-refresh-cw', run: sync },
]
</script>

<template>
  <div class="tstd flex min-h-[560px] items-center justify-center px-4 py-6">
    <!-- Laid out at 1x, shown 10% larger like the original preview -->
    <div class="tstd-zoom w-[324px] max-w-full">
      <div class="tstd-raised rounded-[10px] p-3">
        <div class="flex items-center gap-2.5 pb-3">
          <span class="tstd-raised grid size-8 shrink-0 place-items-center rounded-md">
            <UIcon name="i-lucide-file-text" class="tstd-dim size-3.5" />
          </span>
          <span class="min-w-0">
            <span class="tstd-ink block text-[13px] leading-5 font-medium">Q3 Board Report</span>
            <span class="tstd-sub block text-[12px] leading-4">Finance · edited 2 min ago</span>
          </span>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <button v-for="a in actions" :key="a.label" type="button" class="tstd-raised tstd-btn inline-flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-1.5 text-[13px] leading-5 font-medium" @click="a.run">
            <UIcon :name="a.icon" class="tstd-dim mx-px size-3.5 shrink-0" />{{ a.label }}
          </button>
        </div>
      </div>
      <p class="tstd-sub m-0 pt-2.5 text-center text-[12px] leading-4">
        Press <kbd class="tstd-raised tstd-key inline-block h-4 rounded px-[5px] align-top font-sans text-[11px] leading-4">F8</kbd> to jump to notifications
      </p>
      <div class="relative mt-3 h-[232px]">
        <Toaster inline position="top-center" :offset="0" :duration="9000" :gap="10" style="--tst-w: 324px" />
      </div>
    </div>
  </div>
</template>

<style>
.tstd {
  --tstd-surface: #fff;
  --tstd-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --tstd-dim: rgb(0 0 0 / 0.45);
  --tstd-sub: rgb(0 0 0 / 0.45);
  --tstd-key: rgb(0 0 0 / 0.9);
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
}
.dark .tstd {
  --tstd-surface: rgb(28 28 30);
  --tstd-raise: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --tstd-dim: rgb(255 255 255 / 0.46);
  --tstd-sub: rgb(255 255 255 / 0.45);
  --tstd-key: rgb(255 255 255 / 0.9);
}
.tstd-zoom { zoom: 1.1; }
.tstd-raised { background: var(--tstd-surface); box-shadow: var(--tstd-raise); }
.tstd-ink { color: var(--ui-text-highlighted); }
.tstd-dim { color: var(--tstd-dim); }
.tstd-sub { color: var(--tstd-sub); }
.tstd-key { color: var(--tstd-key); }
.tstd-btn { color: var(--ui-text-highlighted); cursor: pointer; transition: background-color 150ms ease; }
.tstd-btn:hover { background: var(--ui-bg-elevated); }
.tstd-btn:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
</style>
