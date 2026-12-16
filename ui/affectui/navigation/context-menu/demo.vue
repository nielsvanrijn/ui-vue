<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ContextMenu from './ContextMenu.vue'
import type { ContextMenuItem } from './menu'

interface FileRow { id: string, name: string, folder: string, size: string, when: string, icon: string, tint: string, pinned?: boolean }

const FOLDERS = [
  { label: 'Evals', icon: 'i-lucide-target' },
  { label: 'Agents', icon: 'i-lucide-folder' },
  { label: 'Experiments', icon: 'i-lucide-flask-conical' },
  { label: 'Archive', icon: 'i-lucide-archive' },
]
const files = ref<FileRow[]>([
  { id: 'f1', name: 'Support tickets – weekly summary.pdf', folder: 'Agents', size: '412 KB', when: '1h ago', icon: 'i-lucide-file-text', tint: 'text-orange-500', pinned: true },
  { id: 'f2', name: 'export.ts', folder: 'Agents', size: '3 KB', when: '2m ago', icon: 'i-lucide-file-code', tint: 'text-blue-500' },
  { id: 'f3', name: 'cost-report-w45.csv', folder: 'Evals', size: '48 KB', when: '14m ago', icon: 'i-lucide-file-spreadsheet', tint: 'text-green-500' },
  { id: 'f4', name: 'latency-by-model.png', folder: 'Experiments', size: '96 KB', when: 'Yesterday', icon: 'i-lucide-file-image', tint: 'text-purple-500' },
])
const marked = ref<string | null>(null)
const sort = ref<'name' | 'date' | 'size'>('date')
let copies = 0

// Pinned files stay on top; Sort by orders the rest
const shown = computed(() => {
  const by = (a: FileRow, b: FileRow) =>
    sort.value === 'name' ? a.name.localeCompare(b.name) : sort.value === 'size' ? Number.parseFloat(b.size) - Number.parseFloat(a.size) : 0
  return [...files.value].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || by(a, b))
})

function fileItems(f: FileRow): ContextMenuItem[] {
  return [
    { label: 'Open', icon: 'i-lucide-eye', shortcut: '⌘O' },
    { label: 'Download', icon: 'i-lucide-download' },
    { label: 'Copy link', icon: 'i-lucide-link', shortcut: '⌘L' },
    {
      label: 'Duplicate',
      icon: 'i-lucide-copy',
      shortcut: '⌘D',
      onSelect: () => {
        const i = files.value.indexOf(f)
        const dot = f.name.lastIndexOf('.')
        const name = `${f.name.slice(0, dot)} copy${++copies > 1 ? ` ${copies}` : ''}${f.name.slice(dot)}`
        files.value.splice(i + 1, 0, { ...f, id: `${f.id}-c${copies}`, name, when: 'just now', pinned: false })
      },
    },
    {
      label: 'Move to',
      icon: 'i-lucide-folder',
      divider: true,
      submenu: FOLDERS.map(d => ({ label: d.label, icon: d.icon, checked: f.folder === d.label, onSelect: () => (f.folder = d.label) })),
    },
    { label: f.pinned ? 'Unpin' : 'Pin to top', icon: f.pinned ? 'i-lucide-pin-off' : 'i-lucide-pin', onSelect: () => togglePin(f) },
    { label: 'Delete file', icon: 'i-lucide-trash-2', danger: true, divider: true, onSelect: () => (files.value = files.value.filter(x => x !== f)) },
  ]
}

function togglePin(f: FileRow) {
  f.pinned = !f.pinned
}

const spaceItems = (): ContextMenuItem[] => [
  { label: 'New file', icon: 'i-lucide-file-plus', shortcut: '⌘N' },
  { label: 'Upload…', icon: 'i-lucide-upload' },
  {
    label: 'Sort by',
    icon: 'i-lucide-clock',
    divider: true,
    submenu: [
      { label: 'Name', checked: sort.value === 'name', onSelect: () => (sort.value = 'name') },
      { label: 'Date modified', checked: sort.value === 'date', onSelect: () => (sort.value = 'date') },
      { label: 'Size', checked: sort.value === 'size', onSelect: () => (sort.value = 'size') },
    ],
  },
]

// One menu for the whole list: a file's actions, or New file on the empty space
function items(target: HTMLElement) {
  const id = target.closest<HTMLElement>('[data-file]')?.dataset.file
  const f = files.value.find(x => x.id === id)
  return f ? fileItems(f) : spaceItems()
}

function onOpenChange(open: boolean, target: HTMLElement | null) {
  marked.value = open ? target?.closest<HTMLElement>('[data-file]')?.dataset.file ?? null : null
}

// Opens once on its own over export.ts, unless someone gets there first
const menu = ref<InstanceType<typeof ContextMenu>>()
const touched = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  timer = setTimeout(() => {
    const row = document.querySelector<HTMLElement>('[data-file="f2"]')
    if (touched.value || !row) return
    const r = row.getBoundingClientRect()
    menu.value?.open(row, r.left + r.width * 0.42, r.top + r.height * 0.62)
  }, 1200)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="flex min-h-[620px] w-full items-start justify-center px-4 py-16" @pointerdown="touched = true" @keydown="touched = true">
    <div class="flex w-full max-w-[400px] flex-col overflow-hidden rounded-xl bg-default shadow-xs ring ring-default">
      <div class="flex items-center gap-2.5 px-4 pt-4 pb-2 text-xs">
        <span class="text-[10px]/4 font-medium tracking-wider text-muted uppercase">Files</span>
        <span class="text-dimmed tabular-nums">{{ files.length }}</span>
      </div>
      <ContextMenu
        ref="menu"
        :items="items"
        class="min-h-[262px] px-2 pb-2 outline-none"
        @open-change="onOpenChange"
      >
        <ul class="m-0 grid list-none gap-0.5 p-0" aria-label="Files">
          <li
            v-for="f in shown"
            :key="f.id"
            :data-file="f.id"
            tabindex="0"
            class="flex cursor-default items-center gap-3 rounded-[10px] px-2 py-2 outline-none hover:bg-elevated/60 focus-visible:ring-2 focus-visible:ring-primary"
            :class="marked === f.id && 'bg-elevated hover:bg-elevated'"
          >
            <span class="grid size-8 shrink-0 place-items-center rounded-lg bg-elevated" :class="f.tint" aria-hidden="true">
              <UIcon :name="f.icon" class="size-4" />
            </span>
            <span class="grid min-w-0 flex-1">
              <span class="flex min-w-0 items-center gap-1.5">
                <span class="truncate text-[13px]/5 font-medium text-highlighted">{{ f.name }}</span>
                <UIcon v-if="f.pinned" name="i-lucide-pin" class="size-3 shrink-0 text-dimmed" aria-label="Pinned" />
              </span>
              <span class="truncate text-xs text-muted">{{ f.folder }} · {{ f.size }} · {{ f.when }}</span>
            </span>
          </li>
        </ul>
      </ContextMenu>
      <p class="m-0 border-t border-default px-4 py-3 text-xs text-muted">
        Right-click a file or the space below – or Shift F10 on a file
      </p>
    </div>
  </div>
</template>
