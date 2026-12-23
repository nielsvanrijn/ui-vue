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
// Counts drop as soon as a memory starts folding away
const live = computed(() => list.value.filter(m => !leaving.value.has(m.id)))
const countOf = (c: string) => live.value.filter(m => m.category === c).length
const chips = computed(() => [{ value: 'all', label: 'All', count: live.value.length }, ...cats.value.filter(c => countOf(c) > 0).map(c => ({ value: c, label: c, count: countOf(c) }))])
const pausedCount = computed(() => live.value.filter(m => m.paused).length)

// Filtering
const filter = ref('all')
const searchOpen = ref(false)
const query = ref('')
const searchInput = ref<HTMLInputElement>()
const matchesWith = (m: Memory, f: string, q: string) => (f === 'all' || m.category === f)
  && (!q.trim() || m.text.toLowerCase().includes(q.trim().toLowerCase()))
const matches = (m: Memory) => matchesWith(m, filter.value, query.value)

// A filter change blurs rows out in place, then the list jumps to its new height and new rows blur in
const fadeOut = ref(new Set<string>())
const fadeIn = ref(new Set<string>())
let fadeRun = 0
watch([filter, query], ([f, q], [pf, pq]) => {
  const was = new Set(list.value.filter(m => matchesWith(m, pf, pq)).map(m => m.id))
  const now = new Set(list.value.filter(m => matchesWith(m, f, q)).map(m => m.id))
  const run = ++fadeRun
  fadeOut.value = new Set([...was].filter(id => !now.has(id)))
  fadeIn.value = new Set([...now].filter(id => !was.has(id)))
  if (reduced) { fadeOut.value = new Set(); fadeIn.value = new Set(); return }
  const reveal = () => requestAnimationFrame(() => requestAnimationFrame(() => run === fadeRun && (fadeIn.value = new Set())))
  if (!fadeOut.value.size) return reveal()
  later(() => {
    if (run !== fadeRun) return
    fadeOut.value = new Set()
    reveal()
  }, 100)
})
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
const statusKey = computed(() => {
  if (adding.value) return 'add'
  if (editing.value) return 'edit'
  if (stash.value) return 'undo'
  return on.value ? 'count' : 'off'
})
const politeText = computed(() => {
  if (adding.value) return 'Pick a category, Enter to save'
  if (editing.value) return 'Enter to save, Escape to cancel'
  if (stash.value) return `Forgot “${stash.value.memory.text}”. Undo is available.`
  if (!on.value) return 'Memory is off'
  return `${live.value.length} memories${pausedCount.value ? `, ${pausedCount.value} paused` : ''}`
})

let reduced = false
onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
})
onBeforeUnmount(() => {
  clearTimeout(undoTimer)
  timers.forEach(clearTimeout)
})

const isGone = (m: Memory) => !matches(m) && !fadeOut.value.has(m.id)
const isFolded = (m: Memory) => leaving.value.has(m.id) || entering.value.has(m.id)
const isHidden = (m: Memory) => isGone(m) || isFolded(m)
const groupGone = (rows: Memory[]) => rows.every(isGone)
const groupHidden = (rows: Memory[]) => !groupGone(rows) && rows.every(isHidden)
const groupIn = (rows: Memory[]) => rows.filter(m => !isGone(m)).every(m => fadeIn.value.has(m.id))

defineExpose({
  forget: (id: string) => { const m = list.value.find(x => x.id === id); if (m) forget(m) },
  undo,
  setFilter: (c: string) => (filter.value = c),
})
</script>

