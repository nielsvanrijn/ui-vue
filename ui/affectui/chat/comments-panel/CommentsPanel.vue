<script lang="ts">
export interface CommentAuthor {
  name: string
  /** Image URL; initials when left out */
  avatar?: string
}

export interface PanelComment {
  id: string
  author: CommentAuthor
  /** ms, a Date or ISO text */
  createdAt: number | Date | string
  /** Text starting with /edit becomes a runnable edit */
  text: string
  resolved?: boolean
}

type Filter = 'all' | 'questions' | 'edits'
type EditState = 'idle' | 'running' | 'applied'

const EDIT = /^\/edit\b\s*/i

export function isEditComment(c: PanelComment) {
  return EDIT.test(c.text.trim())
}

function ms(t: PanelComment['createdAt']) {
  return typeof t === 'number' ? t : t instanceof Date ? t.getTime() : Date.parse(t)
}

export function formatCommentAge(t: number, now: number) {
  const m = Math.floor(Math.max(0, now - t) / 60_000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}min ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

function initials(name: string) {
  const p = name.trim().split(/\s+/)
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1]![0] : '')).toUpperCase()
}

// A soft tint per person for initials avatars
const TINTS = ['#f5d0c5', '#c7d7f5', '#d3ecd0', '#eedcf7', '#f8e3b8', '#c9ece9']
function tint(name: string) {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return TINTS[h % TINTS.length]
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface CommentsPanelProps {
  comments: PanelComment[]
  /** Author of new comments */
  currentUser: CommentAuthor
  /** Runs an edit; the button shows Running… until a returned promise settles */
  onRunEdit?: (comment: PanelComment) => Promise<void> | void
  /** Shows a close button */
  onClose?: () => void
  title?: string
}

const props = withDefaults(defineProps<CommentsPanelProps>(), { title: 'Comments' })
const emit = defineEmits<{
  add: [comment: PanelComment]
  resolve: [comment: PanelComment, resolved: boolean]
}>()

const uid = useId()

// Comments added here, and resolve / edit state per comment
const added = ref<PanelComment[]>([])
const resolvedMap = ref<Record<string, boolean>>({})
const editState = ref<Record<string, EditState>>({})
const all = computed(() => [...added.value, ...props.comments.filter(c => !added.value.some(a => a.id === c.id))])
const isResolved = (c: PanelComment) => resolvedMap.value[c.id] ?? !!c.resolved

const filter = ref<Filter>('all')
const sort = ref<'newest' | 'oldest'>('newest')
const shown = computed(() => {
  const list = all.value.filter((c) => {
    if (filter.value === 'edits') return isEditComment(c)
    if (filter.value === 'questions') return !isEditComment(c) && c.text.includes('?')
    return true
  })
  return list.sort((a, b) => (sort.value === 'newest' ? ms(b.createdAt) - ms(a.createdAt) : ms(a.createdAt) - ms(b.createdAt)))
})
const openEdits = computed(() => all.value.filter(c => isEditComment(c) && editState.value[c.id] !== 'applied' && !isResolved(c)).length)

const tabs = computed(() => [
  { id: 'all' as const, label: 'All' },
  { id: 'questions' as const, label: 'Questions' },
  { id: 'edits' as const, label: 'Edits', count: openEdits.value },
])
function onTabKey(e: KeyboardEvent, i: number) {
  const n = tabs.value.length
  let next = -1
  if (e.key === 'ArrowRight') next = (i + 1) % n
  else if (e.key === 'ArrowLeft') next = (i - 1 + n) % n
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = n - 1
  if (next < 0) return
  e.preventDefault()
  filter.value = tabs.value[next]!.id
  nextTick(() => document.getElementById(`${uid}-tab-${tabs.value[next]!.id}`)?.focus())
}

// Relative times only on the client
const now = ref<number | null>(null)
let tick: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  now.value = Date.now()
  tick = setInterval(() => (now.value = Date.now()), 30_000)
})
onBeforeUnmount(() => clearInterval(tick))
const age = (c: PanelComment) => (now.value === null ? '' : formatCommentAge(ms(c.createdAt), now.value))
const iso = (c: PanelComment) => new Date(ms(c.createdAt)).toISOString()

function toggleResolve(c: PanelComment) {
  const next = !isResolved(c)
  resolvedMap.value = { ...resolvedMap.value, [c.id]: next }
  emit('resolve', c, next)
}

