<script lang="ts">
import type { ShellGroup, ShellNavItem, ShellUser } from '../app-shell/shell'
import type { KanbanCard, KanbanColumn } from './data'

export const KANBAN_NAV: ShellNavItem[] = [
  { label: 'Inbox', icon: 'i-hugeicons-inbox', count: 3 },
  { label: 'Activity', icon: 'i-hugeicons-notification-03', count: 2 },
  { label: 'My issues', icon: 'i-hugeicons-user' },
  { label: 'Board', icon: 'i-hugeicons-layers-01' },
  { label: 'Projects', icon: 'i-hugeicons-cube' },
]

export const KANBAN_GROUPS: ShellGroup[] = [{
  label: 'Problems',
  items: [
    { label: 'Password reset emails failing', icon: 'i-hugeicons-mail-01' },
    { label: 'Payments failing for some users', icon: 'i-hugeicons-credit-card' },
    { label: 'Dashboard loads slowly', icon: 'i-hugeicons-bug-02' },
  ],
}]

export interface KanbanScreenProps {
  workspace?: string
  user?: ShellUser
  /** Left to right; tone picks the priority mark */
  columns?: KanbanColumn[]
  cards?: KanbanCard[]
  /** Gray cards or rows under the real column heads */
  loading?: boolean
  /** No issues yet */
  empty?: boolean
}
</script>

<script setup lang="ts">
import { computed, h, nextTick, onBeforeUnmount, onMounted, ref, watch, type CSSProperties } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import ShellToast from '../app-shell/ShellToast.vue'
import { initials } from '../app-shell/shell'
import Dialog from '../../feedback/dialog/Dialog.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Switch from '../../inputs/switch/Switch.vue'
import DropdownMenu from '../../navigation/dropdown-menu/DropdownMenu.vue'
import type { DropdownMenuItem } from '../../navigation/dropdown-menu/menu'
import { DEFAULT_CARDS, DEFAULT_COLUMNS, LABELS, PEOPLE, PROJECTS, STATUS_LABEL, toIssue } from './data'
import type { KanbanIssue, KanbanStatus, KanbanTone } from './data'

const props = withDefaults(defineProps<KanbanScreenProps>(), {
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
  columns: () => DEFAULT_COLUMNS,
  cards: () => DEFAULT_CARDS,
})
const emit = defineEmits<{ navigate: [label: string], create: [issue: KanbanIssue], open: [issue: KanbanIssue] }>()

const active = ref('Board')
const colLabel = (id: string) => props.columns.find(c => c.id === id)?.label ?? id
const toneOf = (id: string): KanbanTone => props.columns.find(c => c.id === id)?.tone ?? 'low'

// Working copy: the board edits it in place
const issues = ref<KanbanIssue[]>([])
watch(() => [props.cards, props.columns], () => {
  issues.value = props.cards.map((c, i) => toIssue(c, i, colLabel(c.column)))
}, { immediate: true })
const list = computed(() => (props.empty ? [] : issues.value))

const starred = ref(false)
const view = ref<'board' | 'list'>('board')
const scope = ref<'all' | 'open' | 'done'>('all')
const hidden = ref<string[]>([])
const sort = ref<'manual' | 'title' | 'comments'>('manual')

const isDone = (i: KanbanIssue) => toneOf(i.column) === 'done'
const counts = computed(() => ({ all: list.value.length, open: list.value.filter(i => !isDone(i)).length, done: list.value.filter(isDone).length }))
const visibleColumns = computed(() => props.columns.filter(c => !hidden.value.includes(c.id) && (scope.value === 'all' || (scope.value === 'done') === (c.tone === 'done'))))
function inColumn(id: string) {
  const l = list.value.filter(i => i.column === id)
  if (sort.value === 'title') return [...l].sort((a, b) => a.title.localeCompare(b.title))
  if (sort.value === 'comments') return [...l].sort((a, b) => (b.comments ?? 0) - (a.comments ?? 0))
  return l
}
const ordered = computed(() => visibleColumns.value.flatMap(c => inColumn(c.id)))

const Mark = (tone: KanbanTone) => () => h('svg', { class: 'kbn-mark', 'data-tone': tone, viewBox: '0 0 16 16', 'aria-hidden': 'true' }, tone === 'done'
  ? [h('path', { 'd': 'M3.5 8.5l3 3 6-7', 'fill': 'none', 'stroke': 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })]
  : BARS.map((b, bi) => h('rect', { 'x': b.x, 'y': b.y, 'width': 3, 'height': b.h, 'rx': 1, 'data-on': bi < ON[tone] || undefined })))
const filterItems = computed<DropdownMenuItem[]>(() => props.columns.map(c => ({
  label: c.label,
  logo: Mark(c.tone),
  type: 'checkbox' as const,
  checked: !hidden.value.includes(c.id),
  keepOpen: true,
  onSelect: () => { hidden.value = hidden.value.includes(c.id) ? hidden.value.filter(x => x !== c.id) : [...hidden.value, c.id] },
})))
const SORT_ICON = { manual: 'i-hugeicons-drag-drop-vertical', title: 'i-hugeicons-sorting-a-z-01', comments: 'i-hugeicons-message-circle-more' }
const sortItems = computed<DropdownMenuItem[]>(() => (['manual', 'title', 'comments'] as const).map(s => ({
  label: { manual: 'Manual', title: 'Title', comments: 'Most comments' }[s],
  icon: SORT_ICON[s],
  checked: sort.value === s,
  onSelect: () => { sort.value = s },
})))

// Fills that slide under the picked scope and view; the button draws its own until measured
const bar = ref<HTMLElement>()
const scopeFill = ref<CSSProperties>()
const segFill = ref<CSSProperties>()
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
function placeFill(target: typeof scopeFill, sel: string, animate = true) {
  const el = bar.value?.querySelector<HTMLElement>(sel)
  if (!el) return (target.value = undefined)
  target.value = { width: `${el.offsetWidth}px`, transform: `translate(${el.offsetLeft}px, ${el.offsetTop}px)`, transition: animate && !reduced() ? undefined : 'none' }
}
const placeFills = (animate = true) => {
  placeFill(scopeFill, '.kbn-scopes [aria-selected="true"]', animate)
  placeFill(segFill, '.kbn-seg [aria-checked="true"]', animate)
}

// Drag and drop: the card fades in place, a line shows where it lands
const dragId = ref<string | null>(null)
const drop = ref<{ column: string, index: number } | null>(null)
function onDragStart(e: DragEvent, id: string) {
  dragId.value = id
  e.dataTransfer?.setData('text/plain', id)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}