<template>
  <section class="mpnl @container w-full max-w-[400px] min-w-[300px] rounded-[10px] text-[13px] leading-5" role="group" :aria-labelledby="`${uid}-t`">
    <div class="ps-4 pe-2.5 pt-3">
      <header class="flex h-7 items-center gap-2">
        <h3 :id="`${uid}-t`" class="mpnl-hi m-0 text-[15px] leading-6 font-medium">
          {{ title }}
        </h3>
        <span class="mpnl-badge inline-grid h-[18px] min-w-5 place-items-center rounded-[5px] px-[5px] text-[11px] leading-[18px] font-medium" :aria-label="`${live.length} memories`">
          <MemoryPanelCount :value="live.length" />
        </span>
        <button
          type="button"
          role="switch"
          class="mpnl-switch ms-auto inline-flex h-7 shrink-0 items-center gap-2 rounded-md ps-2 pe-1.5"
          :aria-checked="on"
          :aria-controls="`${uid}-note`"
          @click="setEnabled(!on)"
        >
          <span class="mpnl-switch-label">Use memory</span>
          <span class="mpnl-track" aria-hidden="true"><span class="mpnl-thumb" /></span>
        </button>
      </header>
    </div>

    <div :id="`${uid}-note`" class="mpnl-fold" :data-hidden="on || undefined" :inert="on || undefined">
      <div>
        <p class="mpnl-note m-0 ms-4 me-3 mt-2.5 flex gap-2 rounded-lg px-2.5 py-2 text-xs">
          <UIcon name="i-lucide-info" class="mpnl-ic size-4 scale-[0.9375] shrink-0" />
          <span>The assistant won't use or save memories in new chats. Nothing here is deleted.</span>
        </p>
      </div>
    </div>

    <div class="mpnl-dim mpnl-line-b flex items-center gap-2 ps-4 pe-2.5 py-3" :data-off="!on || undefined">
      <div v-if="!searchOpen" role="radiogroup" aria-label="Category" class="mpnl-chiprow -m-[3px] flex min-w-0 flex-1 gap-1 overflow-x-auto p-[3px]" @keydown="chipKey">
        <button
          v-for="c in chips"
          :key="c.value"
          ref="chipEls"
          type="button"
          role="radio"
          class="mpnl-chip inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 font-medium"
          :aria-checked="filter === c.value"
          :tabindex="filter === c.value ? 0 : -1"
          @click="filter = c.value"
        >
          {{ c.label }}<span class="mpnl-chip-n text-xs leading-5 font-normal"><MemoryPanelCount :value="c.count" /></span>
        </button>
      </div>
      <div v-else class="mpnl-searchbox flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md ps-2 pe-0.5">
        <UIcon name="i-lucide-search" class="size-4 scale-[0.9375] shrink-0" />
        <input
          ref="searchInput"
          v-model="query"
          type="search"
          class="mpnl-search mpnl-hi min-w-0 flex-1 bg-transparent outline-none"
          placeholder="Search memories"
          aria-label="Search memories"
          @keydown.esc.prevent="closeSearch"
        >
        <button type="button" class="mpnl-icon grid size-6 shrink-0 place-items-center rounded-md" aria-label="Close search" @click="closeSearch">
          <UIcon name="i-lucide-x" class="size-4 scale-[0.9375]" />
        </button>
      </div>
      <button v-if="!searchOpen" type="button" class="mpnl-icon grid size-7 shrink-0 place-items-center rounded-md" aria-label="Search memories" @click="openSearch">
        <UIcon name="i-lucide-search" class="size-4 scale-[0.9375]" />
      </button>
    </div>

    <div class="mpnl-dim mpnl-list overflow-y-auto px-1.5 pt-0.5 pb-1.5" :data-off="!on || undefined" :style="{ maxHeight: `${maxHeight}px` }">
      <section
        v-for="g in groups"
        :key="g.category"
        class="mpnl-fold"
        :data-gone="groupGone(g.rows) || undefined"
        :data-hidden="groupHidden(g.rows) || undefined"
        :data-in="groupIn(g.rows) || undefined"
        :inert="groupGone(g.rows) || groupHidden(g.rows) || undefined"
        :aria-labelledby="`${uid}-g-${g.category}`"
      >
        <div>
          <h4 :id="`${uid}-g-${g.category}`" class="mpnl-dimtext m-0 px-2.5 pt-3 pb-1 text-[10px] leading-4 font-medium tracking-[0.5px] uppercase">
            {{ g.category }}
          </h4>
          <ul class="m-0 list-none p-0">
            <li
              v-for="m in g.rows"
              :key="m.id"
              :ref="(el) => { if (el) rowEls.set(m.id, el as HTMLElement); else rowEls.delete(m.id) }"
              class="mpnl-fold"
              :data-gone="isGone(m) || undefined"
              :data-hidden="isFolded(m) || undefined"
              :data-out="fadeOut.has(m.id) || undefined"
              :data-in="fadeIn.has(m.id) || undefined"
              :data-leaving="leaving.has(m.id) || undefined"
              :inert="isHidden(m) || undefined"
            >
              <div>
                <div
                  class="mpnl-row relative rounded-lg px-2.5 pt-2 pb-[7px] data-editing:pb-2"
                  :data-paused="m.paused || undefined"
                  :data-editing="editing === m.id || undefined"
                >
                  <textarea
                    v-if="editing === m.id"
                    ref="editEl"
                    v-model="draft"
                    rows="1"
                    class="mpnl-text mpnl-hi block w-full resize-none bg-transparent p-0 outline-none"
                    :aria-label="`Edit “${short(m.text)}”`"
                    @input="autosize($event.target as HTMLTextAreaElement)"
                    @keydown="editKey"
                  />
                  <p v-else class="mpnl-text m-0">
                    {{ m.text }}
                  </p>
                  <div class="flex min-h-5 items-center gap-1.5 text-xs" :class="editing === m.id ? 'mt-1.5' : 'mt-0.5'">
                    <span class="mpnl-dimtext min-w-0 truncate"><template v-for="(part, i) in [m.source, m.date].filter(Boolean)" :key="i"><span v-if="i" class="mpnl-sep"> · </span>{{ part }}</template></span>
                    <Transition name="mpnl-tag">
                      <span v-if="m.paused" class="mpnl-tag inline-flex h-[18px] shrink-0 items-center rounded-[5px] px-1.5 text-[11px] leading-4 font-medium">Paused</span>
                    </Transition>
                    <div v-if="editing === m.id" class="ms-auto flex shrink-0 gap-1">
                      <button type="button" class="mpnl-btn mpnl-ghost h-7 rounded-md px-2.5 text-[13px] leading-5 font-medium" @click="cancelEdit">
                        Cancel
                      </button>
                      <button type="button" class="mpnl-btn mpnl-save h-7 rounded-md px-2.5 text-[13px] leading-5 font-medium" :disabled="!draft.trim()" @click="saveEdit">
                        Save
                      </button>
                    </div>
                    <span v-else class="mpnl-actions absolute end-1 top-[26px] flex items-center gap-0.5">
                      <button :id="`${uid}-edit-${m.id}`" type="button" class="mpnl-icon grid size-7 place-items-center rounded-md" :aria-label="`Edit “${short(m.text)}”`" @click="startEdit(m)">
                        <UIcon name="i-lucide-pencil" class="size-4 scale-[0.9375]" />
                      </button>
                      <button type="button" class="mpnl-icon grid size-7 place-items-center rounded-md" :aria-label="`${m.paused ? 'Resume' : 'Pause'} “${short(m.text)}”`" @click="togglePause(m)">
                        <svg v-if="m.paused" viewBox="0 0 16 16" class="size-4" fill="currentColor" aria-hidden="true"><path d="M4.5 3.6c0-.8.9-1.3 1.6-.9l7.1 4.4c.6.4.6 1.3 0 1.7l-7.1 4.4c-.7.4-1.6-.1-1.6-.9z" /></svg>
                        <svg v-else viewBox="0 0 16 16" class="size-4" fill="currentColor" aria-hidden="true"><rect x="4.5" y="2.5" width="2.5" height="11" rx="0.8" /><rect x="9" y="2.5" width="2.5" height="11" rx="0.8" /></svg>
                      </button>
                      <button type="button" class="mpnl-icon grid size-7 place-items-center rounded-md" :aria-label="`Forget “${short(m.text)}”`" @click="forget(m)">
                        <UIcon name="i-lucide-trash-2" class="size-4 scale-[0.9375]" />
                      </button>
                    </span>
                  </div>
                </div>
              </div>
            </li>
          </ul>
        </div>
      </section>
      <div class="mpnl-fold" :data-hidden="!!visibleCount || undefined">
        <div>
          <p class="mpnl-dimtext m-0 px-2 pt-5 pb-3.5 text-center">
            {{ query.trim() ? `No memories match “${query.trim()}”` : list.length ? 'No memories here' : 'Nothing remembered yet' }}
          </p>
        </div>
      </div>
    </div>

    <div class="mpnl-line-t p-1.5">
      <button
        v-if="!adding"
        :id="`${uid}-add`"
        type="button"
        class="mpnl-add flex h-8 w-full items-center gap-2 rounded-md px-2.5"
        @click="startAdd"
      >
        <UIcon name="i-lucide-plus" class="mpnl-ic size-4 scale-[0.9375]" />New memory
      </button>
      <div v-else class="ps-2.5 pe-1 pt-[5px] pb-[3px]">
        <textarea
          ref="newEl"
          v-model="newText"
          rows="1"
          class="mpnl-hi mpnl-ph block w-full resize-none bg-transparent p-0 outline-none"
          placeholder="Something the assistant should remember…"
          aria-label="New memory"
          @input="autosize($event.target as HTMLTextAreaElement)"
          @keydown="addKey"
        />
        <div class="mt-2.5 flex items-center gap-1">
          <div role="radiogroup" aria-label="Category of the new memory" class="mpnl-chiprow -m-[3px] flex min-w-0 gap-1 overflow-x-auto p-[3px]" @keydown="newCatKey">
            <button
              v-for="c in cats"
              :key="c"
              ref="newCatEls"
              type="button"
              role="radio"
              class="mpnl-chip inline-flex h-7 shrink-0 items-center rounded-md px-2 text-xs font-medium"
              :aria-checked="newCat === c"
              :tabindex="newCat === c ? 0 : -1"
              @click="newCat = c"
            >
              {{ c }}
            </button>
          </div>
          <button type="button" class="mpnl-btn mpnl-ghost ms-auto h-7 shrink-0 rounded-md px-2.5 font-medium" @click="cancelAdd">
            Cancel
          </button>
          <button type="button" class="mpnl-btn mpnl-save h-7 shrink-0 rounded-md px-2.5 font-medium" :disabled="!newText.trim()" @click="saveAdd">
            Save
          </button>
        </div>
      </div>
    </div>

    <div class="mpnl-line-t flex h-11 items-center gap-2 ps-4 pe-2 text-xs leading-4">
      <div class="grid min-w-0 flex-1">
        <Transition name="mpnl-swap">
          <p :key="statusKey" class="mpnl-dimtext col-start-1 row-start-1 m-0 flex min-w-0 tabular-nums" aria-hidden="true">
            <template v-if="statusKey === 'add'">
              Pick a category · Enter to save
            </template>
            <template v-else-if="statusKey === 'edit'">
              Enter to save · Esc to cancel
            </template>
            <template v-else-if="statusKey === 'off'">
              Memory is off
            </template>
            <template v-else-if="statusKey === 'undo' && stash">
              <span class="shrink-0">Forgot “</span><b class="mpnl-fg min-w-0 truncate font-medium">{{ stash.memory.text }}</b><span class="shrink-0">”</span>
            </template>
            <span v-else class="truncate">
              <b class="mpnl-fg font-medium"><MemoryPanelCount :value="live.length" /></b> memories<template v-if="pausedCount"> · {{ pausedCount }} paused</template>
            </span>
          </p>
        </Transition>
      </div>
      <span class="sr-only" aria-live="polite">{{ politeText }}</span>
      <Transition name="mpnl-fade" mode="out-in">
        <button v-if="stash" key="undo" type="button" class="mpnl-raised inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md ps-2 pe-2.5 text-[13px] leading-5 font-medium" @click="undo">
          <UIcon name="i-lucide-undo-2" class="mpnl-ic size-4 scale-[0.9375]" />Undo
        </button>
        <button v-else-if="action" key="action" type="button" class="mpnl-raised inline-flex h-7 shrink-0 items-center rounded-md px-2.5 text-[13px] leading-5 font-medium" @click="action.onClick()">
          {{ action.label }}
        </button>
      </Transition>
    </div>
  </section>