async function runEdit(c: PanelComment) {
  if (editState.value[c.id] === 'running') return
  editState.value = { ...editState.value, [c.id]: 'running' }
  try {
    await props.onRunEdit?.(c)
    editState.value = { ...editState.value, [c.id]: 'applied' }
  }
  catch {
    editState.value = { ...editState.value, [c.id]: 'idle' }
  }
}
function undo(c: PanelComment) {
  editState.value = { ...editState.value, [c.id]: 'idle' }
}

// Sort menu
const sortOpen = ref(false)
const sortBtn = ref<HTMLButtonElement>()
const sortMenu = ref<HTMLElement>()
const SORTS = [{ id: 'newest' as const, label: 'Newest first' }, { id: 'oldest' as const, label: 'Oldest first' }]
function openSort() {
  sortOpen.value = true
  nextTick(() => sortMenu.value?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus())
}
function closeSort(refocus = true) {
  sortOpen.value = false
  if (refocus) sortBtn.value?.focus()
}
function pickSort(id: 'newest' | 'oldest') {
  sort.value = id
  closeSort()
}
function onSortKey(e: KeyboardEvent) {
  const items = [...(sortMenu.value?.querySelectorAll<HTMLElement>('[role=menuitemradio]') ?? [])]
  const i = items.indexOf(document.activeElement as HTMLElement)
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
  }
  else if (e.key === 'Escape') {
    e.preventDefault()
    closeSort()
  }
  else if (e.key === 'Tab') closeSort(false)
}
function onDocDown(e: PointerEvent) {
  if (sortOpen.value && !sortMenu.value?.contains(e.target as Node) && !sortBtn.value?.contains(e.target as Node)) closeSort(false)
}
onMounted(() => document.addEventListener('pointerdown', onDocDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocDown))

// Composer
const draft = ref('')
const list = ref<HTMLElement>()
const fresh = ref<string | null>(null)
function send() {
  const text = draft.value.trim()
  if (!text) return
  const c: PanelComment = { id: `c-${Date.now().toString(36)}`, author: props.currentUser, createdAt: Date.now(), text }
  added.value = [c, ...added.value]
  fresh.value = c.id
  draft.value = ''
  now.value = Date.now()
  if (isEditComment(c) && filter.value === 'questions') filter.value = 'all'
  if (!isEditComment(c) && filter.value === 'edits') filter.value = 'all'
  emit('add', c)
  nextTick(() => list.value?.scrollTo({ top: sort.value === 'newest' ? 0 : list.value.scrollHeight }))
}
watch(() => props.comments, () => (added.value = added.value.filter(a => !props.comments.some(c => c.id === a.id))))
</script>