function onDragOver(e: DragEvent, column: string) {
  if (!dragId.value) return
  e.preventDefault()
  const cards = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[data-card]')].filter(el => el.dataset.card !== dragId.value)
  const index = cards.findIndex(el => e.clientY < el.getBoundingClientRect().top + el.offsetHeight / 2)
  drop.value = { column, index: index < 0 ? cards.length : index }
}
function onDrop(e: DragEvent) {
  e.preventDefault()
  const id = dragId.value
  const target = drop.value
  dragId.value = null
  drop.value = null
  if (!id || !target) return
  const moving = issues.value.find(i => i.id === id)
  if (!moving) return
  const rest = issues.value.filter(i => i.id !== id)
  const inTarget = rest.filter(i => i.column === target.column)
  const before = inTarget[target.index]
  if (moving.column !== target.column) {
    moving.activity.push({ who: props.user.name, text: `moved it to ${colLabel(target.column).toLowerCase()}`, when: 'just now' })
    moving.column = target.column
    if (toneOf(target.column) === 'done') moving.status = 'fixed'
    say(`Moved to ${colLabel(target.column)}`)
  }
  const at = before ? rest.indexOf(before) : rest.length
  rest.splice(at, 0, moving)
  issues.value = rest
  sort.value = 'manual'
}
function onDragEnd() {
  dragId.value = null
  drop.value = null
}
const lineAt = (column: string, i: number) => drop.value?.column === column && drop.value.index === i

// The open issue
const openId = ref<string | null>(null)
const issue = computed(() => issues.value.find(i => i.id === openId.value))
const issueIndex = computed(() => (issue.value ? ordered.value.indexOf(issue.value) : -1))
function open(id: string) {
  openId.value = id
  const i = issues.value.find(x => x.id === id)
  if (i) emit('open', i)
}
function step(n: number) {
  const next = ordered.value[issueIndex.value + n]
  if (next) openId.value = next.id
}
let lastCard: string | null = null
watch(openId, (id, old) => {
  if (old) lastCard = old
  if (!id && lastCard) nextTick(() => document.querySelector<HTMLElement>(`[data-card="${lastCard}"]`)?.focus())
})
function onEsc(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !openId.value || e.defaultPrevented) return
  const t = e.target instanceof Element ? e.target : null
  if (t?.closest('input, textarea, [role="menu"], [role="dialog"]') || document.querySelector('[role="menu"], [role="dialog"]')) return
  e.preventDefault()
  openId.value = null
}
watch([scope, view, () => counts.value[scope.value]], () => nextTick(() => placeFills()))
// The toolbar comes back with the board: place the fills there without sliding
watch([openId, () => props.loading, () => props.empty], () => nextTick(() => placeFills(false)))
// Narrow layouts move and resize the buttons under the fills
let resize: ResizeObserver | undefined
onMounted(() => {
  window.addEventListener('keydown', onEsc, true)
  placeFills(false)
  resize = new ResizeObserver(() => placeFills(false))
  if (bar.value) resize.observe(bar.value)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onEsc, true)
  resize?.disconnect()
})
function onCardKey(e: KeyboardEvent, id: string) {
  if (e.key === 'Enter') {
    e.preventDefault()
    open(id)
  }
}
function log(text: string) {
  issue.value?.activity.push({ who: props.user.name, text, when: 'just now' })
}
function setStatus(s: KanbanStatus) {
  if (!issue.value || issue.value.status === s) return
  issue.value.status = s
  log(`set the status to ${STATUS_LABEL[s].toLowerCase()}`)
}
function setColumn(id: string) {
  if (!issue.value || issue.value.column === id) return
  issue.value.column = id
  log(`set the priority to ${colLabel(id).toLowerCase()}`)
}
function setAssignee(p: string) {
  if (!issue.value || issue.value.assignee === p) return
  issue.value.assignee = p
  log(`assigned it to ${p}`)
}
function toggleLabel(l: string) {
  if (!issue.value) return
  const on = issue.value.labels.includes(l)
  issue.value.labels = on ? issue.value.labels.filter(x => x !== l) : [...issue.value.labels, l]
  log(`${on ? 'removed' : 'added'} the label ${l}`)
}
function setProject(p: string) {
  if (!issue.value || issue.value.project === p) return
  issue.value.project = p
  log(`moved it to ${p}`)
}
const statusItems = computed(() => [(Object.keys(STATUS_LABEL) as KanbanStatus[]).map(s => ({ label: STATUS_LABEL[s], type: 'checkbox' as const, checked: issue.value?.status === s, onSelect: () => setStatus(s) }))])
const priorityItems = computed(() => [props.columns.map(c => ({ label: c.label, type: 'checkbox' as const, checked: issue.value?.column === c.id, onSelect: () => setColumn(c.id) }))])
const assigneeItems = computed(() => [PEOPLE.map(p => ({ label: p, type: 'checkbox' as const, checked: issue.value?.assignee === p, onSelect: () => setAssignee(p) }))])
const labelItems = computed(() => [LABELS.map(l => ({ label: l, type: 'checkbox' as const, checked: !!issue.value?.labels.includes(l), onSelect: (e: Event) => { e.preventDefault(); toggleLabel(l) } }))])
const projectItems = computed(() => [PROJECTS.map(p => ({ label: p, type: 'checkbox' as const, checked: issue.value?.project === p, onSelect: () => setProject(p) }))])

const comment = ref('')
function send() {
  const t = comment.value.trim()
  if (!t || !issue.value) return
  issue.value.activity.push({ who: props.user.name, text: t, when: 'just now', comment: true })
  issue.value.comments = (issue.value.comments ?? 0) + 1
  comment.value = ''
}
const newSub = ref('')
const addingSub = ref(false)
function addSub() {
  const t = newSub.value.trim()
  if (t && issue.value) issue.value.subs.push({ title: t, done: false })
  newSub.value = ''
  addingSub.value = false
}
const toast = ref<{ id: number, text: string }>()
let toastTimer: ReturnType<typeof setTimeout> | undefined
function say(text: string) {
  toast.value = { id: (toast.value?.id ?? 0) + 1, text }
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = undefined), 2200)
}
onBeforeUnmount(() => clearTimeout(toastTimer))
function copyLink() {
  if (!issue.value) return
  navigator.clipboard?.writeText(`#${issue.value.number}`).catch(() => {})
  say('Link copied')
}

// The New issue window
const creating = ref(false)
const another = ref(false)
const draft = ref({ title: '', description: '', column: 'low', status: 'progress' as KanbanStatus })
function startNew(column?: string) {
  draft.value = { title: '', description: '', column: column ?? visibleColumns.value[0]?.id ?? props.columns[0]?.id ?? 'low', status: 'progress' }
  creating.value = true
}
function create() {
  const title = draft.value.title.trim()
  if (!title) return
  const n = issues.value.reduce((m, i) => Math.max(m, i.number), 100) + 1
  const made: KanbanIssue = {
    id: `n${n}`,
    number: n,
    column: draft.value.column,
    title,
    description: draft.value.description.trim() || undefined,
    status: draft.value.status,
    comments: 0,
    attachments: 0,
    labels: [],
    subs: [],
    activity: [{ who: props.user.name, text: 'created the issue', when: 'just now' }],
  }
  issues.value = [...issues.value, made]
  emit('create', made)
  say(`#${n} created`)
  if (another.value) draft.value = { ...draft.value, title: '', description: '' }
  else creating.value = false
}
function onCreateKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    create()
  }
}
const draftStatusItems = computed(() => [(Object.keys(STATUS_LABEL) as KanbanStatus[]).map(s => ({ label: STATUS_LABEL[s], type: 'checkbox' as const, checked: draft.value.status === s, onSelect: () => { draft.value.status = s } }))])
const draftPriorityItems = computed(() => [props.columns.map(c => ({ label: c.label, type: 'checkbox' as const, checked: draft.value.column === c.id, onSelect: () => { draft.value.column = c.id } }))])

