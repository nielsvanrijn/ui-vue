<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import type { NoteDoc, NoteInk } from './data'

const props = defineProps<{ docs: NoteDoc[], folders: string[], inks: NoteInk[], current: string, workspace: string, author: string }>()
const emit = defineEmits<{ select: [id: string], create: [] }>()

type View = 'all' | 'live' | 'private'
const view = ref<View>('all')
const query = ref('')
const search = useTemplateRef<HTMLInputElement>('search')
const shut = ref<string[]>([])

const secret = (d: NoteDoc) => !!d.onlyMe || d.sections.some(s => s.private)
const views = computed(() => [
  { id: 'all' as const, label: 'All notes', icon: 'i-lucide-files', count: props.docs.length },
  { id: 'live' as const, label: 'Published', icon: 'i-lucide-globe', count: props.docs.filter(d => d.published).length },
  { id: 'private' as const, label: 'With private parts', icon: 'i-lucide-lock', count: props.docs.filter(secret).length },
])

const tree = computed(() => {
  const q = query.value.trim().toLowerCase()
  const hits = props.docs.filter(d => (view.value === 'all' || (view.value === 'live' ? d.published : secret(d)))
    && (!q || d.title.toLowerCase().includes(q)))
  return props.folders
    .map(name => ({ name, docs: hits.filter(d => d.folder === name), open: !!q || !shut.value.includes(name) }))
    .filter(f => f.docs.length)
})

const colorOf = (d: NoteDoc) => props.inks.find(i => i.name === d.ink)?.color
function toggle(name: string) {
  shut.value = shut.value.includes(name) ? shut.value.filter(n => n !== name) : [...shut.value, name]
}

function create() {
  view.value = 'all'
  query.value = ''
  emit('create')
}
defineExpose({ focusSearch: () => nextTick(() => search.value?.focus()) })
</script>

<template>
  <aside class="ned-side flex h-full min-h-0 flex-col px-3 pt-3.5 pb-3" aria-label="Notes">
    <div class="flex h-8 items-center gap-2.5 px-2">
      <!-- A sheet with a torn lower edge -->
      <svg viewBox="0 0 20 20" class="size-5 shrink-0" aria-hidden="true">
        <path d="M4 1.5h12v14.2l-1.6 1.6-1.9-1.4-1.7 2-1.9-1.7-1.8 1.5-1.6-1.5L4 17.4z" fill="var(--ned-text)" />
        <path d="M7 6h6M7 9.2h6M7 12.4h3.4" stroke="var(--ui-bg)" stroke-width="1.4" stroke-linecap="round" />
      </svg>
      <span class="text-[15px]/5 font-semibold tracking-tight text-highlighted">Deckle</span>
      <span class="ml-auto truncate text-xs/5 text-muted">{{ workspace }}</span>
    </div>

    <div class="mt-3.5 flex gap-1.5">
      <label class="ned-search flex h-8.5 min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 text-muted">
        <UIcon name="i-lucide-search" class="size-3.5 shrink-0" />
        <input ref="search" v-model="query" type="search" placeholder="Find a note" aria-label="Find a note" class="min-w-0 flex-1 bg-transparent text-[13px] text-default outline-none placeholder:text-muted" @keydown.esc.prevent="query = ''">
      </label>
      <button type="button" class="ned-search grid size-8.5 shrink-0 cursor-pointer place-items-center rounded-lg text-toned" aria-label="New note" title="New note" @click="create">
        <UIcon name="i-lucide-square-pen" class="size-4" />
      </button>
    </div>

    <div role="group" aria-label="Show" class="mt-3 flex flex-col gap-px">
      <button
        v-for="v in views"
        :key="v.id"
        type="button"
        class="ned-row flex h-8 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-left text-[13px]"
        :aria-pressed="view === v.id"
        @click="view = v.id"
      >
        <UIcon :name="v.icon" class="size-4 shrink-0 text-muted" />
        <span class="flex-1 truncate">{{ v.label }}</span>
        <span class="text-xs text-muted tabular-nums">{{ v.count }}</span>
      </button>
    </div>

    <nav aria-label="Documents" class="ned-scroll -mx-1 mt-4 min-h-0 flex-1 overflow-y-auto px-1">
      <div v-for="f in tree" :key="f.name" class="mb-3">
        <button type="button" class="ned-folder flex h-7 w-full cursor-pointer items-center gap-1.5 rounded-lg px-2 text-left text-xs font-medium text-muted" :aria-expanded="f.open" @click="toggle(f.name)">
          {{ f.name }}
          <UIcon name="i-lucide-chevron-down" class="size-3 transition-transform motion-reduce:transition-none" :class="!f.open && '-rotate-90'" />
        </button>
        <ul v-if="f.open" class="mt-0.5 flex flex-col gap-px">
          <li v-for="d in f.docs" :key="d.id">
            <button type="button" class="ned-row flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-[13px]" :aria-current="d.id === current ? 'page' : undefined" @click="emit('select', d.id)">
              <span class="min-w-0 flex-1 truncate" :title="d.title">{{ d.title || 'Untitled' }}</span>
              <UIcon v-if="secret(d)" name="i-lucide-lock" class="size-3 shrink-0 text-muted" :aria-label="d.onlyMe ? 'Private' : 'Has a private section'" />
              <span v-if="d.published" class="ned-live size-2.5 shrink-0 rounded-full" :style="{ '--ned-ink': colorOf(d) }" role="img" aria-label="Published" title="Published" />
            </button>
          </li>
        </ul>
      </div>
      <p v-if="!tree.length" class="px-2 py-3 text-[13px]/5 text-muted">
        {{ query ? `No note called “${query}”.` : 'Nothing here yet.' }}
      </p>
    </nav>

    <div class="mt-2 flex items-center gap-2.5 px-2 pt-1">
      <UAvatar :alt="author" size="xs" />
      <span class="min-w-0 flex-1 truncate text-[13px]/5 font-medium text-highlighted">{{ author }}</span>
    </div>
  </aside>
</template>

<style>
.ned-search {
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border);
  transition: background-color 0.15s;
}

.dark .ned-search {
  background: var(--ui-bg-elevated);
}

button.ned-search:hover {
  background: var(--ui-bg-accented);
}

.ned-search:focus-within {
  outline: 2px solid var(--ned-text);
  outline-offset: 0;
}

.ned-search input::-webkit-search-cancel-button {
  display: none;
}

.ned-row {
  color: var(--ui-text-toned);
  transition: background-color 0.15s, color 0.15s;
}

.ned-row:hover {
  background: color-mix(in oklab, var(--ui-text-highlighted) 5%, transparent);
}

.ned-row[aria-pressed='true'],
.ned-row[aria-current] {
  color: var(--ui-text-highlighted);
  background: color-mix(in oklab, var(--ui-text-highlighted) 8%, transparent);
}

.ned-row[aria-current] {
  font-weight: 500;
}

.ned-live {
  background: radial-gradient(circle at 34% 28%, color-mix(in oklab, var(--ned-ink), #fff 45%), var(--ned-ink) 60%);
}
</style>
