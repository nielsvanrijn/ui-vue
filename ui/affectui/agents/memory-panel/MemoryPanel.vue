<script lang="ts">
export interface Memory {
  id: string
  text: string
  category: string
  /** Shown as given, e.g. "From chat" */
  source?: string
  /** Shown as given, e.g. "Oct 12" */
  date?: string
  paused?: boolean
}

export interface MemoryPanelAction {
  label: string
  onClick: () => void
}

const short = (t: string, n = 28) => (t.length > n ? `${t.slice(0, n).trimEnd()}…` : t)
const today = () => new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
let seq = 0
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import MemoryPanelCount from './MemoryPanelCount.vue'

export interface MemoryPanelProps {
  memories: Memory[]
  /** The Use memory switch, controlled */
  enabled?: boolean
  defaultEnabled?: boolean
  /** Order of the groups and the choices for new memories */
  categories?: string[]
  title?: string
  /** Height of the list in px before it scrolls */
  maxHeight?: number
  /** How long Undo stays in the last row after forgetting, in ms */
  undoFor?: number
  /** Source given to memories added in the panel */
  addedSource?: string
  /** A button in the last row – Undo takes its place for a moment after forgetting */
  action?: MemoryPanelAction
}

const props = withDefaults(defineProps<MemoryPanelProps>(), {
  enabled: undefined,
  defaultEnabled: true,
  categories: undefined,
  title: 'Memory',
  maxHeight: 360,
  undoFor: 5000,
  addedSource: 'You added',
  action: undefined,
})

const emit = defineEmits<{
  'update:memories': [memories: Memory[]]
  'update:enabled': [enabled: boolean]
  'add': [memory: Memory]
  'edit': [id: string, text: string]
  'pause': [id: string, paused: boolean]
  'forget': [id: string]
  'restore': [memory: Memory]
}>()

const uid = useId()

// The list lives here; a new array from the parent replaces it
const list = ref<Memory[]>(props.memories.map(m => ({ ...m })))
watch(() => props.memories, (m) => { list.value = m.map(x => ({ ...x })) })
function commit(next: Memory[]) {
  list.value = next
  emit('update:memories', next.map(m => ({ ...m })))
}

const ownEnabled = ref(props.defaultEnabled)
const on = computed(() => props.enabled ?? ownEnabled.value)
function setEnabled(v: boolean) {
  ownEnabled.value = v
  emit('update:enabled', v)
}

const cats = computed(() => {
  const seen = [...(props.categories ?? [])]
  for (const m of list.value) if (!seen.includes(m.category)) seen.push(m.category)
  return seen
})
const countOf = (c: string) => list.value.filter(m => m.category === c).length
const chips = computed(() => [{ value: 'all', label: 'All', count: list.value.length }, ...cats.value.filter(c => countOf(c) > 0).map(c => ({ value: c, label: c, count: countOf(c) }))])
const pausedCount = computed(() => list.value.filter(m => m.paused).length)

// Filtering
const filter = ref('all')
const searchOpen = ref(false)
const query = ref('')
const searchInput = ref<HTMLInputElement>()
const matches = (m: Memory) => (filter.value === 'all' || m.category === filter.value)
  && (!query.value.trim() || m.text.toLowerCase().includes(query.value.trim().toLowerCase()))
const groups = computed(() => cats.value.map(c => ({
  category: c,
  rows: list.value.filter(m => m.category === c),
})).filter(g => g.rows.length))
const visibleCount = computed(() => list.value.filter(m => matches(m) && !leaving.value.has(m.id)).length)

function openSearch() {
  searchOpen.value = true
  nextTick(() => searchInput.value?.focus())
}
function closeSearch() {
  searchOpen.value = false
  query.value = ''
}

const chipEls = ref<HTMLButtonElement[]>([])
function chipKey(e: KeyboardEvent) {
  const i = chips.value.findIndex(c => c.value === filter.value)
  let n = -1
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % chips.value.length
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + chips.value.length) % chips.value.length
  else return
  e.preventDefault()
  filter.value = chips.value[n]!.value
  chipEls.value[n]?.focus()
  chipEls.value[n]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