const BARS = [{ x: 2.5, y: 10, h: 3.5 }, { x: 6.5, y: 7, h: 6.5 }, { x: 10.5, y: 4, h: 9.5 }]
const ON: Record<KanbanTone, number> = { low: 1, medium: 2, high: 3, done: 0 }
const SK = [[3, 2, 3, 2], [118, 98, 118]]
</script>

<template>
  <div class="as-vars relative h-full w-full">
    <AppShell
      :active="active"
      :workspace="workspace"
      :user="user"
      :nav="KANBAN_NAV"
      :groups="KANBAN_GROUPS"
      @navigate="active = $event; emit('navigate', $event)"
    >
      <template #overlay>
        <ShellToast v-if="toast" :key="toast.id">{{ toast.text }}</ShellToast>
      </template>
      <div ref="bar" class="kbn">
        <!-- An open issue takes the page -->
        <template v-if="issue">
          <header class="kbn-bar">
            <span class="kbn-path">
              <span>Inbox</span><i>/</i><button type="button" class="kbn-crumb" @click="openId = null">Overview</button><i>/</i>
              <b><span class="kbn-num">#{{ issue.number }}</span> {{ issue.title }}</b>
              <button type="button" class="as-icon-btn kbn-star" :aria-pressed="starred" aria-label="Add to favorites" @click="starred = !starred">
                <UIcon :name="starred ? 'i-hugeicons-star' : 'i-hugeicons-star'" class="size-[15px]" />
              </button>
            </span>
            <span class="kbn-tools">
              <span class="kbn-pos">{{ issueIndex + 1 }} / {{ ordered.length }}</span>
              <button type="button" class="as-icon-btn" aria-label="Previous issue" :disabled="issueIndex <= 0" @click="step(-1)"><UIcon name="i-hugeicons-arrow-up-01" class="size-4" /></button>
              <button type="button" class="as-icon-btn" aria-label="Next issue" :disabled="issueIndex >= ordered.length - 1" @click="step(1)"><UIcon name="i-hugeicons-arrow-down-01" class="size-4" /></button>
              <button type="button" class="as-icon-btn" aria-label="Close issue" @click="openId = null"><UIcon name="i-hugeicons-multiplication-sign" class="size-4" /></button>
            </span>
          </header>
          <div class="kbn-issue">
            <div class="kbn-main">
              <input v-model="issue.title" class="kbn-title" aria-label="Title" dir="auto">
              <textarea v-model="issue.description" class="kbn-desc" aria-label="Description" placeholder="Add a description…" rows="2" dir="auto" />
              <div class="kbn-acts">
                <button type="button" class="kbn-ghost"><UIcon name="i-hugeicons-attachment" class="size-3.5" />Attach</button>
                <button type="button" class="kbn-ghost" @click="copyLink"><UIcon name="i-hugeicons-link-01" class="size-3.5" />Copy link</button>
              </div>
              <section class="kbn-block" aria-labelledby="kbn-subs">
                <h2 id="kbn-subs">Sub-issues <span class="kbn-pill">{{ issue.subs.filter(s => s.done).length }}/{{ issue.subs.length }}</span></h2>
                <ul class="kbn-subs">
                  <li v-for="(s, i) in issue.subs" :key="i">
                    <button type="button" role="checkbox" :aria-checked="s.done" class="kbn-check" :aria-label="s.title" @click="s.done = !s.done">
                      <UIcon v-if="s.done" name="i-hugeicons-checkmark-circle-02" class="size-4" />
                    </button>
                    <span :class="s.done && 'kbn-done'">{{ s.title }}</span>
                  </li>
                  <li v-if="addingSub">
                    <span class="kbn-check" aria-hidden="true" />
                    <input v-model="newSub" class="kbn-subin" placeholder="Sub-issue title" aria-label="New sub-issue" autofocus @keydown.enter="addSub" @keydown.esc="addingSub = false" @blur="addSub">
                  </li>
                </ul>
                <button type="button" class="kbn-ghost kbn-add" @click="addingSub = true"><UIcon name="i-hugeicons-plus-sign" class="size-3.5" />Add sub-issue</button>
              </section>
              <section class="kbn-block" aria-labelledby="kbn-act">
                <h2 id="kbn-act">Activity <button type="button" class="kbn-unsub">Unsubscribe</button></h2>
                <ul class="kbn-activity" aria-live="polite">
                  <template v-for="(a, i) in issue.activity" :key="i">
                    <li v-if="a.comment" class="kbn-comment" :data-new="a.when === 'just now' || undefined">
                      <span class="kbn-who"><span class="kbn-av">{{ initials(a.who) }}</span><b>{{ a.who }}</b><span class="kbn-when">{{ a.when }}</span></span>
                      <p dir="auto">{{ a.text }}</p>
                    </li>
                    <li v-else class="kbn-event">
                      <span class="kbn-av">{{ initials(a.who) }}</span><span><b>{{ a.who }}</b> {{ a.text }} · {{ a.when }}</span>
                    </li>
                  </template>
                </ul>
                <div class="kbn-composer">
                  <textarea v-model="comment" placeholder="Leave a comment…" aria-label="Comment" rows="2" @keydown.enter.meta.prevent="send" @keydown.enter.ctrl.prevent="send" />
                  <span class="kbn-composer-bar">
                    <button type="button" class="as-icon-btn" aria-label="Attach a file"><UIcon name="i-hugeicons-attachment" class="size-3.5" /></button>
                    <button type="button" class="kbn-send" aria-label="Send comment" :disabled="!comment.trim()" @click="send"><UIcon name="i-hugeicons-arrow-up-02" class="size-3.5" /></button>
                  </span>
                </div>
              </section>
            </div>
            <aside class="kbn-details" aria-label="Details">
              <p class="kbn-details-cap">Details</p>
              <dl>
                <div>
                  <dt>Status</dt>
                  <dd>
                    <UDropdownMenu :items="statusItems" :content="{ align: 'end' }" :ui="{ content: 'as-vars' }">
                      <button type="button" class="kbn-prop">
                        <svg v-if="issue.status" class="kbn-status" :data-status="issue.status" viewBox="0 0 14 14" aria-hidden="true">
                          <template v-if="issue.status === 'attention'"><path d="M7 2.2 12.4 11.4H1.6Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" /></template>
                          <circle v-else-if="issue.status === 'fixed'" cx="7" cy="7" r="3.5" fill="currentColor" />
                          <template v-else><circle cx="7" cy="7" r="5.4" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3" /><path :d="issue.status === 'review' ? 'M7 3.4A3.6 3.6 0 0 1 7 10.6Z' : 'M7 3.4A3.6 3.6 0 0 1 10.6 7H7Z'" fill="currentColor" /></template>
                        </svg>
                        {{ issue.status ? STATUS_LABEL[issue.status] : 'None' }}
                      </button>
                    </UDropdownMenu>
                  </dd>
                </div>
                <div>
                  <dt>Priority</dt>
                  <dd>
                    <UDropdownMenu :items="priorityItems" :content="{ align: 'end' }" :ui="{ content: 'as-vars' }">
                      <button type="button" class="kbn-prop">
                        <svg class="kbn-mark" :data-tone="toneOf(issue.column)" viewBox="0 0 16 16" aria-hidden="true"><rect v-for="(b, bi) in BARS" :key="bi" :x="b.x" :y="b.y" width="3" :height="b.h" rx="1" :data-on="bi < ON[toneOf(issue.column)] || undefined" /></svg>
                        {{ colLabel(issue.column) }}
                      </button>
                    </UDropdownMenu>
                  </dd>
                </div>
                <div>
                  <dt>Assignee</dt>
                  <dd>
                    <UDropdownMenu :items="assigneeItems" :content="{ align: 'end' }" :ui="{ content: 'as-vars' }">
                      <button type="button" class="kbn-prop"><span v-if="issue.assignee" class="kbn-av">{{ initials(issue.assignee) }}</span>{{ issue.assignee ?? 'Nobody' }}</button>
                    </UDropdownMenu>
                  </dd>
                </div>
                <div>
                  <dt>Labels</dt>
                  <dd>
                    <span v-for="l in issue.labels" :key="l" class="kbn-label">{{ l }}</span>
                    <UDropdownMenu :items="labelItems" :content="{ align: 'end' }" :ui="{ content: 'as-vars' }">
                      <button type="button" class="as-icon-btn size-6!" aria-label="Edit labels"><UIcon name="i-hugeicons-plus-sign" class="size-3.5" /></button>
                    </UDropdownMenu>
                  </dd>
                </div>
                <div>
                  <dt>Project</dt>
                  <dd>
                    <UDropdownMenu :items="projectItems" :content="{ align: 'end' }" :ui="{ content: 'as-vars' }">
                      <button type="button" class="kbn-prop"><UIcon name="i-hugeicons-cube" class="size-3.5 text-(--as-muted)" />{{ issue.project ?? 'None' }}</button>
                    </UDropdownMenu>
                  </dd>
                </div>
              </dl>
              <p class="kbn-meta">#{{ issue.number }} · created 3 days ago</p>
            </aside>
          </div>
        </template>

        <template v-else>
          <header class="kbn-bar">
            <span class="kbn-path">
              <span>Inbox</span><i>/</i><b>Overview</b>
              <button type="button" class="as-icon-btn kbn-star" :aria-pressed="starred" aria-label="Add to favorites" @click="starred = !starred">
                <UIcon name="i-hugeicons-star" class="size-[15px]" />
              </button>
            </span>
            <span class="kbn-tools">
              <DropdownMenu click-focus="item" :items="filterItems" align="end" title="Show columns" :width="205">
                <template #trigger="{ open: o, triggerProps }">
                  <button type="button" class="kbn-tool" :data-state="o ? 'open' : undefined" v-bind="triggerProps"><UIcon name="i-hugeicons-filter" class="size-[15px]" />Filter</button>
                </template>
              </DropdownMenu>
              <DropdownMenu click-focus="item" :items="sortItems" align="end" title="Sort cards" :width="204">
                <template #trigger="{ open: o, triggerProps }">
                  <button type="button" class="kbn-tool" :data-state="o ? 'open' : undefined" v-bind="triggerProps"><UIcon name="i-hugeicons-sorting-a-z-01" class="size-[15px]" />Sort by<UIcon name="i-hugeicons-arrow-down-01" class="size-3.5" /></button>
                </template>
              </DropdownMenu>
              <span class="kbn-seg" role="radiogroup" aria-label="View">
                <span v-if="segFill" class="kbn-fill kbn-seg-fill" :style="segFill" aria-hidden="true" />
                <button v-for="v in (['board', 'list'] as const)" :key="v" type="button" role="radio" :aria-checked="view === v" :tabindex="view === v ? 0 : -1" @click="view = v" @keydown.left.right.prevent="view = view === 'board' ? 'list' : 'board'">
                  {{ v === 'board' ? 'Board' : 'List' }}
                </button>
              </span>
            </span>
          </header>
          <div class="kbn-toolbar">
            <span class="kbn-scopes" role="tablist" aria-label="Issues">
              <span v-if="scopeFill" class="kbn-fill kbn-scope-fill" :style="scopeFill" aria-hidden="true" />
              <button v-for="s in (['all', 'open', 'done'] as const)" :key="s" type="button" role="tab" :aria-selected="scope === s" :tabindex="scope === s ? 0 : -1" @click="scope = s">
                {{ { all: 'All tasks', open: 'Open', done: 'Completed' }[s] }}<span v-if="!loading && !empty">{{ counts[s] }}</span>
              </button>
            </span>
            <button type="button" class="kbn-new" @click="startNew()"><UIcon name="i-hugeicons-plus-sign" class="size-3.5" />New task</button>
          </div>

          <div v-if="empty" class="kbn-empty">
            <EmptyState bare icon="i-hugeicons-layers-01" title="No tasks yet" text="Issues you and your team open land here, sorted by priority.">
              <template #action>
                <button type="button" class="kbn-new" @click="startNew()"><UIcon name="i-hugeicons-plus-sign" class="size-3.5" />New task</button>
              </template>
            </EmptyState>
          </div>

          <div v-else-if="view === 'board'" class="kbn-board">
            <section
              v-for="(col, ci) in visibleColumns"
              :key="col.id"
              class="kbn-col"
              :aria-label="col.label"
              :data-over="drop?.column === col.id || undefined"
              :style="{ animationDelay: `${ci * 35}ms` }"
              @dragover="onDragOver($event, col.id)"
              @drop="onDrop"
            >
              <header class="kbn-col-head">
                <svg v-if="col.tone === 'done'" class="kbn-mark kbn-mark--done" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
                <svg v-else class="kbn-mark" :data-tone="col.tone" viewBox="0 0 16 16" aria-hidden="true"><rect v-for="(b, bi) in BARS" :key="bi" :x="b.x" :y="b.y" width="3" :height="b.h" rx="1" :data-on="bi < ON[col.tone] || undefined" /></svg>
                <span class="kbn-col-label" :title="col.label">{{ col.label }}</span>
                <span v-if="!loading" class="kbn-count">{{ inColumn(col.id).length }}</span>
              </header>
              <div class="kbn-cards">
                <template v-if="loading">
                  <div v-for="i in SK[0]![ci % 4]" :key="i" class="kbn-card kbn-card--sk" aria-hidden="true">
                    <Skeleton :width="150" :height="8" radius="4px" />
                    <Skeleton width="85%" :height="7" radius="4px" />
                    <Skeleton width="60%" :height="7" radius="4px" />
                    <Skeleton :width="90" :height="7" radius="4px" class="mt-2" />
                  </div>
                </template>
                <template v-else>
                  <template v-for="(card, i) in inColumn(col.id)" :key="card.id">
                    <span v-if="lineAt(col.id, i - (dragId && inColumn(col.id).findIndex(x => x.id === dragId) > -1 && inColumn(col.id).findIndex(x => x.id === dragId) < i ? 1 : 0)) && card.id !== dragId" class="kbn-line" aria-hidden="true" />
                    <article
                      class="kbn-card"
                      tabindex="0"
                      role="button"
                      :data-card="card.id"
                      :aria-label="card.title"
                      :data-dragging="dragId === card.id || undefined"
                      draggable="true"
                      :style="{ animationDelay: `${i * 35}ms` }"
                      @click="open(card.id)"
                      @keydown="onCardKey($event, card.id)"
                      @dragstart="onDragStart($event, card.id)"
                      @dragend="onDragEnd"
                    >
                      <b class="kbn-card-title">
                        <svg v-if="col.tone === 'done'" class="kbn-mark kbn-mark--muted" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
                        <svg v-else class="kbn-mark" :data-tone="col.tone" viewBox="0 0 16 16" aria-hidden="true"><rect v-for="(b, bi) in BARS" :key="bi" :x="b.x" :y="b.y" width="3" :height="b.h" rx="1" :data-on="bi < ON[col.tone] || undefined" /></svg>
                        <span :title="card.title" dir="auto">{{ card.title }}</span>
                      </b>
                      <p v-if="card.description" class="kbn-card-text" :title="card.description" dir="auto">{{ card.description }}</p>
                      <span class="kbn-card-foot">
                        <span v-if="card.status" class="kbn-state">
                          <svg class="kbn-status" :data-status="card.status" viewBox="0 0 14 14" aria-hidden="true">
                            <path v-if="card.status === 'attention'" d="M7 2.2 12.4 11.4H1.6Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" />
                            <circle v-else-if="card.status === 'fixed'" cx="7" cy="7" r="3.5" fill="currentColor" />
                            <template v-else><circle cx="7" cy="7" r="5.4" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3" /><path :d="card.status === 'review' ? 'M7 3.4A3.6 3.6 0 0 1 7 10.6Z' : 'M7 3.4A3.6 3.6 0 0 1 10.6 7H7Z'" fill="currentColor" /></template>
                          </svg>
                          <span>{{ STATUS_LABEL[card.status] }}</span>
                        </span>
                        <span class="kbn-counts">
                          <span v-if="card.comments" :title="`${card.comments} comments`"><UIcon name="i-hugeicons-message-circle-more" class="size-[13px]" />{{ card.comments }}</span>
                          <span v-if="card.attachments" :title="`${card.attachments} attachment${card.attachments === 1 ? '' : 's'}`"><UIcon name="i-hugeicons-attachment" class="size-[13px]" />{{ card.attachments }}</span>
                        </span>
                      </span>
                    </article>
                  </template>
                  <span v-if="drop?.column === col.id && drop.index >= inColumn(col.id).filter(x => x.id !== dragId).length" class="kbn-line" aria-hidden="true" />
                  <button type="button" class="kbn-col-add" :aria-label="`New task in ${col.label}`" @click="startNew(col.id)"><UIcon name="i-hugeicons-plus-sign" class="size-[15px]" /></button>
                </template>
              </div>
            </section>
          </div>

          <div v-else class="kbn-list">
            <section v-for="col in visibleColumns" :key="col.id" class="kbn-group" :aria-label="col.label">
              <header class="kbn-group-head">
                <svg v-if="col.tone === 'done'" class="kbn-mark kbn-mark--done" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
                <svg v-else class="kbn-mark" :data-tone="col.tone" viewBox="0 0 16 16" aria-hidden="true"><rect v-for="(b, bi) in BARS" :key="bi" :x="b.x" :y="b.y" width="3" :height="b.h" rx="1" :data-on="bi < ON[col.tone] || undefined" /></svg>
                <span>{{ col.label }}</span>
                <span v-if="!loading" class="kbn-count">{{ inColumn(col.id).length }}</span>
              </header>
              <template v-if="loading">
                <div v-for="i in 3" :key="i" class="kbn-row" aria-hidden="true">
                  <Skeleton :width="32" :height="7" radius="4px" /><Skeleton :width="160" :height="8" radius="4px" /><Skeleton :width="280" :height="7" radius="4px" />
                </div>
              </template>
              <div
                v-for="(card, ri) in inColumn(col.id)"
                v-else
                :key="card.id"
                class="kbn-row"
                :style="{ animationDelay: `${ri * 35}ms` }"
                tabindex="0"
                role="button"
                :data-card="card.id"
                @click="open(card.id)"
                @keydown="onCardKey($event, card.id)"
              >
                <span class="kbn-row-id">#{{ card.number }}</span>
                <b class="kbn-row-title" :title="card.title" dir="auto">{{ card.title }}</b>
                <span class="kbn-row-text" :title="card.description">{{ card.description }}</span>
                <span class="kbn-row-end">
                  <span v-if="card.status" class="kbn-state">
                    <svg class="kbn-status" :data-status="card.status" viewBox="0 0 14 14" aria-hidden="true">
                      <path v-if="card.status === 'attention'" d="M7 2.2 12.4 11.4H1.6Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" />
                      <circle v-else-if="card.status === 'fixed'" cx="7" cy="7" r="3.5" fill="currentColor" />
                      <template v-else><circle cx="7" cy="7" r="5.4" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3" /><path :d="card.status === 'review' ? 'M7 3.4A3.6 3.6 0 0 1 7 10.6Z' : 'M7 3.4A3.6 3.6 0 0 1 10.6 7H7Z'" fill="currentColor" /></template>
                    </svg>
                    <span>{{ STATUS_LABEL[card.status] }}</span>
                  </span>
                  <span class="kbn-counts">
                    <span v-if="card.comments" :title="`${card.comments} comments`"><UIcon name="i-hugeicons-message-circle-more" class="size-[13px]" />{{ card.comments }}</span>
                    <span v-if="card.attachments" :title="`${card.attachments} attachments`"><UIcon name="i-hugeicons-attachment" class="size-[13px]" />{{ card.attachments }}</span>
                  </span>
                </span>
              </div>
            </section>
          </div>
        </template>

      </div>
    </AppShell>

    <Dialog v-model:open="creating" contained motion="fade" enter-from="translateY(-6px) scale(0.98)" scrim="rgba(0, 0, 0, 0.16)" :width="720" class="kbn-dialog" title="Create task">
      <template #title>
        <span class="kbn-dlg-title">
          <span class="kbn-dlg-tile" aria-hidden="true"><UIcon name="i-hugeicons-plus-sign" class="size-4" /></span>
          <span><span class="block">Create task</span><span class="kbn-dlg-sub">Goes to the {{ colLabel(draft.column).toLowerCase() }} column</span></span>
        </span>
      </template>
      <div class="kbn-form" @keydown="onCreateKey">
        <div class="kbn-form-main">
          <label class="kbn-flabel" for="kbn-new-title">Title</label>
          <input id="kbn-new-title" v-model="draft.title" class="kbn-input" placeholder="What needs to happen?">
          <label class="kbn-flabel" for="kbn-new-desc">Description</label>
          <textarea id="kbn-new-desc" v-model="draft.description" class="kbn-input kbn-textarea" placeholder="Add details, steps or links…" rows="5" />
          <button type="button" class="kbn-ghost"><UIcon name="i-hugeicons-attachment" class="size-3.5" />Attach files</button>
        </div>
        <dl class="kbn-form-side">
          <div><dt>Status</dt><dd><UDropdownMenu :items="draftStatusItems" :ui="{ content: 'as-vars' }"><button type="button" class="kbn-prop">{{ STATUS_LABEL[draft.status] }}</button></UDropdownMenu></dd></div>
          <div><dt>Priority</dt><dd><UDropdownMenu :items="draftPriorityItems" :ui="{ content: 'as-vars' }"><button type="button" class="kbn-prop">{{ colLabel(draft.column) }}</button></UDropdownMenu></dd></div>
          <div><dt>Assignee</dt><dd class="kbn-faint"><UIcon name="i-hugeicons-user" class="size-3.5" />Nobody</dd></div>
          <div><dt>Labels</dt><dd class="kbn-faint"><UIcon name="i-hugeicons-tag-01" class="size-3.5" />None</dd></div>
          <div><dt>Project</dt><dd class="kbn-faint"><UIcon name="i-hugeicons-cube" class="size-3.5" />None</dd></div>
        </dl>
      </div>
      <template #footer="{ close }">
        <div class="kbn-form-foot">
          <Switch v-model="another" size="sm" label="Create another" />
          <span class="ml-auto flex gap-2">
            <button type="button" class="kbn-ghost" @click="close">Cancel</button>
            <button type="button" class="kbn-new" :disabled="!draft.title.trim()" @click="create">Create task <kbd>⌘↵</kbd></button>
          </span>
        </div>
      </template>
    </Dialog>
  </div>
