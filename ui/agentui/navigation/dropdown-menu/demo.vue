<script setup lang="ts">
import { computed, ref } from 'vue'
import DropdownMenu from './DropdownMenu.vue'
import type { DropdownMenuItem } from './menu'

interface Run { id: string, name: string, when: string, mins: number, secs: number, cost: number, folder: string, notify: boolean, order: number }
type Sort = 'newest' | 'longest' | 'cost' | 'name'

const SORTS: { id: Sort, label: string, icon: string }[] = [
  { id: 'newest', label: 'Newest', icon: 'i-lucide-clock' },
  { id: 'longest', label: 'Longest', icon: 'i-lucide-timer' },
  { id: 'cost', label: 'Most expensive', icon: 'i-lucide-coins' },
  { id: 'name', label: 'Name', icon: 'i-lucide-arrow-down-a-z' },
]
const FOLDERS = [
  { label: 'Evals', icon: 'i-lucide-goal' },
  { label: 'Agents', icon: 'i-lucide-folder' },
  { label: 'Experiments', icon: 'i-lucide-flask-conical' },
  { label: 'Archive', icon: 'i-lucide-archive' },
]

const folderIcon = (r: Run) => FOLDERS.find(f => f.label === r.folder)?.icon ?? 'i-lucide-folder'

let n = 0
const runs = ref<Run[]>([
  { id: 'r1', name: 'Nightly evals', when: 'Today 14:02', mins: 6, secs: 32, cost: 1.84, folder: 'Evals', notify: true, order: 3 },
  { id: 'r2', name: 'Docs sync', when: 'Today 13:50', mins: 2, secs: 5, cost: 0.31, folder: 'Agents', notify: false, order: 2 },
  { id: 'r3', name: 'Release notes', when: 'Today 11:12', mins: 11, secs: 48, cost: 3.2, folder: 'Agents', notify: false, order: 1 },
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
    { label: 'Copy link', icon: 'i-lucide-link-interlocked', shortcut: '⌘L', onSelect: () => navigator.clipboard?.writeText(`${location.origin}/runs/${r.id}`).catch(() => {}) },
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
  <div class="flex min-h-[436px] w-full items-start justify-center">
    <section class="dmd w-full max-w-[400px] overflow-hidden pt-1">
      <header class="flex h-10 items-center justify-between gap-3 pr-2 pl-4">
        <h3 class="dmd-muted m-0 text-[10px]/4 font-medium tracking-[0.5px] uppercase">
          Runs
        </h3>
        <DropdownMenu :items="sortItems" align="end" title="Sort by">
          <template #trigger="{ open, triggerProps }">
            <button
              type="button"
              v-bind="triggerProps"
              class="dmd-btn flex h-7 items-center gap-1 rounded-md px-2 text-[13px]/5 font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary"
              :data-open="open || undefined"
            >
              <span class="dmd-muted font-normal">Sort:</span> {{ sortLabel }}
              <UIcon name="i-lucide-chevron-down" mode="svg" class="dmd-muted dmd-chev size-[13px]" />
            </button>
          </template>
        </DropdownMenu>
      </header>

      <ul class="m-0 list-none p-0" aria-label="Runs">
        <li v-for="(r, i) in shown" :key="r.id" class="dmd-line flex h-14 items-center gap-3 pr-2 pl-4">
          <span class="dmd-tile grid size-7 shrink-0 place-items-center rounded-[7px]" aria-hidden="true">
            <UIcon :name="folderIcon(r)" mode="svg" class="dmd-glyph size-[15px]" />
          </span>
          <span class="grid min-w-0 flex-1">
            <span class="dmd-name truncate text-[13px]/5 font-medium">{{ r.name }}</span>
            <span class="dmd-muted truncate text-xs tabular-nums">{{ meta(r) }}</span>
          </span>
          <DropdownMenu :items="runItems(r)" align="end" :default-open="i === 0 && r.id === 'r1'">
            <template #trigger="{ open, triggerProps }">
              <button
                type="button"
                v-bind="triggerProps"
                :aria-label="`Actions for ${r.name}`"
                class="dmd-btn dmd-muted grid size-7 place-items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary"
                :data-open="open || undefined"
              >
                <UIcon name="i-lucide-ellipsis" class="size-4" />
              </button>
            </template>
          </DropdownMenu>
        </li>
        <li v-if="!runs.length" class="dmd-line dmd-muted px-4 py-6 text-center text-xs">
          No runs left
        </li>
      </ul>

      <p class="dmd-line dmd-muted m-0 px-4 text-xs/10">
        Open a run's menu – ⋯ or ↓ on it
      </p>
    </section>
  </div>
</template>

<style>
.dmd {
  --dmd-surface: #fff;
  --dmd-ink: rgba(0, 0, 0, 0.88);
  --dmd-name: #000;
  --dmd-muted: rgba(0, 0, 0, 0.45);
  --dmd-tile: rgba(0, 0, 0, 0.04);
  --dmd-tile-ink: rgba(0, 0, 0, 0.5);
  --dmd-hover: rgba(0, 0, 0, 0.05);
  --dmd-line: rgba(0, 0, 0, 0.06);
  border-radius: 10px;
  background: var(--dmd-surface);
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  color: var(--dmd-ink);
}
.dark .dmd {
  --dmd-surface: #141416;
  --dmd-ink: rgba(255, 255, 255, 0.9);
  --dmd-name: #fff;
  --dmd-muted: rgba(255, 255, 255, 0.46);
  --dmd-tile: rgba(255, 255, 255, 0.06);
  --dmd-tile-ink: rgba(255, 255, 255, 0.6);
  --dmd-hover: rgba(255, 255, 255, 0.07);
  --dmd-line: rgba(255, 255, 255, 0.08);
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
}
.dmd-muted { color: var(--dmd-muted); }
.dmd-name { color: var(--dmd-name); }
.dmd-tile { background: var(--dmd-tile); color: var(--dmd-tile-ink); }
.dmd-glyph :is(path, circle, rect) { stroke-width: 1.5; }
.dmd-chev path { stroke-width: 1.8; }
.dmd-line { box-shadow: inset 0 0.5px 0 var(--dmd-line); }
.dmd-btn:hover, .dmd-btn[data-open] { background: var(--dmd-hover); color: var(--dmd-ink); }
</style>