<template>
  <section class="cpn flex h-99 w-full max-w-100 flex-col overflow-hidden rounded-2xl bg-default text-[13px] leading-5 shadow-xs ring ring-default" :aria-labelledby="`${uid}-title`">
    <header class="relative shrink-0 border-b border-default px-4 pt-3 pb-3">
      <div class="flex h-7 items-center">
        <h3 :id="`${uid}-title`" class="m-0 min-w-0 flex-1 truncate text-[15px] leading-6 font-medium text-highlighted">{{ title }}</h3>
        <button
          v-if="onClose"
          type="button"
          class="-mr-1 grid size-7 cursor-pointer place-items-center rounded-md text-muted outline-none hover:bg-elevated hover:text-highlighted focus-visible:ring-2 focus-visible:ring-primary"
          aria-label="Close comments"
          @click="onClose"
        >
          <UIcon name="i-lucide-x" class="size-4" />
        </button>
      </div>
      <div class="mt-3 flex items-center gap-2">
        <div role="tablist" :aria-label="`Filter ${title.toLowerCase()}`" class="flex min-w-0 items-center gap-2">
          <button
            v-for="(t, i) in tabs"
            :id="`${uid}-tab-${t.id}`"
            :key="t.id"
            type="button"
            role="tab"
            :aria-selected="filter === t.id"
            :aria-controls="`${uid}-panel`"
            :tabindex="filter === t.id ? 0 : -1"
            class="flex h-7 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium ring outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary"
            :class="filter === t.id ? 'bg-elevated text-highlighted ring-default' : 'text-muted ring-default hover:text-highlighted'"
            @click="filter = t.id"
            @keydown="onTabKey($event, i)"
          >
            {{ t.label }}
            <span v-if="t.count !== undefined" class="cpn-count grid h-4.5 min-w-4.5 place-items-center overflow-hidden rounded bg-elevated px-1 text-[11px] leading-4 font-medium text-muted tabular-nums" :class="!t.count && 'opacity-40'">
              <Transition name="cpn-roll" mode="out-in"><span :key="t.count">{{ t.count }}</span></Transition>
            </span>
          </button>
        </div>
        <div class="relative ml-auto">
          <button
            ref="sortBtn"
            type="button"
            class="-mr-1 grid size-7 cursor-pointer place-items-center rounded-md text-muted outline-none hover:bg-elevated hover:text-highlighted focus-visible:ring-2 focus-visible:ring-primary"
            :class="sortOpen && 'bg-elevated text-highlighted'"
            aria-haspopup="menu"
            :aria-expanded="sortOpen"
            :aria-label="`Sort: ${SORTS.find(s => s.id === sort)!.label}`"
            @click="sortOpen ? closeSort() : openSort()"
          >
            <UIcon name="i-lucide-list-filter" class="size-4" />
          </button>
          <Transition name="cpn-drop">
            <div
              v-if="sortOpen"
              ref="sortMenu"
              role="menu"
              aria-label="Sort comments"
              class="absolute top-full right-0 z-20 mt-1.5 w-40 rounded-xl bg-default p-1 shadow-lg ring ring-default"
              @keydown="onSortKey"
            >
              <div
                v-for="s in SORTS"
                :key="s.id"
                role="menuitemradio"
                :aria-checked="sort === s.id"
                tabindex="-1"
                class="flex h-7.5 cursor-pointer items-center justify-between rounded-md px-2.5 text-[13px] text-highlighted outline-none hover:bg-elevated focus:bg-elevated"
                @click="pickSort(s.id)"
                @keydown.enter.prevent="pickSort(s.id)"
                @keydown.space.prevent="pickSort(s.id)"
              >
                {{ s.label }}
                <UIcon v-if="sort === s.id" name="i-lucide-check" class="size-3.5 text-primary" />
              </div>
            </div>
          </Transition>
        </div>
      </div>
    </header>

    <div
      :id="`${uid}-panel`"
      ref="list"
      role="tabpanel"
      :aria-labelledby="`${uid}-tab-${filter}`"
      class="min-h-0 flex-1 overflow-y-auto overscroll-contain"
    >
      <ol class="m-0 list-none p-0" role="log" aria-live="polite" aria-relevant="additions">
        <li
          v-for="c in shown"
          :key="c.id"
          class="cpn-item group relative border-b border-default px-4 pt-3.5 pb-3.5 last:border-b-0"
          :class="[fresh === c.id && 'cpn-fresh', isResolved(c) && 'cpn-resolved']"
        >
          <div class="flex h-5 items-center gap-2">
            <span class="grid size-5 shrink-0 place-items-center overflow-hidden rounded-full text-[8px] font-semibold text-neutral-700" :style="{ background: c.author.avatar ? undefined : tint(c.author.name) }" aria-hidden="true">
              <img v-if="c.author.avatar" :src="c.author.avatar" alt="" class="size-full object-cover">
              <template v-else>{{ initials(c.author.name) }}</template>
            </span>
            <span class="cpn-dim min-w-0 truncate font-medium text-highlighted">{{ c.author.name }}</span>
            <time :datetime="now === null ? undefined : iso(c)" class="cpn-dim ml-auto shrink-0 text-xs text-dimmed">{{ age(c) }}</time>
            <button
              type="button"
              class="-mr-1.5 grid size-6 shrink-0 cursor-pointer place-items-center rounded-md outline-none transition-opacity hover:bg-elevated focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-primary"
              :class="isResolved(c) ? 'text-success opacity-100' : 'text-muted opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'"
              :aria-pressed="isResolved(c)"
              :aria-label="`Resolve comment by ${c.author.name}`"
              :title="isResolved(c) ? 'Reopen' : 'Resolve'"
              @click="toggleResolve(c)"
            >
              <UIcon :name="isResolved(c) ? 'i-lucide-circle-check-big' : 'i-lucide-circle-check'" class="size-4" />
            </button>
          </div>
          <p class="cpn-dim m-0 mt-1.5 pr-1.5 pl-7 leading-5 text-default">
            <template v-if="isEditComment(c)">
              <span class="font-medium text-dimmed">/Edit</span> {{ c.text.trim().replace(/^\/edit\b\s*/i, '') }}
            </template>
            <template v-else>{{ c.text }}</template>
          </p>
          <div v-if="isEditComment(c) && !isResolved(c)" class="mt-2.5 flex h-7 items-center gap-3 pl-7">
            <Transition name="cpn-swap" mode="out-in">
              <button
                v-if="(editState[c.id] ?? 'idle') !== 'applied'"
                key="run"
                type="button"
                class="flex h-7 cursor-pointer items-center gap-1.5 rounded-lg bg-default px-2.5 text-[13px] font-medium text-highlighted shadow-xs ring ring-default outline-none hover:bg-elevated/60 focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-default disabled:text-muted"
                :disabled="editState[c.id] === 'running'"
                :aria-busy="editState[c.id] === 'running' || undefined"
                @click="runEdit(c)"
              >
                <UIcon v-if="editState[c.id] === 'running'" name="i-lucide-loader-circle" class="size-3.5 animate-spin" />
                <svg v-else class="size-3 text-muted" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.8v8.4c0 .5.5.8.9.5l6.4-4.2a.6.6 0 0 0 0-1L3.9 1.3c-.4-.3-.9 0-.9.5Z" fill="currentColor" /></svg>
                {{ editState[c.id] === 'running' ? 'Running…' : 'Run edit' }}
              </button>
              <span v-else key="done" class="flex items-center gap-3">
                <span class="flex items-center gap-1.5 text-[13px] font-medium text-success">
                  <UIcon name="i-lucide-circle-check" class="size-4" />Edit applied
                </span>
                <button type="button" class="cursor-pointer rounded px-1 text-[13px] text-muted outline-none hover:text-highlighted focus-visible:ring-2 focus-visible:ring-primary" @click="undo(c)">Undo</button>
              </span>
            </Transition>
          </div>
        </li>
      </ol>
      <p v-if="!shown.length" class="m-0 px-4 py-10 text-center text-[13px] text-dimmed">
        {{ filter === 'edits' ? 'No edits' : filter === 'questions' ? 'No questions' : 'No comments yet' }}
      </p>
    </div>

    <form class="flex h-13 shrink-0 items-center gap-2.5 border-t border-default pr-2.5 pl-4" @submit.prevent="send">
      <span class="grid size-5 shrink-0 place-items-center overflow-hidden rounded-full text-[8px] font-semibold text-neutral-700" :style="{ background: currentUser.avatar ? undefined : tint(currentUser.name) }" aria-hidden="true">
        <img v-if="currentUser.avatar" :src="currentUser.avatar" alt="" class="size-full object-cover">
        <template v-else>{{ initials(currentUser.name) }}</template>
      </span>
      <input
        v-model="draft"
        type="text"
        class="cpn-input h-full min-w-0 flex-1 bg-transparent text-[13px] text-highlighted outline-none placeholder:text-dimmed"
        placeholder="Add a comment or /edit…"
        aria-label="Add a comment or /edit"
      >
      <button
        type="submit"
        class="grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-default"
        :class="draft.trim() ? 'bg-inverted text-inverted' : 'bg-neutral-400 text-white dark:bg-neutral-600 dark:text-neutral-900'"
        :disabled="!draft.trim()"
        aria-label="Send comment"
      >
        <UIcon name="i-lucide-arrow-up" class="size-4" />
      </button>
    </form>
  </section>
