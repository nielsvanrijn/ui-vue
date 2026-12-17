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
  /** Px; a shorter list shrinks the panel */
  maxListHeight?: number
}

const props = withDefaults(defineProps<CommentsPanelProps>(), { title: 'Comments', maxListHeight: 260 })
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

// The list eases to its content height, up to maxListHeight
const list = ref<HTMLElement>()
const listBody = ref<HTMLElement>()
const contentH = ref<number | null>(null)
const listH = computed(() => (contentH.value === null ? undefined : `${Math.min(contentH.value, props.maxListHeight)}px`))
let sizer: ResizeObserver | undefined
onMounted(() => {
  if (!listBody.value) return
  sizer = new ResizeObserver(() => (contentH.value = listBody.value?.offsetHeight ?? null))
  sizer.observe(listBody.value)
})
onBeforeUnmount(() => sizer?.disconnect())

// Composer
const draft = ref('')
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
  <section class="cpn flex w-full max-w-100 flex-col overflow-hidden rounded-[10px] text-[13px] leading-5" :aria-labelledby="`${uid}-title`">
    <header class="flex h-10 shrink-0 items-center pt-3 pr-3 pl-4">
      <h3 :id="`${uid}-title`" class="cpn-strong m-0 min-w-0 flex-1 truncate text-[15px] leading-6 font-medium">{{ title }}</h3>
      <button v-if="onClose" type="button" class="cpn-icon-btn size-7" aria-label="Close comments" @click="onClose">
        <UIcon name="i-lucide-x" class="size-3.5" />
      </button>
    </header>
    <div class="cpn-line-b flex shrink-0 items-center gap-2 pt-2.5 pr-3 pb-3 pl-4">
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
          class="cpn-tab flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary"
          @click="filter = t.id"
          @keydown="onTabKey($event, i)"
        >
          {{ t.label }}
          <span v-if="t.count !== undefined" :key="t.count" class="cpn-count -mr-1 grid h-4 min-w-4 place-items-center rounded-[5px] px-1 text-[11px] leading-4 font-medium tabular-nums" :class="!t.count && 'opacity-40'">{{ t.count }}</span>
        </button>
      </div>
      <div class="relative ml-auto">
        <button
          ref="sortBtn"
          type="button"
          class="cpn-icon-btn size-7"
          :class="sortOpen && 'cpn-open'"
          aria-haspopup="menu"
          :aria-expanded="sortOpen"
          :aria-label="`Sort: ${SORTS.find(s => s.id === sort)!.label}`"
          @click="sortOpen ? closeSort() : openSort()"
        >
          <UIcon name="i-lucide-list-filter" class="size-[13px]" />
        </button>
        <Transition name="cpn-drop">
          <div
            v-if="sortOpen"
            ref="sortMenu"
            role="menu"
            aria-label="Sort comments"
            class="cpn-menu absolute top-full right-0 z-20 mt-1.5 flex w-40 flex-col gap-0.5 rounded-[10px] p-1"
            @keydown="onSortKey"
          >
            <div
              v-for="s in SORTS"
              :key="s.id"
              role="menuitemradio"
              :aria-checked="sort === s.id"
              tabindex="-1"
              class="cpn-item-menu flex h-7 cursor-pointer items-center justify-between rounded-md pr-2 pl-2.5 text-[13px] outline-none"
              @click="pickSort(s.id)"
              @keydown.enter.prevent="pickSort(s.id)"
              @keydown.space.prevent="pickSort(s.id)"
            >
              {{ s.label }}
              <UIcon v-if="sort === s.id" name="i-lucide-check" class="cpn-accent size-3.5" />
            </div>
          </div>
        </Transition>
      </div>
    </div>

    <div
      :id="`${uid}-panel`"
      ref="list"
      role="tabpanel"
      :aria-labelledby="`${uid}-tab-${filter}`"
      class="cpn-list min-h-0 shrink overflow-y-auto overscroll-contain"
      :style="{ height: listH, maxHeight: `${maxListHeight}px` }"
    >
      <div ref="listBody">
        <ol class="m-0 list-none p-0" role="log" aria-live="polite" aria-relevant="additions">
          <li
            v-for="c in shown"
            :key="c.id"
            class="cpn-item group relative px-4 pt-3 pb-3.5"
            :class="[fresh === c.id && 'cpn-fresh', isResolved(c) && 'cpn-resolved']"
          >
            <div class="flex h-5 items-center gap-2">
              <span class="cpn-avatar grid size-5 shrink-0 place-items-center overflow-hidden rounded-full text-[8px] font-semibold text-neutral-700" :style="{ background: c.author.avatar ? undefined : tint(c.author.name) }" aria-hidden="true">
                <img v-if="c.author.avatar" :src="c.author.avatar" alt="" class="size-full object-cover">
                <template v-else>{{ initials(c.author.name) }}</template>
              </span>
              <span class="cpn-strong min-w-0 truncate font-medium">{{ c.author.name }}</span>
              <time :datetime="now === null ? undefined : iso(c)" class="cpn-faint ml-auto shrink-0 text-xs tabular-nums">{{ age(c) }}</time>
              <button
                type="button"
                class="cpn-icon-btn cpn-resolve -mr-1 size-6 shrink-0"
                :aria-pressed="isResolved(c)"
                :aria-label="`Resolve comment by ${c.author.name}`"
                :title="isResolved(c) ? 'Reopen' : 'Resolve'"
                @click="toggleResolve(c)"
              >
                <UIcon name="i-lucide-circle-check" class="size-3.5" />
              </button>
            </div>
            <p class="cpn-text m-0 mt-1.5 pl-7 leading-5">
              <template v-if="isEditComment(c)">
                <span class="cpn-cmd font-medium">/Edit</span> {{ c.text.trim().replace(/^\/edit\b\s*/i, '') }}
              </template>
              <template v-else>{{ c.text }}</template>
            </p>
            <div v-if="isEditComment(c) && !isResolved(c)" class="mt-2.5 flex h-7 items-center gap-2.5 pl-7">
              <button
                v-if="(editState[c.id] ?? 'idle') !== 'applied'"
                type="button"
                class="cpn-run flex h-7 cursor-pointer items-center gap-1.5 rounded-md pr-2.5 pl-2 text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-progress"
                :disabled="editState[c.id] === 'running'"
                :aria-busy="editState[c.id] === 'running' || undefined"
                @click="runEdit(c)"
              >
                <span v-if="editState[c.id] === 'running'" class="grid size-4 shrink-0 place-items-center" aria-hidden="true"><span class="cpn-spin size-3 rounded-full border-[1.5px]" /></span>
                <svg v-else class="cpn-muted size-4 shrink-0" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 4.3Q5 2.9 6.2 3.6L12.1 7.2Q13.3 8 12.1 8.8L6.2 12.4Q5 13.1 5 11.7Z" fill="currentColor" /></svg>
                <span v-if="editState[c.id] === 'running'" class="cpn-sweep relative" data-text="Running…">Running…</span>
              <template v-else>Run edit</template>
              </button>
              <template v-else>
                <span class="cpn-applied flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-2 text-[13px] font-medium">
                  <span class="grid size-4 place-items-center" aria-hidden="true">
                    <span class="grid size-[13px] place-items-center rounded-full bg-current"><UIcon name="i-lucide-check" class="cpn-on-ok size-2.5" /></span>
                  </span>
                  Edit applied
                </span>
                <button type="button" class="cpn-undo h-7 cursor-pointer rounded-md px-1 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-primary" @click="undo(c)">Undo</button>
              </template>
            </div>
          </li>
        </ol>
        <p v-if="!shown.length" class="cpn-faint m-0 px-4 py-10 text-center text-[13px]">
          {{ filter === 'edits' ? 'No edits' : filter === 'questions' ? 'No questions' : 'No comments yet' }}
        </p>
      </div>
    </div>

    <form class="cpn-line-t flex shrink-0 items-center gap-2 py-2 pr-2 pl-4" @submit.prevent="send">
      <span class="cpn-avatar grid size-5 shrink-0 place-items-center overflow-hidden rounded-full text-[8px] font-semibold text-neutral-700" :style="{ background: currentUser.avatar ? undefined : tint(currentUser.name) }" aria-hidden="true">
        <img v-if="currentUser.avatar" :src="currentUser.avatar" alt="" class="size-full object-cover">
        <template v-else>{{ initials(currentUser.name) }}</template>
      </span>
      <input
        v-model="draft"
        type="text"
        class="cpn-input cpn-strong h-7 min-w-0 flex-1 bg-transparent text-[13px] outline-none"
        placeholder="Add a comment or /edit…"
        aria-label="Add a comment or /edit"
      >
      <button
        type="submit"
        class="cpn-send grid size-7 shrink-0 cursor-pointer place-items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-default disabled:opacity-30"
        :disabled="!draft.trim()"
        aria-label="Send comment"
      >
        <UIcon name="i-lucide-arrow-up" class="size-4" />
      </button>
    </form>
  </section>
