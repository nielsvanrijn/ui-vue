<script setup lang="ts">
import { computed, ref } from 'vue'
import DropdownMenu from './DropdownMenu.vue'
import type { DropdownMenuItem } from './menu'

interface Run { id: string, name: string, when: string, mins: number, secs: number, cost: number, icon: string, folder: string, notify: boolean, order: number }
type Sort = 'newest' | 'longest' | 'cost' | 'name'

const SORTS: { id: Sort, label: string, icon: string }[] = [
  { id: 'newest', label: 'Newest', icon: 'i-lucide-clock' },
  { id: 'longest', label: 'Longest', icon: 'i-lucide-timer' },
  { id: 'cost', label: 'Most expensive', icon: 'i-lucide-coins' },
  { id: 'name', label: 'Name', icon: 'i-lucide-arrow-down-a-z' },
]
const FOLDERS = [
  { label: 'Evals', icon: 'i-lucide-target' },
  { label: 'Docs', icon: 'i-lucide-folder' },
  { label: 'Archive', icon: 'i-lucide-archive' },
]

let n = 0
const runs = ref<Run[]>([
  { id: 'r1', name: 'Nightly evals', when: 'Today 14:02', mins: 6, secs: 32, cost: 1.84, icon: 'i-lucide-target', folder: 'Evals', notify: true, order: 3 },
  { id: 'r2', name: 'Docs sync', when: 'Today 13:50', mins: 2, secs: 5, cost: 0.31, icon: 'i-lucide-folder', folder: 'Docs', notify: false, order: 2 },
  { id: 'r3', name: 'Release notes', when: 'Today 11:12', mins: 11, secs: 48, cost: 3.2, icon: 'i-lucide-folder', folder: 'Docs', notify: false, order: 1 },
])
const sort = ref<Sort>('newest')
const sortLabel = computed(() => SORTS.find(s => s.id === sort.value)!.label)

const shown = computed(() => [...runs.value].sort((a, b) => {
  if (sort.value === 'longest') return b.mins * 60 + b.secs - (a.mins * 60 + a.secs)
  if (sort.value === 'cost') return b.cost - a.cost
  if (sort.value === 'name') return a.name.localeCompare(b.name)
  return b.order - a.order
}))

const sortItems = computed<DropdownMenuItem[]>(() =>
  SORTS.map(s => ({ label: s.label, icon: s.icon, checked: sort.value === s.id, onSelect: () => (sort.value = s.id) })),
)

function runItems(r: Run): DropdownMenuItem[] {
  return [
    { label: 'Rerun', icon: 'i-lucide-repeat', shortcut: '⌘R', onSelect: () => Object.assign(r, { when: 'Just now', order: 10 + ++n }) },
    {
      label: 'Duplicate',
      icon: 'i-lucide-copy',
      shortcut: '⌘D',
      onSelect: () => runs.value.splice(runs.value.indexOf(r) + 1, 0, { ...r, id: `${r.id}-${++n}`, name: `${r.name} copy`, order: r.order - 0.5 }),
    },
    { label: 'Copy link', icon: 'i-lucide-link', shortcut: '⌘L', onSelect: () => navigator.clipboard?.writeText(`${location.origin}/runs/${r.id}`).catch(() => {}) },
    {
      label: 'Move to',
      icon: 'i-lucide-folder',
      divider: true,
      submenu: FOLDERS.map(f => ({ label: f.label, icon: f.icon, checked: r.folder === f.label, onSelect: () => (r.folder = f.label) })),
    },
    { label: 'Notify when done', icon: 'i-lucide-bell', type: 'checkbox', checked: r.notify, onSelect: () => (r.notify = !r.notify) },
    { label: 'Delete run', icon: 'i-lucide-trash-2', danger: true, divider: true, onSelect: () => (runs.value = runs.value.filter(x => x !== r)) },
  ]
}

const meta = (r: Run) => `${r.when} · ${r.mins}m ${String(r.secs).padStart(2, '0')}s · $${r.cost.toFixed(2)}`
</script>

<template>
  <div class="flex min-h-[560px] w-full items-start justify-center px-4 py-14">
    <div class="w-full max-w-[400px] overflow-hidden rounded-xl bg-default shadow-xs ring ring-default">
      <div class="flex h-12 items-center justify-between border-b border-default pr-2 pl-4">
        <span class="text-[10px]/4 font-medium tracking-wider text-muted uppercase">Runs</span>
        <DropdownMenu :items="sortItems" align="end" title="Sort by">
          <template #trigger="{ open, triggerProps }">
            <button
              type="button"
              v-bind="triggerProps"
              class="flex h-7 items-center gap-1 rounded-md px-2 text-[13px]/5 text-muted outline-none hover:bg-elevated focus-visible:ring-2 focus-visible:ring-primary"
              :class="open && 'bg-elevated'"
            >
              Sort: <span class="font-medium text-highlighted">{{ sortLabel }}</span>
              <UIcon name="i-lucide-chevron-down" class="size-3.5 text-dimmed" />
            </button>
          </template>
        </DropdownMenu>
      </div>

      <ul class="m-0 list-none p-0" aria-label="Runs">
        <li v-for="(r, i) in shown" :key="r.id" class="flex items-center gap-3 border-b border-default py-2.5 pr-2 pl-4">
          <span class="grid size-7 shrink-0 place-items-center rounded-lg bg-elevated text-muted" aria-hidden="true">
            <UIcon :name="r.icon" class="size-4" />
          </span>
          <span class="grid min-w-0 flex-1">
            <span class="truncate text-[13px]/5 font-medium text-highlighted">{{ r.name }}</span>
            <span class="truncate text-xs text-muted">{{ meta(r) }}</span>
          </span>
          <DropdownMenu :items="runItems(r)" align="end" :default-open="i === 0 && r.id === 'r1'">
            <template #trigger="{ open, triggerProps }">
              <button
                type="button"
                v-bind="triggerProps"
                :aria-label="`Actions for ${r.name}`"
                class="grid size-7 place-items-center rounded-md text-muted outline-none hover:bg-elevated hover:text-highlighted focus-visible:ring-2 focus-visible:ring-primary"
                :class="open && 'bg-elevated text-highlighted'"
              >
                <UIcon name="i-lucide-ellipsis" class="size-4" />
              </button>
            </template>
          </DropdownMenu>
        </li>
        <li v-if="!runs.length" class="border-b border-default px-4 py-6 text-center text-xs text-muted">
          No runs left
        </li>
      </ul>

      <p class="m-0 px-4 py-3 text-xs text-muted">
        Open a run's menu – ⋯ or ↓ on it
      </p>
    </div>
  </div>
</template>