</template>

<style>
.cpn-resolved .cpn-dim { opacity: 0.5; }
.cpn-dim { transition: opacity 200ms ease; }
.cpn-fresh { animation: cpn-in 320ms cubic-bezier(0.22, 1, 0.36, 1) both; }
.cpn-drop-enter-active { transition: opacity 140ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1); }
.cpn-drop-leave-active { transition: opacity 100ms ease; }
.cpn-drop-enter-from { opacity: 0; transform: translateY(-4px) scale(0.98); }
.cpn-drop-leave-to { opacity: 0; }
.cpn-swap-enter-active, .cpn-swap-leave-active { transition: opacity 180ms ease; }
.cpn-swap-enter-from, .cpn-swap-leave-to { opacity: 0; }
.cpn-roll-enter-active, .cpn-roll-leave-active { transition: transform 160ms ease, opacity 160ms ease; }
.cpn-roll-enter-from { transform: translateY(60%); opacity: 0; }
.cpn-roll-leave-to { transform: translateY(-60%); opacity: 0; }
@keyframes cpn-in { from { opacity: 0; transform: translateY(-4px); } }
@media (pointer: coarse) { .cpn-input { font-size: 16px; } }
@media (prefers-reduced-motion: reduce) {
  .cpn *, .cpn-drop-enter-active, .cpn-drop-leave-active, .cpn-swap-enter-active, .cpn-swap-leave-active { animation: none !important; transition: none !important; }
}
</style>
