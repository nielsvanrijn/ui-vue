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
  timers.push(setTimeout(save, 800), setTimeout(remove, 1550), setTimeout(upload, 2300))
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
  <div class="tstd flex min-h-[560px] flex-col items-center pt-6">
    <div class="tstd-raised w-[356px] max-w-full rounded-[10px] px-[13px] pt-[13px] pb-[14px]">
      <div class="flex items-center gap-[11px]">
        <span class="tstd-raised grid size-[35px] shrink-0 place-items-center rounded-md">
          <UIcon name="i-lucide-file-text" class="tstd-dim size-4" />
        </span>
        <span class="min-w-0">
          <span class="tstd-ink block text-[13px] leading-[22px] font-medium">Q3 Board Report</span>
          <span class="tstd-dim block text-[12px] leading-[18px]">Finance · edited 2 min ago</span>
        </span>
      </div>
      <div class="mt-[13px] grid grid-cols-2 gap-2">
        <button v-for="a in actions" :key="a.label" type="button" class="tstd-raised tstd-btn inline-flex h-[31px] items-center gap-2 rounded-md px-[7px] text-[13px] font-medium" @click="a.run">
          <UIcon :name="a.icon" class="tstd-dim mx-px size-4" />{{ a.label }}
        </button>
      </div>
    </div>
    <p class="tstd-dim m-0 mt-[11px] text-[12px] leading-[18px]">
      Press <kbd class="tstd-raised tstd-ink mx-0.5 inline-grid h-[18px] min-w-[26px] place-items-center rounded px-1 font-sans text-[11px]">F8</kbd> to jump to notifications
    </p>
    <div class="relative h-[300px] w-full">
      <Toaster inline position="top-center" :offset="13" :duration="9000" :gap="8" />
    </div>
  </div>
</template>

<style>
.tstd {
  --tstd-surface: #fff;
  --tstd-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
}
.dark .tstd {
  --tstd-surface: rgb(28 28 30);
  --tstd-raise: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
}
.tstd-raised { background: var(--tstd-surface); box-shadow: var(--tstd-raise); }
.tstd-ink { color: var(--ui-text-highlighted); }
.tstd-dim { color: var(--ui-text-muted); }
.tstd-btn { color: var(--ui-text-highlighted); cursor: pointer; transition: background-color 150ms ease; }
.tstd-btn:hover { background: var(--ui-bg-elevated); }
.tstd-btn:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
</style>