</template>

<style>
.kbn {
  container: kbn / inline-size;
  --kbn-col: rgba(0, 0, 0, 0.025);
  --kbn-blue: #0070d6;
  --kbn-amber: #e8b000;
  --kbn-red: #f04438;
  --kbn-purple: #a651f0;
  --kbn-green: #1e8a4f;

  position: relative;
  display: flex;
  min-height: 100%;
  flex-direction: column;
}
.kbn-mark {
  --kbn-blue: #0070d6;
  --kbn-amber: #e8b000;
  --kbn-red: #f04438;
  --kbn-green: #1e8a4f;
}
:where(.dark, [data-theme="dark"]) .kbn-mark {
  --kbn-blue: #4fb0fe;
  --kbn-green: #5fc88a;
}
:where(.dark, [data-theme="dark"]) .kbn {
  --kbn-col: rgba(255, 255, 255, 0.03);
  --kbn-blue: #4fb0fe;
  --kbn-green: #5fc88a;
}
.kbn-bar {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 48px;
  padding: 0 12px 0 20px;
}
.kbn-path {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
  color: var(--as-muted);
  white-space: nowrap;
}
.kbn-path i {
  font-style: normal;
  color: var(--as-faint);
}
.kbn-path b {
  overflow: hidden;
  color: var(--as-ink);
  font-weight: 500;
  text-overflow: ellipsis;
}
.kbn-num {
  color: var(--as-faint);
  font-weight: 400;
}
.kbn-crumb:hover {
  color: var(--as-ink);
}
.kbn-star {
  width: 26px !important;
  height: 26px !important;
  border-radius: 8px !important;
}
.kbn-star[aria-pressed="true"] {
  color: var(--kbn-amber);
}
.kbn-tools {
  display: flex;
  align-items: center;
  gap: 4px;
}
.kbn-pos {
  margin-right: 8px;
  color: var(--as-faint);
  font-size: 12px;
}
.kbn-tool {
  transition: background-color 140ms ease, color 140ms ease;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  border-radius: 8px;
  color: var(--as-muted);
}
.kbn-tool:hover,
.kbn-tool[data-state="open"] {
  background: var(--as-chip);
  color: var(--as-ink);
}
.kbn-seg {
  position: relative;
  display: flex;
  gap: 2px;
  margin-left: 6px;
  padding: 3px;
  border-radius: 10px;
  background: var(--as-chip);
}
.kbn-fill {
  position: absolute;
  top: 0;
  left: 0;
  border-radius: 8px;
  transition: transform 380ms cubic-bezier(0.32, 0.72, 0, 1), width 380ms cubic-bezier(0.32, 0.72, 0, 1);
}
.kbn-fill ~ button {
  --kbn-sel: transparent;
  --kbn-sel-shadow: none;
  position: relative;
}
.kbn-scope-fill {
  height: 28px;
  background: var(--as-chip);
}
.kbn-seg-fill {
  height: 26px;
  border-radius: 7px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.kbn-seg button {
  transition: color 200ms ease;
  height: 26px;
  padding: 0 12px;
  border-radius: 7px;
  color: var(--as-muted);
  font-weight: 500;
}
.kbn-seg button[aria-checked="true"] {
  background: var(--kbn-sel, var(--as-card));
  box-shadow: var(--kbn-sel-shadow, var(--as-shadow-card));
  color: var(--as-ink);
}
.kbn-toolbar {
  display: flex;
  flex-shrink: 0;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 0 12px 10px 14px;
}
.kbn-scopes {
  position: relative;
  display: flex;
  gap: 4px;
}
.kbn-scopes button {
  transition: color 140ms ease;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 8px;
  box-shadow: inset 0 0 0 0.5px var(--as-line-strong);
  color: var(--as-muted);
}
.kbn-scopes button[aria-selected="true"] {
  background: var(--kbn-sel, var(--as-chip));
  box-shadow: none;
  color: var(--as-ink);
  font-weight: 500;
}
.kbn-scopes span {
  color: var(--as-faint);
  font-size: 12px;
  font-weight: 400;
}
.kbn-new {
  transition: opacity 140ms ease;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 12px 0 10px;
  border-radius: 8px;
  background: var(--as-ink);
  color: var(--as-card);
  font-weight: 500;
}
.kbn-new:hover:not(:disabled) {
  opacity: 0.88;
}
.kbn-new:disabled {
  opacity: 0.45;
}
.kbn-new kbd {
  font-family: inherit;
  font-size: 11px;
  opacity: 0.6;
}
.kbn-board {
  display: flex;
  flex: 1;
  gap: 10px;
  min-height: 0;
  padding: 0 12px 12px;
  overflow-x: auto;
}
.kbn-col {
  display: flex;
  flex: 1 0 272px;
  min-width: 0;
  flex-direction: column;
  padding: 4px;
  border-radius: 14px;
  background: var(--kbn-col);
  transition: background-color 150ms;
  animation: kbn-rise 420ms var(--as-ease) backwards;
}
.kbn-col[data-over] {
  background: var(--as-chip);
}
.kbn-col-head {
  display: grid;
  grid-template-columns: 24px 1fr 24px;
  align-items: center;
  height: 36px;
  padding: 0 6px;
}
.kbn-col-label {
  overflow: hidden;
  color: var(--as-muted);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-align: center;
  text-overflow: ellipsis;
  text-transform: uppercase;
  white-space: nowrap;
}
.kbn-col-add {
  display: grid;
  flex-shrink: 0;
  width: 100%;
  height: 26px;
  place-items: center;
  border-radius: 8px;
  color: var(--as-muted);
  opacity: 0;
  transition: opacity 140ms ease, background-color 140ms ease, color 140ms ease;
}
.kbn-col-add:hover {
  background: var(--as-chip);
  color: var(--as-ink);
}
.kbn-col:hover .kbn-col-add,
.kbn-col-add:focus-visible {
  opacity: 1;
}
.kbn-count {
  justify-self: end;
  height: 18px;
  padding: 0 5px;
  border-radius: 6px;
  background: var(--as-chip);
  color: var(--as-muted);
  font-size: 11.5px;
  line-height: 18px;
}
.kbn-cards {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  padding: 2px 0 8px;
}
.kbn-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px 10px;
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  cursor: pointer;
  outline: none;
  transition: opacity 150ms, box-shadow 160ms ease;
  animation: kbn-rise 420ms var(--as-ease) backwards;
}
.kbn-card:not(.kbn-card--sk):hover {
  box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 2px 6px -2px rgba(0, 0, 0, 0.12);
}
.kbn-card:focus-visible {
  box-shadow: 0 0 0 2px var(--as-focus);
}
.kbn-card[data-dragging] {
  opacity: 0.4;
}
.kbn-card--sk {
  gap: 10px;
  padding: 16px 14px;
  cursor: default;
}
.kbn-line {
  height: 2px;
  margin: -4px 4px;
  border-radius: 1px;
  background: var(--as-accent);
}
.kbn-card-title {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
  color: var(--as-ink);
  font-weight: 500;
  line-height: 20px;
}
.kbn-card-title span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.kbn-card-text {
  display: -webkit-box;
  margin: 0 0 0 24px;
  overflow: hidden;
  color: var(--as-muted);
  font-size: 12.5px;
  line-height: 19px;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.kbn-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 24px;
  margin: 2px 0 0 24px;
  font-size: 12.5px;
}
.kbn-state {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 7px;
  white-space: nowrap;
}
.kbn-state > span {
  overflow: hidden;
  text-overflow: ellipsis;
}
.kbn-state > svg {
  flex: none;
}
.kbn-counts {
  display: flex;
  color: var(--as-faint);
  font-size: 12px;
}
.kbn-counts span {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 8px;
}
.kbn-counts span:last-child {
  padding-right: 0;
}
.kbn-counts span + span {
  box-shadow: -0.5px 0 0 var(--as-line-strong);
}
.kbn-mark {
  flex: 0 0 auto;
  width: 15px;
  height: 15px;
}
.kbn-mark rect {
  fill: var(--as-line-strong);
}
.kbn-mark[data-tone="low"] rect[data-on] { fill: var(--kbn-blue); }
.kbn-mark[data-tone="medium"] rect[data-on] { fill: var(--kbn-amber); }
.kbn-mark[data-tone="high"] rect[data-on] { fill: var(--kbn-red); }
.kbn-mark--done,
.kbn-mark[data-tone="done"] { color: var(--kbn-green); }
.kbn-mark--muted { color: var(--as-muted); }
.kbn-status {
  flex: 0 0 auto;
  width: 13px;
  height: 13px;
}
.kbn-status[data-status="review"] { color: var(--kbn-blue); }
.kbn-status[data-status="progress"] { color: var(--kbn-purple); }
.kbn-status[data-status="attention"] { color: var(--kbn-amber); }
.kbn-status[data-status="fixed"] { color: var(--kbn-green); }