// Rows that fold in or out
const leaving = ref(new Set<string>())
const entering = ref(new Set<string>())
const FOLD = 280
const timers = new Set<ReturnType<typeof setTimeout>>()
const later = (fn: () => void, ms: number) => {
  const t = setTimeout(() => { timers.delete(t); fn() }, ms)
  timers.add(t)
}

// Pause
function togglePause(m: Memory) {
  const paused = !m.paused
  commit(list.value.map(x => (x.id === m.id ? { ...x, paused } : x)))
  emit('pause', m.id, paused)
}

// Edit
const editing = ref<string | null>(null)
const draft = ref('')
const editEl = ref<HTMLTextAreaElement[]>([])
function startEdit(m: Memory) {
  editing.value = m.id
  draft.value = m.text
  nextTick(() => {
    const el = editEl.value[0]
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
    autosize(el)
  })
}
function cancelEdit() {
  const id = editing.value
  editing.value = null
  nextTick(() => document.getElementById(`${uid}-edit-${id}`)?.focus())
}
function saveEdit() {
  const id = editing.value
  const text = draft.value.trim()
  if (!id || !text) return cancelEdit()
  commit(list.value.map(x => (x.id === id ? { ...x, text } : x)))
  emit('edit', id, text)
  cancelEdit()
}
function editKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveEdit() }
  else if (e.key === 'Escape') { e.preventDefault(); cancelEdit() }
}
function autosize(el: HTMLTextAreaElement) {
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight}px`
}

// Forget, with Undo
const stash = ref<{ memory: Memory, index: number } | null>(null)
let undoTimer: ReturnType<typeof setTimeout> | undefined
function forget(m: Memory) {
  if (leaving.value.has(m.id)) return
  if (editing.value === m.id) editing.value = null
  leaving.value = new Set(leaving.value).add(m.id)
  later(() => {
    const index = list.value.findIndex(x => x.id === m.id)
    if (index < 0) return
    stash.value = { memory: list.value[index]!, index }
    const s = new Set(leaving.value)
    s.delete(m.id)
    leaving.value = s
    commit(list.value.filter(x => x.id !== m.id))
    emit('forget', m.id)
    clearTimeout(undoTimer)
    undoTimer = setTimeout(() => (stash.value = null), props.undoFor)
  }, FOLD)
}
const rowEls = new Map<string, HTMLElement>()
function undo() {
  const s = stash.value
  if (!s) return
  clearTimeout(undoTimer)
  stash.value = null
  const next = [...list.value]
  next.splice(Math.min(s.index, next.length), 0, s.memory)
  entering.value = new Set(entering.value).add(s.memory.id)
  commit(next)
  emit('restore', s.memory)
  if (filter.value !== 'all' && filter.value !== s.memory.category) filter.value = 'all'
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const e = new Set(entering.value)
    e.delete(s.memory.id)
    entering.value = e
    later(() => rowEls.get(s.memory.id)?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' }), 120)
  }))
}

// New memory
const adding = ref(false)
const newText = ref('')
const newCat = ref('')
const newEl = ref<HTMLTextAreaElement>()
const newCatEls = ref<HTMLButtonElement[]>([])
function startAdd() {
  adding.value = true
  newText.value = ''
  newCat.value = filter.value !== 'all' ? filter.value : cats.value[0] ?? 'General'
  nextTick(() => newEl.value?.focus())
}
function cancelAdd() {
  adding.value = false
  nextTick(() => document.getElementById(`${uid}-add`)?.focus())
}
function saveAdd() {
  const text = newText.value.trim()
  if (!text) return
  const memory: Memory = { id: `m-${Date.now().toString(36)}-${seq++}`, text, category: newCat.value, source: props.addedSource, date: today() }
  const next = [...list.value]
  const last = next.map(m => m.category).lastIndexOf(memory.category)
  next.splice(last < 0 ? next.length : last + 1, 0, memory)
  entering.value = new Set(entering.value).add(memory.id)
  commit(next)
  emit('add', memory)
  adding.value = false
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const e = new Set(entering.value)
    e.delete(memory.id)
    entering.value = e
  }))
}
function addKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveAdd() }
  else if (e.key === 'Escape') { e.preventDefault(); cancelAdd() }
}
function newCatKey(e: KeyboardEvent) {
  const i = cats.value.indexOf(newCat.value)
  let n = -1
  if (e.key === 'ArrowRight') n = (i + 1) % cats.value.length
  else if (e.key === 'ArrowLeft') n = (i - 1 + cats.value.length) % cats.value.length
  else return
  e.preventDefault()
  newCat.value = cats.value[n]!
  newCatEls.value[n]?.focus()
}

// What the last row says
const hovered = ref<string | null>(null)
const hoveredMemory = computed(() => list.value.find(m => m.id === hovered.value) ?? null)
const statusKey = computed(() => {
  if (editing.value || adding.value) return 'hint'
  if (stash.value) return 'undo'
  if (hoveredMemory.value) return `row-${hoveredMemory.value.id}-${!!hoveredMemory.value.paused}`
  return 'count'
})
const politeText = computed(() => {
  if (editing.value || adding.value) return 'Enter to save, Escape to cancel'
  if (stash.value) return `Forgot “${stash.value.memory.text}”. Undo is available.`
  return `${list.value.length} memories${pausedCount.value ? `, ${pausedCount.value} paused` : ''}`
})

let reduced = false
onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
})
onBeforeUnmount(() => {
  clearTimeout(undoTimer)
  timers.forEach(clearTimeout)
})

const isHidden = (m: Memory) => !matches(m) || leaving.value.has(m.id) || entering.value.has(m.id)
const groupHidden = (rows: Memory[]) => rows.every(isHidden)

defineExpose({
  forget: (id: string) => { const m = list.value.find(x => x.id === id); if (m) forget(m) },
  undo,
  setFilter: (c: string) => (filter.value = c),
  setHovered: (id: string | null) => (hovered.value = id),
})
</script>

<template>
  <section class="mpnl @container w-full max-w-[400px] min-w-[300px] rounded-[14px] bg-default text-default ring ring-default" role="group" :aria-labelledby="`${uid}-t`">
    <div class="px-4 pt-[15px] pb-3">
      <header class="flex h-7 items-center gap-2">
        <h3 :id="`${uid}-t`" class="m-0 text-[15px] leading-6 font-medium text-highlighted">
          {{ title }}
        </h3>
        <span class="inline-grid h-5 min-w-5 place-items-center rounded-md bg-elevated px-1.5 text-[11px] leading-[18px] font-medium text-toned" :aria-label="`${list.length} memories`">
          <MemoryPanelCount :value="list.length" />
        </span>
        <button
          type="button"
          role="switch"
          class="mpnl-switch ms-auto -me-1.5 inline-flex h-7 shrink-0 items-center gap-2.5 rounded-lg ps-2 pe-1.5 text-[13px] leading-5 text-muted"
          :aria-checked="on"
          :aria-controls="`${uid}-note`"
          @click="setEnabled(!on)"
        >
          <span class="mpnl-switch-label">Use memory</span>
          <span class="mpnl-track" aria-hidden="true"><span class="mpnl-thumb" /></span>
        </button>
      </header>

      <div :id="`${uid}-note`" class="mpnl-fold" :data-hidden="on || undefined" :inert="on || undefined">
        <div>
          <p class="m-0 mt-3 flex gap-2.5 rounded-lg bg-elevated px-3 py-2 text-xs text-toned">
            <UIcon name="i-lucide-info" class="mt-px size-[18px] shrink-0 text-muted" />
            The assistant won't use or save memories in new chats. Nothing here is deleted.
          </p>
        </div>
      </div>

      <div class="mpnl-dim mt-3 flex h-7 items-center gap-2" :data-off="!on || undefined">
        <template v-if="!searchOpen">
          <div class="mpnl-chips relative min-w-0 flex-1">
            <div role="radiogroup" aria-label="Category" class="mpnl-chiprow flex gap-1 overflow-x-auto" @keydown="chipKey">
              <button
                v-for="c in chips"
                :key="c.value"
                ref="chipEls"
                type="button"
                role="radio"
                class="mpnl-chip inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] leading-5 font-medium"
                :aria-checked="filter === c.value"
                :tabindex="filter === c.value ? 0 : -1"
                @click="filter = c.value"
              >
                {{ c.label }}<span class="mpnl-chip-n text-[12px] leading-5 font-normal text-dimmed"><MemoryPanelCount :value="c.count" /></span>
              </button>
            </div>
          </div>
          <button type="button" class="mpnl-icon -me-1 grid size-7 shrink-0 place-items-center rounded-lg text-muted" aria-label="Search memories" @click="openSearch">
            <UIcon name="i-lucide-search" class="size-[17px]" />
          </button>
        </template>
        <div v-else class="flex h-7 min-w-0 flex-1 items-center gap-2 rounded-lg bg-elevated ps-2.5 ring ring-default">
          <UIcon name="i-lucide-search" class="size-[17px] shrink-0 text-muted" />
          <input
            ref="searchInput"
            v-model="query"
            type="search"
            class="mpnl-search min-w-0 flex-1 bg-transparent text-[13px] text-highlighted outline-none placeholder:text-dimmed"
            placeholder="Search memories"
            aria-label="Search memories"
            @keydown.esc.prevent="closeSearch"
          >
          <button type="button" class="mpnl-icon grid size-7 shrink-0 place-items-center rounded-lg text-highlighted" aria-label="Close search" @click="closeSearch">
            <UIcon name="i-lucide-x" class="size-4" />
          </button>
        </div>
      </div>
    </div>

    <div class="mpnl-dim mpnl-list overflow-y-auto border-t border-default px-1.5" :data-off="!on || undefined" :style="{ maxHeight: `${maxHeight}px` }">
      <div class="py-2.5">
        <section
          v-for="g in groups"
          :key="g.category"
          class="mpnl-fold"
          :data-hidden="groupHidden(g.rows) || undefined"
          :inert="groupHidden(g.rows) || undefined"
          :aria-labelledby="`${uid}-g-${g.category}`"
        >
          <div>
            <h4 :id="`${uid}-g-${g.category}`" class="m-0 px-2.5 pt-1.5 pb-1 text-[10px] leading-4 font-medium tracking-[0.05em] text-dimmed uppercase">
              {{ g.category }}
            </h4>
            <div
              v-for="m in g.rows"
              :key="m.id"
              :ref="(el) => { if (el) rowEls.set(m.id, el as HTMLElement); else rowEls.delete(m.id) }"
              class="mpnl-fold"
              :data-hidden="isHidden(m) || undefined"
              :data-leaving="leaving.has(m.id) || undefined"
              :inert="isHidden(m) || undefined"
            >
              <div>
                <div
                  class="mpnl-row group relative rounded-[10px] px-2.5 py-2"
                  :data-paused="m.paused || undefined"
                  :data-editing="editing === m.id || undefined"
                  @mouseenter="hovered = m.id"
                  @mouseleave="hovered === m.id && (hovered = null)"
                  @focusin="hovered = m.id"
                  @focusout="hovered === m.id && (hovered = null)"
                >
                  <textarea
                    v-if="editing === m.id"
                    ref="editEl"
                    v-model="draft"
                    rows="1"
                    class="mpnl-text block w-full resize-none bg-transparent p-0 text-[13px] leading-5 text-highlighted outline-none"
                    :aria-label="`Edit “${short(m.text)}”`"
                    @input="autosize($event.target as HTMLTextAreaElement)"
                    @keydown="editKey"
                  />
                  <p v-else class="mpnl-text m-0 text-[13px] leading-5 text-highlighted">
                    {{ m.text }}
                  </p>
                  <div class="mt-0.5 flex min-h-5 items-center gap-2">
                    <p class="m-0 flex min-w-0 items-center gap-1.5 text-xs text-muted">
                      <span class="truncate">{{ [m.source, m.date].filter(Boolean).join(' · ') }}</span>
                      <Transition name="mpnl-fade">
                        <span v-if="m.paused" class="mpnl-tag inline-flex h-5 shrink-0 items-center rounded-md px-1.5 text-[11px] leading-4 font-medium">Paused</span>
                      </Transition>
                    </p>
                    <div v-if="editing === m.id" class="ms-auto flex shrink-0 gap-1.5">
                      <button type="button" class="mpnl-btn h-7 rounded-lg bg-accented/70 px-2.5 text-[13px] leading-5 font-medium text-highlighted" @click="cancelEdit">
                        Cancel
                      </button>
                      <button type="button" class="mpnl-btn h-7 rounded-lg bg-inverted px-2.5 text-[13px] leading-5 font-medium text-inverted disabled:opacity-40" :disabled="!draft.trim()" @click="saveEdit">
                        Save
                      </button>
                    </div>
                    <div v-else class="mpnl-actions absolute end-1.5 bottom-[5px] flex items-center gap-0.5">
                      <button :id="`${uid}-edit-${m.id}`" type="button" class="mpnl-icon grid size-7 place-items-center rounded-lg text-muted" :aria-label="`Edit “${short(m.text)}”`" @click="startEdit(m)">
                        <UIcon name="i-lucide-pencil" class="size-[17px]" />
                      </button>
                      <button type="button" class="mpnl-icon grid size-7 place-items-center rounded-lg text-muted" :aria-label="`${m.paused ? 'Resume' : 'Pause'} “${short(m.text)}”`" @click="togglePause(m)">
                        <svg v-if="m.paused" viewBox="0 0 16 16" class="size-[15px]" fill="currentColor" aria-hidden="true"><path d="M4.5 2.6c0-.8.9-1.3 1.6-.9l7.2 4.6c.6.4.6 1.3 0 1.7L6.1 12.6c-.7.4-1.6-.1-1.6-.9z" /></svg>
                        <svg v-else viewBox="0 0 16 16" class="size-[15px]" fill="currentColor" aria-hidden="true"><rect x="3.5" y="2.5" width="3" height="11" rx="1" /><rect x="9.5" y="2.5" width="3" height="11" rx="1" /></svg>
                      </button>
                      <button type="button" class="mpnl-icon grid size-7 place-items-center rounded-lg text-muted" :aria-label="`Forget “${short(m.text)}”`" @click="forget(m)">
                        <UIcon name="i-lucide-trash-2" class="size-[17px]" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <p v-if="!visibleCount" class="m-0 py-6 text-center text-[13px] text-dimmed">
          {{ query.trim() ? `No memories match “${query.trim()}”` : 'Nothing remembered yet' }}
        </p>
      </div>
    </div>

    <div class="border-t border-default">
      <button
        v-if="!adding"
        :id="`${uid}-add`"
        type="button"
        class="mpnl-add flex h-[45px] w-full items-center gap-2.5 px-4 text-[13px] leading-5 text-muted"
        @click="startAdd"
      >
        <UIcon name="i-lucide-plus" class="size-[18px]" />New memory
      </button>
      <div v-else class="mpnl-editor px-4 pt-[11px] pb-3">
        <textarea
          ref="newEl"
          v-model="newText"
          rows="1"
          class="block w-full resize-none bg-transparent p-0 text-[13px] leading-5 text-highlighted outline-none placeholder:text-dimmed"
          placeholder="Something the assistant should remember…"
          aria-label="New memory"
          @input="autosize($event.target as HTMLTextAreaElement)"
          @keydown="addKey"
        />
        <div class="mt-3 flex items-center gap-1.5">
          <div role="radiogroup" aria-label="Category of the new memory" class="flex min-w-0 gap-1 overflow-x-auto" @keydown="newCatKey">
            <button
              v-for="c in cats"
              :key="c"
              ref="newCatEls"
              type="button"
              role="radio"
              class="mpnl-chip inline-flex h-7 shrink-0 items-center rounded-lg px-2 text-[12px] leading-5 font-medium"
              :aria-checked="newCat === c"
              :tabindex="newCat === c ? 0 : -1"
              @click="newCat = c"
            >
              {{ c }}
            </button>
          </div>
          <button type="button" class="mpnl-btn ms-auto h-7 shrink-0 rounded-lg px-2.5 text-[13px] leading-5 font-medium text-toned hover:bg-elevated" @click="cancelAdd">
            Cancel
          </button>
          <button type="button" class="mpnl-btn mpnl-save h-7 shrink-0 rounded-lg px-3 text-[13px] leading-5 font-medium" :disabled="!newText.trim()" @click="saveAdd">
            Save
          </button>
        </div>
      </div>
    </div>

    <div class="flex h-[43px] items-center gap-2 border-t border-default ps-4 pe-2 text-xs">
      <Transition name="mpnl-swap" mode="out-in">
        <p :key="statusKey" class="m-0 min-w-0 flex-1 truncate text-muted" aria-hidden="true">
          <template v-if="statusKey === 'hint'">
            Enter to save · Esc to cancel
          </template>
          <template v-else-if="statusKey === 'undo' && stash">
            Forgot “<span class="font-medium text-highlighted">{{ stash.memory.text }}</span>”
          </template>
          <template v-else-if="hoveredMemory">
            <span class="font-medium text-highlighted">{{ hoveredMemory.category }}</span> · {{ hoveredMemory.paused ? 'paused, not used in answers' : on ? 'used in answers' : 'kept, memory is off' }}
          </template>
          <template v-else>
            <span class="text-highlighted"><MemoryPanelCount :value="list.length" /></span> memories<template v-if="pausedCount"> · {{ pausedCount }} paused</template>
          </template>
        </p>
      </Transition>
      <span class="sr-only" aria-live="polite">{{ politeText }}</span>
      <Transition name="mpnl-fade" mode="out-in">
        <button v-if="stash" key="undo" type="button" class="mpnl-tray-btn inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] leading-5 font-medium text-highlighted" @click="undo">
          <UIcon name="i-lucide-undo-2" class="size-4 text-muted" />Undo
        </button>
        <button v-else-if="action" key="action" type="button" class="mpnl-tray-btn inline-flex h-7 shrink-0 items-center rounded-lg px-2.5 text-[13px] leading-5 font-medium text-highlighted" @click="action.onClick()">
          {{ action.label }}
        </button>
      </Transition>
    </div>
  </section>
</template>

<style>
.mpnl {
  --ui-mpnl-tag-bg: #fbf1d6;
  --ui-mpnl-tag: #8f6400;
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
}
.dark .mpnl, [data-theme='dark'] .mpnl {
  --ui-mpnl-tag-bg: #3d3420;
  --ui-mpnl-tag: #f2c94c;
}
.mpnl-switch { cursor: pointer; transition: background-color 150ms ease; }
.mpnl-switch:hover { background: var(--ui-bg-elevated); }
.mpnl-track {
  position: relative;
  width: 32px;
  height: 20px;
  border-radius: 7px;
  background: var(--ui-bg-accented);
  transition: background-color 200ms ease;
}
.mpnl-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 5px;
  background: #fff;
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
.mpnl-switch[aria-checked='true'] .mpnl-track { background: var(--ui-primary); }
.mpnl-switch[aria-checked='true'] .mpnl-thumb { transform: translateX(12px); }
@container (max-width: 320px) { .mpnl-switch-label { display: none; } }
.mpnl-chiprow { scrollbar-width: none; }
.mpnl-chiprow::-webkit-scrollbar { display: none; }
.mpnl-chips::after {
  content: '';
  position: absolute;
  inset-block: 0;
  inset-inline-end: 0;
  width: 20px;
  pointer-events: none;
  background: linear-gradient(to left, var(--ui-bg), transparent);
}
.mpnl-chip {
  color: var(--ui-text-muted);
  box-shadow: inset 0 0 0 1px var(--ui-border);
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}
.mpnl-chip:hover { color: var(--ui-text-highlighted); }
.mpnl-chip[aria-checked='true'] { background: var(--ui-bg-elevated); color: var(--ui-text-highlighted); box-shadow: inset 0 0 0 1px var(--ui-border-accented); }
@container (max-width: 360px) { .mpnl-chip-n { display: none; } }
.mpnl-icon, .mpnl-btn, .mpnl-add, .mpnl-tray-btn { cursor: pointer; transition: background-color 150ms ease, color 150ms ease, opacity 150ms ease; }
.mpnl-icon:hover { background: var(--ui-bg-accented); color: var(--ui-text-highlighted); }
.mpnl-add:hover { color: var(--ui-text-highlighted); }
.mpnl-tray-btn { box-shadow: inset 0 0 0 1px var(--ui-border); }
.mpnl-tray-btn:hover { background: var(--ui-bg-elevated); }
.mpnl-save { background: var(--ui-bg-inverted); color: var(--ui-text-inverted); }
.mpnl-save:disabled { background: var(--ui-bg-accented); color: var(--ui-text-dimmed); cursor: default; }
.mpnl :focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.mpnl textarea:focus-visible, .mpnl input:focus-visible { outline: none; }
.mpnl-row { transition: background-color 150ms ease; }
.mpnl-row:hover, .mpnl-row:focus-within, .mpnl-row[data-editing] { background: var(--ui-bg-elevated); }
.mpnl-row .mpnl-text { transition: color 200ms ease; }
.mpnl-row[data-paused] .mpnl-text { color: var(--ui-text-muted); }
.mpnl-actions { opacity: 0; transition: opacity 150ms ease; }
.mpnl-row:hover .mpnl-actions, .mpnl-row:focus-within .mpnl-actions { opacity: 1; }
@media (hover: none) {
  .mpnl-actions { opacity: 1; }
  .mpnl-icon { width: 2.25rem; height: 2.25rem; }
}
.mpnl-tag { background: var(--ui-mpnl-tag-bg); color: var(--ui-mpnl-tag); }
.mpnl-fold {
  display: grid;
  grid-template-rows: 1fr;
  transition: grid-template-rows 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease, filter 280ms ease;
}
.mpnl-fold > div { min-height: 0; overflow: hidden; }
.mpnl-fold[data-hidden] { grid-template-rows: 0fr; opacity: 0; }
.mpnl-fold[data-leaving] { filter: blur(4px); }
.mpnl-dim { transition: opacity 220ms ease; }
.mpnl-dim[data-off] { opacity: 0.55; }
.mpnl-search::-webkit-search-cancel-button { display: none; }
.mpnl-roll-enter-active, .mpnl-roll-leave-active { transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease; }
.mpnl-roll-enter-from { transform: translateY(70%); opacity: 0; }
.mpnl-roll-leave-to { transform: translateY(-70%); opacity: 0; }
.mpnl-swap-enter-active, .mpnl-swap-leave-active { transition: opacity 140ms ease, filter 140ms ease; }
.mpnl-swap-enter-from, .mpnl-swap-leave-to { opacity: 0; filter: blur(3px); }
.mpnl-fade-enter-active, .mpnl-fade-leave-active { transition: opacity 180ms ease; }
.mpnl-fade-enter-from, .mpnl-fade-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .mpnl *, .mpnl *::before, .mpnl *::after { transition: none !important; animation: none !important; }
}
</style>