</template>

<style>
/* The original uses its own alpha greys, not the zinc scale */
.cpn {
  --cpn-bg: #fff; --cpn-raised: #fafafa; --cpn-menu: #fff;
  --cpn-strong: #000; --cpn-text: rgb(0 0 0 / 0.88); --cpn-tab: rgb(0 0 0 / 0.61); --cpn-muted: rgb(0 0 0 / 0.447);
  --cpn-cmd: rgb(0 0 0 / 0.45); --cpn-faint: rgb(0 0 0 / 0.27); --cpn-line: rgb(0 0 0 / 0.06); --cpn-fill: rgb(0 0 0 / 0.06);
  --cpn-hover: rgb(0 0 0 / 0.03); --cpn-avatar: rgb(0 0 0 / 0.1); --cpn-track: rgb(0 0 0 / 0.1);
  --cpn-ok: rgb(30 138 79); --cpn-ok-bg: rgb(95 200 138 / 0.08); --cpn-accent: rgb(0 96 226 / 0.765);
  --cpn-send: rgb(0 0 0 / 0.88); --cpn-on-send: #fcfcfc; --cpn-shine: rgb(255 255 255 / 0.82);
  --cpn-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --cpn-menu-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.16), 0 1px 2px rgb(0 0 0 / 0.05);
  background: var(--cpn-bg); color: var(--cpn-text); box-shadow: var(--cpn-shadow);
}
.dark .cpn {
  --cpn-bg: #1c1c1e; --cpn-raised: #232326; --cpn-menu: #232326;
  --cpn-strong: #fff; --cpn-text: rgb(255 255 255 / 0.9); --cpn-tab: rgb(255 255 255 / 0.62); --cpn-muted: rgb(255 255 255 / 0.5);
  --cpn-cmd: rgb(255 255 255 / 0.46); --cpn-faint: rgb(255 255 255 / 0.3); --cpn-line: rgb(255 255 255 / 0.08); --cpn-fill: rgb(255 255 255 / 0.08);
  --cpn-hover: rgb(255 255 255 / 0.04); --cpn-avatar: rgb(255 255 255 / 0.14); --cpn-track: rgb(255 255 255 / 0.14);
  --cpn-ok: rgb(95 200 138); --cpn-ok-bg: rgb(125 207 159 / 0.14); --cpn-accent: rgb(79 176 254);
  --cpn-send: rgb(255 255 255 / 0.9); --cpn-on-send: #1c1c1e; --cpn-shine: #fff;
  --cpn-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --cpn-menu-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6);
}
.cpn-strong { color: var(--cpn-strong); }
.cpn-text { color: var(--cpn-text); }
.cpn-muted { color: var(--cpn-muted); }
.cpn-cmd { color: var(--cpn-cmd); }
.cpn-faint { color: var(--cpn-faint); }
.cpn-accent { color: var(--cpn-accent); }
.cpn-on-ok { color: var(--cpn-bg); }
.cpn-line-b { border-bottom: 1px solid var(--cpn-line); }
.cpn-line-t { border-top: 1px solid var(--cpn-line); }
.cpn-item + .cpn-item { border-top: 1px solid var(--cpn-line); }
.cpn-avatar { box-shadow: 0 0 0 0.5px var(--cpn-avatar); }