.kbn-list {
  display: grid;
  align-content: start;
  gap: 14px;
  padding: 0 12px 16px;
}
.kbn-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.kbn-group-head {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  margin-bottom: 4px;
  padding: 0 8px 0 12px;
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-ink);
  font-size: 12.5px;
  font-weight: 500;
}
.kbn-group-head .kbn-count {
  justify-self: auto;
}
.kbn-row {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 42px;
  padding: 0 12px;
  border-radius: 10px;
  cursor: pointer;
  outline: none;
  animation: kbn-rise 420ms var(--as-ease) backwards;
}
.kbn-row:hover {
  background: var(--as-hover);
}
.kbn-row:focus-visible {
  box-shadow: inset 0 0 0 2px var(--as-focus);
}
.kbn-row-id {
  width: 40px;
  flex-shrink: 0;
  color: var(--as-faint);
  font-size: 12px;
}
.kbn-row-title {
  flex-shrink: 0;
  color: var(--as-ink);
  font-weight: 500;
}
.kbn-row-text {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  color: var(--as-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.kbn-row-end {
  display: grid;
  width: 232px;
  flex-shrink: 0;
  grid-template-columns: 1fr auto;
  align-items: center;
}
.kbn-row-end .kbn-counts {
  justify-content: flex-end;
}
.kbn-empty {
  display: grid;
  flex: 1;
  place-items: center;
  padding-bottom: 60px;
}

.kbn-issue {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 290px;
  gap: 48px;
  padding: 24px 32px 40px 48px;
}
.kbn-main {
  display: flex;
  min-width: 0;
  max-width: 720px;
  flex-direction: column;
}
.kbn-title {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--as-ink);
  font-size: 22px;
  font-weight: 500;
  line-height: 32px;
  outline: none;
}
.kbn-desc {
  margin-top: 6px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--as-text);
  font-size: 14px;
  line-height: 22px;
  outline: none;
  resize: none;
}
.kbn-acts {
  display: flex;
  gap: 4px;
  margin: 8px 0 0 -8px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--as-line);
}
.kbn-ghost {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 8px;
  border-radius: 7px;
  color: var(--as-muted);
}
.kbn-ghost:hover {
  background: var(--as-chip);
  color: var(--as-ink);
}
.kbn-block {
  padding: 24px 0;
  border-bottom: 1px solid var(--as-line);
}
.kbn-block:last-child {
  border-bottom: 0;
}
.kbn-block h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  color: var(--as-ink);
  font-size: 14px;
  font-weight: 500;
}
.kbn-pill {
  height: 18px;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--as-chip);
  color: var(--as-muted);
  font-size: 11px;
  line-height: 18px;
}
.kbn-unsub {
  margin-left: auto;
  color: var(--as-muted);
  font-size: 12.5px;
  font-weight: 400;
}
.kbn-subs li {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 34px;
  color: var(--as-ink);
}
.kbn-check {
  display: grid;
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  place-items: center;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1.5px var(--as-line-strong);
  color: var(--kbn-green);
}
.kbn-check[aria-checked="true"] {
  box-shadow: none;
}
.kbn-done {
  color: var(--as-muted);
  text-decoration: line-through;
}
.kbn-subin {
  flex: 1;
  border: 0;
  background: transparent;
  color: var(--as-ink);
  outline: none;
}
.kbn-add {
  margin-left: -8px;
}
.kbn-activity {
  display: grid;
  gap: 4px;
}
.kbn-event {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 30px;
  color: var(--as-muted);
}
.kbn-event b,
.kbn-who b {
  color: var(--as-ink);
  font-weight: 500;
}
.kbn-av {
  display: inline-grid;
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  place-items: center;
  border-radius: 50%;
  background: var(--as-accent-soft);
  color: var(--as-accent);
  font-size: 9px;
  font-weight: 600;
}
.kbn-comment {
  margin-top: 8px;
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.kbn-who {
  display: flex;
  align-items: center;
  gap: 8px;
}
.kbn-when {
  color: var(--as-faint);
}
.kbn-comment p {
  margin: 6px 0 0 30px;
  color: var(--as-ink);
}
.kbn-comment[data-new] {
  animation: kbn-rise 300ms var(--as-ease) backwards;
}
.kbn-main {
  animation: kbn-rise 420ms var(--as-ease) backwards;
}
.kbn-details {
  animation: kbn-rise 420ms var(--as-ease) 35ms backwards;
}
.kbn-composer {
  display: flex;
  flex-direction: column;
  margin-top: 16px;
  padding: 12px 10px 10px 14px;
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.kbn-composer textarea {
  border: 0;
  background: transparent;
  color: var(--as-ink);
  outline: none;
  resize: none;
}
.kbn-composer textarea::placeholder {
  color: var(--as-faint);
}
.kbn-composer-bar {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
}
.kbn-send {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  border-radius: 50%;
  background: var(--as-chip-hover);
  color: var(--as-muted);
}
.kbn-send:not(:disabled) {
  background: var(--as-ink);
  color: var(--as-card);
}
.kbn-details {
  align-self: start;
  padding: 14px 16px 12px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.kbn-details-cap {
  margin-bottom: 8px;
  color: var(--as-muted);
  font-size: 12px;
}
.kbn-details dl > div,
.kbn-form-side > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 36px;
}
.kbn-details dt,
.kbn-form-side dt {
  color: var(--as-muted);
}
.kbn-details dd,
.kbn-form-side dd {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--as-ink);
}
.kbn-prop {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 28px;
  margin-right: -6px;
  padding: 0 6px;
  border-radius: 7px;
  color: var(--as-ink);
}
.kbn-prop:hover,
.kbn-prop[data-state="open"] {
  background: var(--as-chip);
}
.kbn-label {
  height: 22px;
  padding: 0 8px;
  border-radius: 6px;
  background: var(--as-chip);
  font-size: 12px;
  line-height: 22px;
}
.kbn-meta {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--as-line);
  color: var(--as-faint);
  font-size: 12px;
}
.kbn-faint {
  color: var(--as-muted) !important;
}