</template>

<style>
.mpnl {
  --mpnl-focus: rgb(0 96 226 / 0.7);
  --mpnl-bg: #fff;
  --mpnl-fg: rgb(0 0 0 / 0.88);
  --mpnl-hi: #000;
  --mpnl-muted: rgb(0 0 0 / 0.61);
  --mpnl-dim: rgb(0 0 0 / 0.45);
  --mpnl-icon: rgb(0 0 0 / 0.447);
  --mpnl-faint: rgb(0 0 0 / 0.27);
  --mpnl-fill: rgb(0 0 0 / 0.06);
  --mpnl-soft: rgb(0 0 0 / 0.03);
  --mpnl-on: rgb(0 96 226 / 0.765);
  --mpnl-off: rgb(0 0 0 / 0.1);
  --mpnl-thumb-off: #fff;
  --mpnl-tag-bg: rgb(232 176 0 / 0.12);
  --mpnl-tag: #8f6c00;
  --mpnl-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  background: var(--mpnl-bg);
  color: var(--mpnl-fg);
  box-shadow: var(--mpnl-shadow);
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
}
.dark .mpnl, [data-theme='dark'] .mpnl {
  --mpnl-focus: rgb(77 141 255 / 0.8);
  --mpnl-bg: #1c1c1e;
  --mpnl-fg: rgb(255 255 255 / 0.9);
  --mpnl-hi: #fff;
  --mpnl-muted: rgb(255 255 255 / 0.62);
  --mpnl-dim: rgb(255 255 255 / 0.46);
  --mpnl-icon: rgb(255 255 255 / 0.5);
  --mpnl-faint: rgb(255 255 255 / 0.3);
  --mpnl-fill: rgb(255 255 255 / 0.08);
  --mpnl-soft: rgb(255 255 255 / 0.04);
  --mpnl-on: #4fb0fe;
  --mpnl-off: rgb(255 255 255 / 0.14);
  --mpnl-thumb-off: rgb(255 255 255 / 0.55);
  --mpnl-tag-bg: rgb(230 194 77 / 0.14);
  --mpnl-tag: #e6c24d;
  --mpnl-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
}
.mpnl-hi { color: var(--mpnl-hi); }
.mpnl-fg { color: var(--mpnl-fg); }
.mpnl-dimtext { color: var(--mpnl-dim); }
.mpnl-sep { color: var(--mpnl-faint); }
.mpnl-ic { color: var(--mpnl-icon); }
.mpnl-ph::placeholder, .mpnl-search::placeholder { color: var(--mpnl-dim); }
.mpnl-line-b { border-bottom: 1px solid var(--mpnl-fill); }
.mpnl-line-t { border-top: 1px solid var(--mpnl-fill); }
.mpnl-badge { background: var(--mpnl-fill); color: var(--mpnl-muted); }
.mpnl-note { background: var(--mpnl-soft); color: var(--mpnl-muted); }
.mpnl-switch { color: var(--mpnl-muted); cursor: pointer; transition: background-color 90ms ease; }
.mpnl-switch:hover { background: var(--mpnl-soft); color: var(--mpnl-fg); }
.mpnl-track {
  position: relative;
  width: 26px;
  height: 16px;
  border-radius: 5px;
  background: var(--mpnl-off);
  transition: background-color 200ms ease;
}
.mpnl-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 12px;
  height: 12px;
  border-radius: 3.5px;
  background: var(--mpnl-thumb-off);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 2px rgb(0 0 0 / 0.16);
  transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1), background-color 200ms ease;
}
.mpnl-switch[aria-checked='true'] .mpnl-track { background: var(--mpnl-on); }
.mpnl-switch[aria-checked='true'] .mpnl-thumb { transform: translateX(10px); background: #fff; }
@container (max-width: 320px) { .mpnl-switch-label { display: none; } }
.mpnl-chiprow { scrollbar-width: none; }
.mpnl-chiprow::-webkit-scrollbar { display: none; }
.mpnl-chip {
  color: var(--mpnl-muted);
  box-shadow: inset 0 0 0 0.5px var(--mpnl-fill);
  cursor: pointer;
  transition: background-color 90ms ease, color 90ms ease;
}
.mpnl-chip-n { color: var(--mpnl-dim); transition: color 90ms ease; }
.mpnl-chip:hover { color: var(--mpnl-fg); }
.mpnl-chip[aria-checked='true'] { background: var(--mpnl-fill); color: var(--mpnl-fg); }
.mpnl-chip[aria-checked='true'] .mpnl-chip-n { color: var(--mpnl-muted); }
@container (max-width: 360px) { .mpnl-chip-n { display: none; } }
.mpnl-searchbox { background: var(--mpnl-soft); box-shadow: inset 0 0 0 0.5px var(--mpnl-fill); color: var(--mpnl-icon); }
.mpnl-icon { color: var(--mpnl-icon); }
.mpnl-icon, .mpnl-btn, .mpnl-add, .mpnl-raised { cursor: pointer; transition: background-color 90ms ease, color 90ms ease, opacity 200ms ease; }
.mpnl-icon:hover { background: var(--mpnl-fill); color: var(--mpnl-fg); }
.mpnl-add { color: var(--mpnl-muted); }
.mpnl-add:hover { background: var(--mpnl-soft); color: var(--mpnl-fg); }
.mpnl-ghost { color: var(--mpnl-muted); }
.mpnl-ghost:hover { background: var(--mpnl-soft); color: var(--mpnl-fg); }
.mpnl-raised { background: var(--mpnl-bg); color: var(--mpnl-hi); box-shadow: var(--mpnl-shadow); }
.mpnl-raised:hover { background: var(--mpnl-soft); }
.mpnl-save { background: var(--mpnl-fg); color: var(--mpnl-bg); }
.mpnl-save:disabled { opacity: 0.3; cursor: default; }
.mpnl :focus-visible { outline: 2px solid var(--mpnl-focus); outline-offset: 2px; }
.mpnl textarea:focus-visible, .mpnl input:focus-visible { outline: none; }
.mpnl-row { transition: background-color 90ms ease-out, opacity 220ms ease; }
.mpnl-row:hover, .mpnl-row:focus-within, .mpnl-row[data-editing] { background: var(--mpnl-soft); }
.mpnl-row .mpnl-text { color: var(--mpnl-fg); transition: color 240ms ease; }
.mpnl-row[data-paused] .mpnl-text { color: var(--mpnl-dim); }
.mpnl-actions { opacity: 0; transition: opacity 120ms ease; }
.mpnl-row:hover .mpnl-actions, .mpnl-row:focus-within .mpnl-actions { opacity: 1; }
@media (hover: none) {
  .mpnl-actions { opacity: 1; }
}
.mpnl-tag { background: var(--mpnl-tag-bg); color: var(--mpnl-tag); }
.mpnl-fold {
  display: grid;
  grid-template-rows: 1fr;
  transition: grid-template-rows 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease, filter 280ms ease;
}
.mpnl-fold > div { min-height: 0; overflow: hidden; }
.mpnl-fold[data-hidden] { grid-template-rows: 0fr; opacity: 0; }
.mpnl-fold[data-leaving] { filter: blur(4px); }
.mpnl-fold[data-gone] { display: none; }
.mpnl-fold[data-out], .mpnl-fold[data-in] { opacity: 0; filter: blur(4px); transition-duration: 0ms, 90ms, 90ms; }
.mpnl-fold[data-in] { transition: none; }
.mpnl-dim { transition: opacity 220ms ease; }
.mpnl-dim[data-off] { opacity: 0.5; }
.mpnl-search::-webkit-search-cancel-button { display: none; }
.mpnl-roll-enter-active, .mpnl-roll-leave-active { transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease; }
.mpnl-roll-enter-from { transform: translateY(70%); opacity: 0; }
.mpnl-roll-leave-to { transform: translateY(-70%); opacity: 0; }
.mpnl-swap-enter-active, .mpnl-swap-leave-active { transition: opacity 220ms ease, filter 220ms ease; }
.mpnl-swap-enter-from, .mpnl-swap-leave-to { opacity: 0; filter: blur(3px); }
.mpnl-fade-enter-active, .mpnl-fade-leave-active { transition: opacity 180ms ease; }
.mpnl-fade-enter-from, .mpnl-fade-leave-to { opacity: 0; }
.mpnl-tag-enter-active, .mpnl-tag-leave-active { transition: opacity 220ms ease, transform 280ms cubic-bezier(0.22, 1, 0.36, 1); }
.mpnl-tag-leave-active { position: absolute; }
.mpnl-tag-enter-from, .mpnl-tag-leave-to { opacity: 0; transform: scale(0.9); }
@media (prefers-reduced-motion: reduce) {
  .mpnl *, .mpnl *::before, .mpnl *::after { transition: none !important; animation: none !important; }
}
</style>