.cpn-icon-btn {
  display: grid; place-items: center; border-radius: 6px; color: var(--cpn-muted); cursor: pointer; outline: none;
  transition: opacity 120ms, background-color 120ms, color 120ms;
}
.cpn-icon-btn:hover, .cpn-icon-btn.cpn-open { background: var(--cpn-hover); color: var(--cpn-text); }
.cpn-icon-btn:focus-visible { box-shadow: 0 0 0 2px var(--ui-primary); }
.cpn-resolve { opacity: 0; }
.cpn-item:hover .cpn-resolve, .cpn-item:focus-within .cpn-resolve, .cpn-resolved .cpn-resolve { opacity: 1; }
.cpn-resolved .cpn-resolve { color: var(--cpn-ok); background: var(--cpn-ok-bg); }

.cpn-tab { color: var(--cpn-tab); box-shadow: inset 0 0 0 0.5px var(--cpn-line); transition: background-color 90ms, color 90ms; }
.cpn-tab:hover { background: var(--cpn-hover); }
.cpn-tab[aria-selected="true"] { color: var(--cpn-text); background: var(--cpn-fill); }
.cpn-count { background: var(--cpn-fill); animation: cpn-pop 180ms cubic-bezier(0.22, 1, 0.36, 1); }
.cpn-tab[aria-selected="true"] .cpn-count { background: var(--cpn-bg); box-shadow: 0 0 0 0.5px var(--cpn-line); }