.kbn-dlg-title {
  display: flex;
  align-items: center;
  gap: 12px;
}
.kbn-dlg-tile {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  border-radius: 8px;
  background: var(--as-chip);
  box-shadow: inset 0 0 0 0.5px var(--as-line-strong);
}
.kbn-dlg-sub {
  display: block;
  color: var(--as-muted);
  font-size: 12px;
  font-weight: 400;
}
.kbn-form {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 230px;
  margin: -14px -20px -16px;
  border-top: 1px solid var(--as-line);
  border-bottom: 1px solid var(--as-line);
}
.kbn-form-main {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 18px 18px 16px 20px;
}
.kbn-flabel {
  color: var(--as-ink);
  font-weight: 500;
}
.kbn-flabel + .kbn-input {
  margin-bottom: 8px;
}
.kbn-input {
  padding: 8px 12px;
  border: 0;
  border-radius: 8px;
  background: var(--as-card);
  box-shadow: inset 0 0 0 1px var(--as-line-strong);
  color: var(--as-ink);
  font-size: 14px;
  outline: none;
}
.kbn-input:focus {
  box-shadow: inset 0 0 0 1px var(--as-focus);
}
.kbn-textarea {
  font-size: 13px;
  resize: none;
}
.kbn-form-main .kbn-ghost {
  align-self: flex-start;
}
.kbn-form-side {
  margin: 0;
  padding: 18px 16px;
  border-left: 1px solid var(--as-line);
  background: var(--as-hover);
}
.kbn-form-foot {
  display: flex;
  width: 100%;
  align-items: center;
}

