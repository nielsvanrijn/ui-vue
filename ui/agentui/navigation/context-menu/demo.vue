<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ContextMenu from './ContextMenu.vue'
import type { ContextMenuItem } from './menu'

interface FileRow { id: string, name: string, folder: string, size: string, when: string, icon: string, tint: string, tag?: string, pinned?: boolean }

const FOLDERS = [
  { label: 'Evals', icon: 'i-lucide-goal' },
  { label: 'Agents', icon: 'i-lucide-folder' },
  { label: 'Experiments', icon: 'i-lucide-flask-conical' },
  { label: 'Archive', icon: 'i-lucide-inbox' },
]
const files = ref<FileRow[]>([
  { id: 'f1', name: 'Support tickets – weekly summary.pdf', folder: 'Agents', size: '412 KB', when: '1h ago', icon: 'i-lucide-file', tint: 'text-[#f28a2e]', tag: 'PDF', pinned: true },
  { id: 'f2', name: 'export.ts', folder: 'Agents', size: '3 KB', when: '2m ago', icon: 'i-lucide-file-code-corner', tint: 'text-[#0190fe]' },
  { id: 'f3', name: 'cost-report-w45.csv', folder: 'Evals', size: '48 KB', when: '14m ago', icon: 'i-lucide-file', tint: 'text-[#5fc88a]', tag: 'CSV' },
  { id: 'f4', name: 'latency-by-model.png', folder: 'Experiments', size: '96 KB', when: 'Yesterday', icon: 'i-lucide-image', tint: 'text-[#a651f0]' },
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
    { label: 'Download', icon: 'i-lucide-arrow-down-to-line' },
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
    { label: 'Pin to top', icon: 'i-lucide-pin', type: 'checkbox', checked: !!f.pinned, onSelect: () => togglePin(f) },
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
      { label: 'Newest', icon: 'i-lucide-clock', checked: sort.value === 'date', onSelect: () => (sort.value = 'date') },
      { label: 'Name', icon: 'i-lucide-arrow-down-a-z', checked: sort.value === 'name', onSelect: () => (sort.value = 'name') },
      { label: 'Size', icon: 'i-lucide-hard-drive', checked: sort.value === 'size', onSelect: () => (sort.value = 'size') },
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
  <div class="flex min-h-[444px] w-full items-start justify-center" @pointerdown="touched = true" @keydown="touched = true">
    <section class="cmd-card flex w-full max-w-[400px] flex-col overflow-hidden rounded-[10px]">
      <header class="flex items-center gap-2 px-4 pt-4 pb-3">
        <h3 class="m-0 text-[10px]/4 font-medium tracking-[0.5px] text-(--cmd-dim) uppercase">
          Files
        </h3>
        <span class="text-xs text-(--cmd-faint) tabular-nums">{{ files.length }}</span>
      </header>
      <ContextMenu
        ref="menu"
        :items="items"
        menu-class="cmd-menu"
        class="min-h-[264px] px-2 outline-none"
        @open-change="onOpenChange"
      >
        <ul class="m-0 grid list-none gap-0.5 p-0" aria-label="Files">
          <li
            v-for="f in shown"
            :key="f.id"
            :data-file="f.id"
            tabindex="0"
            class="flex cursor-default items-center gap-3 rounded-lg px-2 py-2 outline-none hover:bg-(--cmd-hover) focus-visible:ring-2 focus-visible:ring-primary"
            :class="marked === f.id && 'bg-(--cmd-hover)'"
          >
            <span class="relative grid size-8 shrink-0 place-items-center rounded-lg bg-(--cmd-tile)" :class="f.tint" aria-hidden="true">
              <span class="grid" :class="f.tag && 'cmd-cut'"><UIcon :name="f.icon" class="size-4" /></span>
              <span v-if="f.tag" class="cmd-tag">{{ f.tag }}</span>
            </span>
            <span class="grid min-w-0 flex-1">
              <span class="flex min-w-0 items-center gap-1.5">
                <span class="truncate text-[13px]/5 font-medium text-highlighted">{{ f.name }}</span>
                <UIcon v-if="f.pinned" name="i-lucide-pin" class="size-3 shrink-0 rotate-45 text-(--cmd-dim)" aria-label="Pinned" />
              </span>
              <span class="truncate text-xs text-(--cmd-dim) tabular-nums">{{ f.folder }} · {{ f.size }} · {{ f.when }}</span>
            </span>
          </li>
        </ul>
      </ContextMenu>
      <p class="cmd-foot m-0 px-4 text-xs/10 text-(--cmd-dim)">
        Right-click a file or the space below – or Shift F10 on a file
      </p>
    </section>
  </div>
</template>

<style>
.cmd-card {
  --cmd-dim: rgba(0, 0, 0, 0.45);
  --cmd-faint: rgba(0, 0, 0, 0.27);
  --cmd-tile: rgba(0, 0, 0, 0.035);
  --cmd-hover: rgba(0, 0, 0, 0.05);
  --cmd-line: rgba(0, 0, 0, 0.06);
  background: #fff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
}
.dark .cmd-card {
  --cmd-dim: rgba(255, 255, 255, 0.46);
  --cmd-faint: rgba(255, 255, 255, 0.28);
  --cmd-tile: rgba(255, 255, 255, 0.06);
  --cmd-hover: rgba(255, 255, 255, 0.07);
  --cmd-line: rgba(255, 255, 255, 0.08);
  background: #141416;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
}
.cmd-foot { box-shadow: inset 0 0.5px var(--cmd-line); }
/* File glyphs with a type label: the top of a file outline over the letters */
.cmd-cut { mask-image: linear-gradient(#000 54%, transparent 54%); }
.cmd-tag { position: absolute; left: 0; right: 0; top: 17.5px; font-size: 6.5px; line-height: 6.5px; font-weight: 700; letter-spacing: 0.01em; text-align: center; }
.cmd-menu .iconify.i-lucide\:pin { rotate: 45deg; }
</style>