.cpn-menu { background: var(--cpn-menu); color: var(--cpn-text); box-shadow: var(--cpn-menu-shadow); }
.cpn-item-menu { transition: background-color 90ms; }
.cpn-item-menu:hover, .cpn-item-menu:focus-visible { background: var(--cpn-fill); }

.cpn-list { transition: height 380ms cubic-bezier(0.22, 1, 0.36, 1); }
.cpn-item { transition: opacity 220ms; }
.cpn-resolved { opacity: 0.5; }
.cpn-resolved p { text-decoration: line-through; text-decoration-color: var(--cpn-faint); }
.cpn-run { color: var(--cpn-strong); background: var(--cpn-bg); box-shadow: var(--cpn-shadow); transition: background-color 120ms, color 120ms; }
.cpn-run:hover:not(:disabled) { background: var(--cpn-raised); }
.cpn-run:disabled { color: var(--cpn-cmd); }
.cpn-sweep::after {
  content: attr(data-text) / ""; position: absolute; inset: 0; color: transparent;
  background: linear-gradient(90deg, transparent 38%, var(--cpn-shine) 50%, transparent 62%) 100% 0 / 300% 100%;
  -webkit-background-clip: text; background-clip: text; animation: cpn-sweep 1.3s linear infinite;
}
.cpn-spin { border-color: var(--cpn-track); border-top-color: var(--cpn-accent); animation: cpn-spin 700ms linear infinite; }
.cpn-applied { color: var(--cpn-ok); background: var(--cpn-ok-bg); animation: cpn-in 300ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.cpn-undo { color: var(--cpn-cmd); transition: color 120ms, background-color 120ms; }
.cpn-undo:hover { color: var(--cpn-text); }

.cpn-input { caret-color: var(--cpn-accent); }
.cpn-input::placeholder { color: var(--cpn-faint); }
.cpn-send { background: var(--cpn-send); color: var(--cpn-on-send); transition: opacity 160ms, transform 160ms; }
.cpn-send:active:not(:disabled) { transform: scale(0.94); }

.cpn-fresh { animation: cpn-in 360ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.cpn-drop-enter-active { animation: cpn-drop 160ms cubic-bezier(0.22, 1, 0.36, 1); }
.cpn-drop-leave-active { transition: opacity 100ms ease; }
.cpn-drop-leave-to { opacity: 0; }
@keyframes cpn-in { from { opacity: 0; transform: translateY(3px); } }
@keyframes cpn-drop { from { opacity: 0; transform: translateY(-4px) scale(0.98); } }
@keyframes cpn-pop { from { opacity: 0; transform: scale(0.8); } }
@keyframes cpn-spin { to { transform: rotate(360deg); } }
@keyframes cpn-sweep { to { background-position: 0 0; } }
@media (pointer: coarse) { .cpn-input { font-size: 16px; } }
@media (prefers-reduced-motion: reduce) {
  .cpn *, .cpn-drop-enter-active, .cpn-drop-leave-active { animation: none !important; transition: none !important; }
}
</style>