@keyframes kbn-rise {
  from { opacity: 0; transform: translateY(8px); }
}
@keyframes kbn-fade {
  from { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .kbn-col, .kbn-card, .kbn-row, .kbn-comment, .kbn-main, .kbn-details { animation: none !important; }
  .kbn-fill { transition: none; }
}
/* Clear the shell's sidebar button */
.as-root[data-narrow] .kbn-bar {
  padding-left: 52px;
}
.as-root[data-narrow] .kbn-col {
  flex-basis: 264px;
}
/* Phone widths: tools on a second row, scopes and New task on a third */
.as-root[data-tight] .kbn-bar {
  flex-wrap: wrap;
  row-gap: 4px;
  height: auto;
  padding: 6px 8px 0;
}
.as-root[data-tight] .kbn-bar > .kbn-path {
  width: 100%;
  height: 36px;
  padding-left: 44px;
}
.as-root[data-tight] .kbn-bar > .kbn-tools {
  flex: 1;
  margin-left: 44px;
}
.as-root[data-tight] .kbn-tools > * {
  flex: none;
}
.as-root[data-tight] .kbn-tools > .kbn-seg {
  margin-left: auto;
}
.as-root[data-tight] .kbn-toolbar {
  align-items: center;
  padding: 7px 8px 8px;
}
.as-root[data-tight] .kbn-scopes span {
  display: none;
}
.as-root[data-tight] .kbn-board {
  padding: 0 8px 8px;
}
.as-root[data-tight] .kbn-col {
  flex-basis: 248px;
}
</style>
