<script lang="ts">
export interface ContextPerson { name: string, avatar?: string }

export interface ContextKpi {
  id: string
  label: string
  /** Ready-to-show value, e.g. "€48.2k" */
  value: string
  /** Last period's value, e.g. "€44.9k" – shown in Financials */
  previous?: string
  /** Change against last period in percent, e.g. 7.4 */
  change?: number
  /** Values for the sparkline, oldest first */
  trend: number[]
}

export interface ContextReport {
  id: string
  name: string
  /** e.g. "1d ago" */
  generated: string
  summary?: string
}

export type ContextFileType = 'pdf' | 'xlsx' | 'csv' | 'doc'
export interface ContextFile { name: string, type: ContextFileType }

/** One timeline entry; a note's "@Report name" becomes a mention */
export type ContextEntry =
  | { id: string, type: 'note', author: ContextPerson, when: string, text: string }
  | { id: string, type: 'report', author: ContextPerson, when: string, report: string }
  | { id: string, type: 'files', author: ContextPerson, when: string, files: ContextFile[], text?: string }
  | { id: string, type: 'integration', when: string, app: string, icon?: string, color?: string, connected: boolean }

export interface ContextIntegration {
  app: string
  /** Iconify name, drawn white on `color` */
  icon?: string
  color?: string
  description?: string
  connected: boolean
}

export interface ContextSetting { id: string, label: string, description?: string, on: boolean }

export interface ContextClient {
  id: string
  name: string
  /** Gray line under the name, e.g. legal name, currency, fiscal year */
  meta?: string
  /** The square mark – a letter (the first of the name by default) on a colour */
  mark?: { text?: string, color: string }
  /** e.g. "3m ago" */
  synced?: string
  kpis: ContextKpi[]
  reports: ContextReport[]
  context: ContextEntry[]
  integrations?: ContextIntegration[]
  settings?: ContextSetting[]
}

type Tab = 'context' | 'reports' | 'financials' | 'settings'
type Filter = 'all' | 'note' | 'files' | 'report' | 'integration'

const TABS: { id: Tab, label: string }[] = [
  { id: 'context', label: 'Context' },
  { id: 'reports', label: 'Reports' },
  { id: 'financials', label: 'Financials' },
  { id: 'settings', label: 'Settings' },
]

const FILTERS: { id: Filter, label: string, icon: string }[] = [
  { id: 'all', label: 'All', icon: 'i-lucide-list' },
  { id: 'note', label: 'Notes', icon: 'i-lucide-message-square-text' },
  { id: 'files', label: 'Files', icon: 'i-lucide-folder' },
  { id: 'report', label: 'Reports', icon: 'i-lucide-chart-column' },
  { id: 'integration', label: 'Integrations', icon: 'i-lucide-plug' },
]

const NODE_ICON: Record<Exclude<ContextEntry['type'], 'integration'>, string> = {
  note: 'i-lucide-message-square-text',
  report: 'i-lucide-chart-column',
  files: 'i-lucide-folder',
}

const FILE_COLOR: Record<ContextFileType, string> = { pdf: '#f04438', xlsx: '#1e8a4f', csv: '#0e9384', doc: '#2e6fe6' }

function fileType(name: string): ContextFileType {
  const ext = name.split('.').pop()?.toLowerCase()
  if (ext === 'pdf') return 'pdf'
  if (ext === 'xlsx' || ext === 'xls') return 'xlsx'
  if (ext === 'csv') return 'csv'
  return 'doc'
}

/** Splits a note into text and "@Report" mentions, longest report names first */
function segments(text: string, reports: ContextReport[]) {
  const names = reports.map(r => r.name).sort((a, b) => b.length - a.length)
  const out: { text: string, report?: ContextReport }[] = []
  let rest = text
  while (rest) {
    let at = -1
    let hit: ContextReport | undefined
    for (const n of names) {
      const i = rest.indexOf(`@${n}`)
      if (i !== -1 && (at === -1 || i < at)) {
        at = i
        hit = reports.find(r => r.name === n)
      }
    }
    if (at === -1 || !hit) {
      out.push({ text: rest })
      break
    }
    if (at > 0) out.push({ text: rest.slice(0, at) })
    out.push({ text: hit.name, report: hit })
    rest = rest.slice(at + hit.name.length + 1)
  }
  return out
}

let uid = 0
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import Switch from '../../inputs/switch/Switch.vue'
import ContextSpark from './ContextSpark.vue'

export interface ClientContextProps {
  clients: ContextClient[]
  /** Author of new context */
  me: ContextPerson
  /** Controlled client, for v-model:client – the first one by default */
  client?: string
  defaultClient?: string
}

const props = withDefaults(defineProps<ClientContextProps>(), { client: undefined, defaultClient: undefined })
const emit = defineEmits<{
  'update:client': [id: string]
  'add-context': [clientId: string, text: string, files: File[]]
  'create-client': [name: string]
}>()

const id = useId()

/* Clients: edits live here until the parent passes new data */
const copy = (c: ContextClient[]): ContextClient[] => JSON.parse(JSON.stringify(c))
const list = ref<ContextClient[]>(copy(props.clients))
watch(() => props.clients, c => (list.value = copy(c)), { deep: true })

const clientState = ref(props.defaultClient ?? props.clients[0]?.id)
const clientId = computed(() => props.client ?? clientState.value)
const client = computed(() => list.value.find(c => c.id === clientId.value) ?? list.value[0])

function pickClient(cid: string) {
  closeMenus()
  if (cid === clientId.value) return
  if (props.client === undefined) clientState.value = cid
  emit('update:client', cid)
}
// Switching client starts fresh
watch(clientId, () => {
  tab.value = 'context'
  metric.value = null
  openReport.value = null
  query.value = ''
  filter.value = 'all'
  replay.value++
})

/* Tabs */
const tab = ref<Tab>('context')
const tabEls = ref<HTMLButtonElement[]>([])
function onTabKey(e: KeyboardEvent) {
  const i = TABS.findIndex(t => t.id === tab.value)
  let next = -1
  if (e.key === 'ArrowRight') next = (i + 1) % TABS.length
  else if (e.key === 'ArrowLeft') next = (i - 1 + TABS.length) % TABS.length
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = TABS.length - 1
  if (next < 0) return
  e.preventDefault()
  tab.value = TABS[next]!.id
  nextTick(() => tabEls.value[next]?.focus())
}
const tabIndex = computed(() => TABS.findIndex(t => t.id === tab.value))

/* Remount key so KPIs rise in and sparklines draw again after a client switch */
const replay = ref(0)

/* Metrics: a KPI or a financial row picks one; the other KPI cards step back */
const metric = ref<string | null>(null)
function pickKpi(k: ContextKpi) {
  metric.value = metric.value === k.id ? null : k.id
  if (metric.value) tab.value = 'financials'
}
function pickRow(k: ContextKpi) {
  metric.value = metric.value === k.id ? null : k.id
}
function changeText(n: number) {
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}%`
}

/* Sync */
const syncing = ref(false)
let syncTimer: ReturnType<typeof setTimeout> | undefined
function sync() {
  if (syncing.value || !client.value) return
  syncing.value = true
  clearTimeout(syncTimer)
  syncTimer = setTimeout(() => {
    syncing.value = false
    if (client.value) client.value.synced = 'just now'
  }, 1400)
}

/* Menus: the client switcher and the filter */
const menu = ref<'switcher' | 'filter' | null>(null)
const menuEl = ref<HTMLElement>()
const switcherBtn = ref<HTMLButtonElement>()
const filterBtn = ref<HTMLButtonElement>()
const creating = ref(false)
const newName = ref('')
function toggleMenu(m: 'switcher' | 'filter') {
  menu.value = menu.value === m ? null : m
  creating.value = false
  if (menu.value) nextTick(() => menuEl.value?.querySelector<HTMLElement>('[aria-selected="true"], [role="option"]')?.focus())
}
function closeMenus(refocus = false) {
  const was = menu.value
  menu.value = null
  creating.value = false
  if (refocus) (was === 'switcher' ? switcherBtn : filterBtn).value?.focus()
}
function onMenuKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    closeMenus(true)
    return
  }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return
  if (e.target instanceof HTMLInputElement) return
  const items = Array.from(menuEl.value?.querySelectorAll<HTMLElement>('[role="option"], [data-menu-item]') ?? [])
  const i = items.indexOf(document.activeElement as HTMLElement)
  e.preventDefault()
  const n = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
  items[n]?.focus()
}
function startCreate() {
  creating.value = true
  newName.value = ''
}
function createClient() {
  const name = newName.value.trim()
  if (!name) return
  const cid = `client-${++uid}`
  list.value.push({ id: cid, name, mark: { color: '#71717a' }, kpis: [], reports: [], context: [] })
  emit('create-client', name)
  pickClient(cid)
}

function onDocDown(e: PointerEvent) {
  const t = e.target as Node
  if (menu.value && !menuEl.value?.contains(t) && !switcherBtn.value?.contains(t) && !filterBtn.value?.contains(t)) closeMenus()
  if (suggestOpen.value && !composer.value?.contains(t)) suggestOpen.value = false
}
onMounted(() => document.addEventListener('pointerdown', onDocDown))
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocDown)
  clearTimeout(syncTimer)
  clearTimeout(regenTimer)
})

/* Search and filter */
const query = ref('')
const filter = ref<Filter>('all')
function entryText(e: ContextEntry) {
  if (e.type === 'integration') return `${e.app} ${e.connected ? 'connected' : 'disconnected'}`
  if (e.type === 'note') return `${e.author.name} ${e.text}`
  if (e.type === 'report') return `${e.author.name} ${e.report}`
  return `${e.author.name} ${e.text ?? ''} ${e.files.map(f => f.name).join(' ')}`
}
const counts = computed(() => {
  const c: Record<Filter, number> = { all: 0, note: 0, files: 0, report: 0, integration: 0 }
  for (const e of client.value?.context ?? []) {
    c.all++
    c[e.type]++
  }
  return c
})
const entries = computed(() => {
  const q = query.value.trim().toLowerCase()
  return (client.value?.context ?? []).filter(e =>
    (filter.value === 'all' || e.type === filter.value) && (!q || entryText(e).toLowerCase().includes(q)))
})
const filterLabel = computed(() => FILTERS.find(f => f.id === filter.value)?.label ?? 'All')

/* Composer with @ mentions of the client's reports */
const draft = ref('')
const files = ref<File[]>([])
const textarea = ref<HTMLTextAreaElement>()
const composer = ref<HTMLElement>()
const fileInput = ref<HTMLInputElement>()
const suggestOpen = ref(false)
const active = ref(0)
const mentionAt = ref(-1)
const caret = ref(0)
const suggestions = computed(() => {
  if (mentionAt.value < 0) return []
  const q = draft.value.slice(mentionAt.value + 1, caret.value).toLowerCase()
  return (client.value?.reports ?? []).filter(r => r.name.toLowerCase().startsWith(q) || r.name.toLowerCase().includes(q)).slice(0, 6)
})
const canAdd = computed(() => !!draft.value.trim() || files.value.length > 0)

function onInput() {
  const el = textarea.value
  if (!el) return
  autosize()
  caret.value = el.selectionStart
  const before = draft.value.slice(0, caret.value)
  const at = before.lastIndexOf('@')
  // A mention starts at the beginning or after a space and has no line break yet
  if (at !== -1 && (at === 0 || /\s/.test(before[at - 1]!)) && !/\n/.test(before.slice(at))) {
    mentionAt.value = at
    // Stays closed once the text after @ no longer matches a report
    suggestOpen.value = suggestions.value.length > 0
    active.value = 0
  }
  else {
    suggestOpen.value = false
    mentionAt.value = -1
  }
}
function autosize() {
  const el = textarea.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, 160)}px`
}
function insertMention(r: ContextReport) {
  const el = textarea.value
  const end = el?.selectionStart ?? draft.value.length
  const start = mentionAt.value >= 0 ? mentionAt.value : end
  const text = `@${r.name} `
  draft.value = draft.value.slice(0, start) + text + draft.value.slice(end)
  suggestOpen.value = false
  mentionAt.value = -1
  nextTick(() => {
    el?.focus()
    el?.setSelectionRange(start + text.length, start + text.length)
    autosize()
  })
}
function onComposerKey(e: KeyboardEvent) {
  const open = suggestOpen.value && suggestions.value.length > 0
  if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault()
    const n = suggestions.value.length
    active.value = (active.value + (e.key === 'ArrowDown' ? 1 : -1) + n) % n
    return
  }
  if (open && (e.key === 'Enter' || e.key === 'Tab') && !e.metaKey && !e.ctrlKey) {
    e.preventDefault()
    insertMention(suggestions.value[active.value]!)
    return
  }
  if (e.key === 'Escape' && suggestOpen.value) {
    e.preventDefault()
    suggestOpen.value = false
    return
  }
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    add()
  }
}
function onFiles(e: Event) {
  const input = e.target as HTMLInputElement
  files.value = [...files.value, ...Array.from(input.files ?? [])]
  input.value = ''
}
function add() {
  const c = client.value
  if (!canAdd.value || !c) return
  const text = draft.value.trim()
  const entry: ContextEntry = files.value.length
    ? { id: `cx-${++uid}`, type: 'files', author: props.me, when: 'just now', files: files.value.map(f => ({ name: f.name, type: fileType(f.name) })), text: text || undefined }
    : { id: `cx-${++uid}`, type: 'note', author: props.me, when: 'just now', text }
  c.context.unshift(entry)
  fresh.value = entry.id
  emit('add-context', c.id, text, files.value)
  draft.value = ''
  files.value = []
  query.value = ''
  suggestOpen.value = false
  mentionAt.value = -1
  nextTick(autosize)
}
const fresh = ref<string | null>(null)

/* Reports */
const openReport = ref<string | null>(null)
const regenerating = ref<string | null>(null)
let regenTimer: ReturnType<typeof setTimeout> | undefined
function showReport(r: ContextReport) {
  tab.value = 'reports'
  openReport.value = r.id
}
function mentionReport(r: ContextReport) {
  tab.value = 'context'
  const sep = draft.value && !/\s$/.test(draft.value) ? ' ' : ''
  draft.value = `${draft.value}${sep}@${r.name} `
  nextTick(() => {
    textarea.value?.focus()
    autosize()
  })
}
function regenerate(r: ContextReport) {
  regenerating.value = r.id
  clearTimeout(regenTimer)
  regenTimer = setTimeout(() => {
    r.generated = 'just now'
    regenerating.value = null
  }, 1400)
}
function reportNamed(name: string) {
  return client.value?.reports.find(r => r.name === name)
}

function initial(name: string) {
  return Array.from(name.trim())[0]?.toUpperCase() ?? '?'
}
</script>

<template>
  <section v-if="client" class="cxt" :aria-label="`${client.name} – client context`">
    <header class="cxt__head">
      <div :key="`who-${client.id}`" class="cxt__who">
        <span class="cxt__mark" aria-hidden="true" :style="{ background: client.mark?.color ?? '#0190fe' }">{{ client.mark?.text ?? initial(client.name) }}</span>
        <div class="cxt__who-text">
          <h2 class="cxt__name cxt__clip" :title="client.name">
            {{ client.name }}
          </h2>
          <p v-if="client.meta" class="cxt__meta cxt__clip" :title="client.meta">
            {{ client.meta }}
          </p>
        </div>
      </div>
      <div class="cxt__actions">
        <button type="button" class="cxt__chip-btn cxt__sync" :aria-label="syncing ? 'Syncing' : 'Sync now'" :aria-busy="syncing || undefined" @click="sync">
          <span class="cxt__sync-dot" aria-hidden="true" :data-live="client.synced === 'just now' || undefined" />
          <span>{{ syncing ? 'Syncing…' : client.synced ? `Synced ${client.synced}` : 'Sync now' }}</span>
          <UIcon name="i-lucide-refresh-cw" class="cxt__icon cxt__spin" :data-spinning="syncing || undefined" />
        </button>
        <div class="cxt__pop">
          <button
            ref="switcherBtn"
            type="button"
            class="cxt__chip-btn cxt__strong"
            aria-haspopup="listbox"
            :aria-expanded="menu === 'switcher'"
            @click="toggleMenu('switcher')"
          >
            Switch client
            <UIcon name="i-lucide-chevrons-up-down" class="cxt__icon" />
          </button>
          <div v-if="menu === 'switcher'" ref="menuEl" class="cxt__menu cxt__menu--end" @keydown="onMenuKey">
            <ul role="listbox" aria-label="Clients">
              <li
                v-for="c in list"
                :key="c.id"
                role="option"
                tabindex="-1"
                class="cxt__menu-item"
                :aria-selected="c.id === client.id"
                @click="pickClient(c.id)"
                @keydown.enter.prevent="pickClient(c.id)"
                @keydown.space.prevent="pickClient(c.id)"
              >
                <span class="cxt__mini-mark" :style="{ background: c.mark?.color ?? '#0190fe' }">{{ c.mark?.text ?? initial(c.name) }}</span>
                <span class="cxt__menu-label cxt__clip" :title="c.name">{{ c.name }}</span>
                <UIcon v-if="c.id === client.id" name="i-lucide-check" class="cxt__menu-check" />
              </li>
            </ul>
            <div class="cxt__menu-sep" />
            <form v-if="creating" class="cxt__new" @submit.prevent="createClient">
              <input v-model="newName" class="cxt__new-input" aria-label="New client name" placeholder="Client name" autofocus @keydown.escape.stop.prevent="creating = false">
              <button type="submit" class="cxt__new-add" :disabled="!newName.trim()">
                Add
              </button>
            </form>
            <button v-else type="button" class="cxt__menu-item" data-menu-item @click="startCreate">
              <UIcon name="i-lucide-plus" class="cxt__menu-plus" />
              <span class="cxt__menu-label">New client</span>
            </button>
          </div>
        </div>
      </div>
    </header>

    <div v-if="client.kpis.length" :key="`kpis-${replay}`" class="cxt__kpis" :data-picked="metric || undefined">
      <button
        v-for="(k, i) in client.kpis"
        :key="k.id"
        type="button"
        class="cxt__kpi"
        :aria-pressed="metric === k.id"
        :style="{ animationDelay: `${i * 50}ms` }"
        @click="pickKpi(k)"
      >
        <span class="cxt__kpi-label cxt__clip" :title="k.label">{{ k.label }}</span>
        <span class="cxt__kpi-row">
          <span class="cxt__kpi-value">{{ k.value }}</span>
          <ContextSpark :values="k.trend" :delay="i * 90" />
        </span>
      </button>
    </div>

    <div class="cxt__card">
      <div class="cxt__toolbar">
        <div class="cxt__seg" role="tablist" aria-label="Client sections" :style="{ '--i': tabIndex }" @keydown="onTabKey">
          <span class="cxt__seg-thumb" aria-hidden="true" />
          <button
            v-for="t in TABS"
            :id="`${id}-tab-${t.id}`"
            :key="t.id"
            ref="tabEls"
            type="button"
            role="tab"
            :aria-selected="tab === t.id"
            :aria-controls="`${id}-panel`"
            :tabindex="tab === t.id ? 0 : -1"
            @click="tab = t.id"
          >
            {{ t.label }}
          </button>
        </div>
        <div v-if="tab === 'context'" class="cxt__tools">
          <label class="cxt__search">
            <UIcon name="i-lucide-search" class="cxt__icon" />
            <input v-model="query" type="search" placeholder="Search" aria-label="Search context">
          </label>
          <div class="cxt__pop">
            <button
              ref="filterBtn"
              type="button"
              class="cxt__chip-btn cxt__strong"
              aria-haspopup="listbox"
              :aria-expanded="menu === 'filter'"
              :aria-label="`Filter: ${filterLabel}`"
              @click="toggleMenu('filter')"
            >
              <UIcon name="i-lucide-list-filter" class="cxt__icon" />
              <span class="cxt__btn-label">{{ filterLabel }}</span>
              <UIcon name="i-lucide-chevron-down" class="cxt__icon" />
            </button>
            <div v-if="menu === 'filter'" ref="menuEl" class="cxt__menu cxt__menu--end" @keydown="onMenuKey">
              <ul role="listbox" aria-label="Show">
                <li
                  v-for="f in FILTERS"
                  :key="f.id"
                  role="option"
                  tabindex="-1"
                  class="cxt__menu-item"
                  :aria-selected="filter === f.id"
                  @click="filter = f.id; closeMenus(true)"
                  @keydown.enter.prevent="filter = f.id; closeMenus(true)"
                  @keydown.space.prevent="filter = f.id; closeMenus(true)"
                >
                  <UIcon :name="f.icon" class="cxt__menu-icon" />
                  <span class="cxt__menu-label">{{ f.label }}</span>
                  <span class="cxt__menu-count">{{ counts[f.id] }}</span>
                  <span class="cxt__menu-check">
                    <UIcon v-if="filter === f.id" name="i-lucide-check" />
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div :id="`${id}-panel`" :key="`${tab}-${client.id}`" class="cxt__panel" role="tabpanel" :aria-labelledby="`${id}-tab-${tab}`">
        <!-- Context -->
        <template v-if="tab === 'context'">
          <div class="cxt__compose">
            <img v-if="me.avatar" class="cxt__avatar cxt__avatar--me" :src="me.avatar" alt="">
            <span v-else class="cxt__avatar cxt__avatar--me cxt__avatar--initial" aria-hidden="true">{{ initial(me.name) }}</span>
            <div ref="composer" class="cxt__composer">
              <textarea
                ref="textarea"
                v-model="draft"
                rows="2"
                placeholder="Add a goal, request or decision – type @ to mention a report"
                aria-label="New context"
                :aria-expanded="suggestOpen && suggestions.length > 0"
                :aria-controls="`${id}-suggest`"
                :aria-activedescendant="suggestOpen && suggestions.length ? `${id}-sug-${active}` : undefined"
                aria-autocomplete="list"
                @input="onInput"
                @click="onInput"
                @keydown="onComposerKey"
              />
              <ul v-if="suggestOpen && suggestions.length" :id="`${id}-suggest`" class="cxt__suggest" role="listbox" aria-label="Reports">
                <li
                  v-for="(r, i) in suggestions"
                  :id="`${id}-sug-${i}`"
                  :key="r.id"
                  role="option"
                  class="cxt__menu-item"
                  :aria-selected="i === active"
                  @pointerdown.prevent="insertMention(r)"
                  @pointerenter="active = i"
                >
                  <UIcon name="i-lucide-file" class="cxt__menu-icon" />
                  <span class="cxt__menu-label cxt__clip">{{ r.name }}</span>
                </li>
              </ul>
              <ul v-if="files.length" class="cxt__chips" aria-label="Attached files">
                <li v-for="(f, i) in files" :key="`${f.name}-${i}`" class="cxt__chip">
                  <svg class="cxt__file-icon" viewBox="0 0 16 18" aria-hidden="true">
                    <path d="M3 1.5h6.5l4 4v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1Z" fill="var(--cxt-card)" stroke="var(--cxt-line-strong)" />
                    <path d="M9.5 1.5v3a1 1 0 0 0 1 1h3" fill="none" stroke="var(--cxt-line-strong)" />
                    <rect x="0.5" y="9.5" width="10" height="5" rx="1.5" :fill="FILE_COLOR[fileType(f.name)]" />
                  </svg>
                  <span class="cxt__clip" :title="f.name">{{ f.name }}</span>
                  <button type="button" class="cxt__chip-x" :aria-label="`Remove ${f.name}`" @click="files.splice(i, 1)">
                    <UIcon name="i-lucide-x" />
                  </button>
                </li>
              </ul>
              <div class="cxt__composer-bar">
                <button type="button" class="cxt__icon-btn" aria-label="Attach a file" @click="fileInput?.click()">
                  <UIcon name="i-lucide-paperclip" class="cxt__icon" />
                </button>
                <input ref="fileInput" type="file" multiple hidden accept=".pdf,.xlsx,.xls,.csv,.doc,.docx" @change="onFiles">
                <span class="cxt__hint" aria-hidden="true"><kbd>⌘</kbd><kbd>Enter</kbd></span>
                <button type="button" class="cxt__primary" :disabled="!canAdd" @click="add">
                  Add context
                </button>
              </div>
            </div>
          </div>

          <ol v-if="entries.length" class="cxt__timeline" aria-label="Context">
            <li v-for="e in entries" :key="e.id" class="cxt__item" :data-fresh="fresh === e.id || undefined">
              <span v-if="e.type === 'integration'" class="cxt__node cxt__node--app" :style="{ background: e.color ?? '#635BFF' }" role="img" :aria-label="e.app">
                <UIcon v-if="e.icon" :name="e.icon" />
              </span>
              <span v-else class="cxt__node"><UIcon :name="NODE_ICON[e.type]" class="cxt__icon" /></span>
              <div class="cxt__body">
                <div class="cxt__line">
                  <template v-if="e.type === 'integration'">
                    <span>{{ e.connected ? 'Connected' : 'Disconnected' }} <strong>{{ e.app }}</strong></span>
                  </template>
                  <template v-else>
                    <img v-if="e.author.avatar" class="cxt__avatar" :src="e.author.avatar" alt="">
                    <span v-else class="cxt__avatar cxt__avatar--initial" aria-hidden="true">{{ initial(e.author.name) }}</span>
                    <span>
                      <strong>{{ e.author.name }}</strong>
                      <template v-if="e.type === 'note'"> added context</template>
                      <template v-else-if="e.type === 'report'">
                        generated
                        <button v-if="reportNamed(e.report)" type="button" class="cxt__ref" @click="showReport(reportNamed(e.report)!)">{{ e.report }}</button>
                        <span v-else class="cxt__ref">{{ e.report }}</span>
                      </template>
                      <template v-else>
                        added
                        <span v-for="(f, i) in e.files" :key="f.name" class="cxt__file">
                          {{ i === 0 ? '' : i === e.files.length - 1 ? ' and ' : ', ' }}
                          <svg class="cxt__file-icon" viewBox="0 0 16 18" role="img" :aria-label="f.type.toUpperCase()">
                            <path d="M3 1.5h6.5l4 4v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1Z" fill="var(--cxt-card)" stroke="var(--cxt-line-strong)" />
                            <path d="M9.5 1.5v3a1 1 0 0 0 1 1h3" fill="none" stroke="var(--cxt-line-strong)" />
                            <rect x="0.5" y="9.5" width="10" height="5" rx="1.5" :fill="FILE_COLOR[f.type]" />
                          </svg>
                          <span class="cxt__ref">{{ f.name }}</span>
                        </span>
                      </template>
                    </span>
                  </template>
                  <span class="cxt__when">{{ e.when }}</span>
                </div>
                <div v-if="(e.type === 'note' || e.type === 'files') && e.text" class="cxt__note" dir="auto">
                  <template v-for="(s, i) in segments(e.text, client.reports)" :key="i">
                    <button v-if="s.report" type="button" class="cxt__mention" :title="s.report.name" @click="showReport(s.report)">
                      <UIcon name="i-lucide-file" class="cxt__icon" />
                      <span>{{ s.text }}</span>
                    </button>
                    <span v-else>{{ s.text }}</span>
                  </template>
                </div>
              </div>
            </li>
          </ol>
          <p v-else class="cxt__empty">
            {{ client.context.length ? 'Nothing matches this search or filter.' : 'No context yet – add the first goal, request or decision.' }}
          </p>
        </template>

        <!-- Reports -->
        <template v-else-if="tab === 'reports'">
          <ul v-if="client.reports.length" class="cxt__list">
            <li v-for="r in client.reports" :key="r.id" class="cxt__report" :data-open="openReport === r.id || undefined">
              <button
                type="button"
                class="cxt__report-head"
                :aria-expanded="openReport === r.id"
                :aria-controls="`${id}-report-${r.id}`"
                @click="openReport = openReport === r.id ? null : r.id"
              >
                <span class="cxt__row-icon"><UIcon name="i-lucide-chart-column" class="cxt__icon" /></span>
                <span class="cxt__row-main">
                  <strong class="cxt__clip" :title="r.name">{{ r.name }}</strong>
                  <span>{{ regenerating === r.id ? 'Generating…' : `Generated ${r.generated}` }}</span>
                </span>
                <UIcon name="i-lucide-chevron-down" class="cxt__icon cxt__chevron" />
              </button>
              <div :id="`${id}-report-${r.id}`" class="cxt__report-body" :inert="openReport !== r.id || undefined">
                <div>
                  <p v-if="r.summary" class="cxt__summary">
                    {{ r.summary }}
                  </p>
                  <div class="cxt__report-actions">
                    <button type="button" class="cxt__chip-btn cxt__strong" @click="mentionReport(r)">
                      <UIcon name="i-lucide-at-sign" class="cxt__icon" />
                      Mention in context
                    </button>
                    <button type="button" class="cxt__chip-btn cxt__strong" :disabled="regenerating === r.id" @click="regenerate(r)">
                      <UIcon name="i-lucide-refresh-cw" class="cxt__icon cxt__spin" :data-spinning="regenerating === r.id || undefined" />
                      Regenerate
                    </button>
                  </div>
                </div>
              </div>
            </li>
          </ul>
          <p v-else class="cxt__empty">
            No reports for this client yet.
          </p>
        </template>

        <!-- Financials -->
        <template v-else-if="tab === 'financials'">
          <ul v-if="client.kpis.length" class="cxt__list">
            <li v-for="(k, i) in client.kpis" :key="k.id" class="cxt__fin">
              <button type="button" :aria-pressed="metric === k.id" @click="pickRow(k)">
                <span class="cxt__row-main">
                  <strong class="cxt__clip">{{ k.label }}</strong>
                  <span v-if="k.previous">Previous month {{ k.previous }}</span>
                </span>
                <ContextSpark :values="k.trend" :delay="i * 90" />
                <span class="cxt__fin-value">
                  <strong>{{ k.value }}</strong>
                  <span v-if="k.change !== undefined" class="cxt__delta" :data-down="k.change < 0 || undefined">{{ changeText(k.change) }}</span>
                </span>
              </button>
            </li>
          </ul>
          <p v-else class="cxt__empty">
            No financial data synced yet.
          </p>
        </template>

        <!-- Settings -->
        <template v-else>
          <ul class="cxt__list cxt__settings">
            <li v-for="g in client.integrations ?? []" :key="g.app" class="cxt__row">
              <span class="cxt__app" :style="{ background: g.color ?? '#71717a' }" aria-hidden="true"><UIcon v-if="g.icon" :name="g.icon" /></span>
              <span class="cxt__row-main">
                <strong class="cxt__clip">{{ g.app }}</strong>
                <span v-if="g.description">{{ g.description }}</span>
              </span>
              <button type="button" class="cxt__chip-btn cxt__strong" @click="g.connected = !g.connected">
                {{ g.connected ? 'Disconnect' : 'Connect' }}
              </button>
            </li>
            <li v-for="s in client.settings ?? []" :key="s.id" class="cxt__row">
              <Switch v-model="s.on" :label="s.label" :description="s.description" placement="end" class="cxt__switch" />
            </li>
          </ul>
        </template>
      </div>
    </div>
  </section>
</template>

<style>
.cxt {
  --cxt-card: #fff;
  --cxt-card-hover: #fafafa;
  --cxt-strong: #000;
  --cxt-ink: rgba(0, 0, 0, 0.88);
  --cxt-text: rgba(0, 0, 0, 0.61);
  --cxt-muted: rgba(0, 0, 0, 0.45);
  --cxt-faint: rgba(0, 0, 0, 0.27);
  --cxt-line: rgba(0, 0, 0, 0.06);
  --cxt-line-strong: rgba(0, 0, 0, 0.18);
  --cxt-fill: rgba(0, 0, 0, 0.04);
  --cxt-fill-strong: rgba(0, 0, 0, 0.06);
  --cxt-seg: rgba(0, 0, 0, 0.05);
  --cxt-thumb: #fff;
  --cxt-solid: rgba(0, 0, 0, 0.88);
  --cxt-on-solid: #fcfcfc;
  --cxt-accent: #0070d6;
  --cxt-accent-bg: rgba(0, 96, 226, 0.08);
  --cxt-ok: #1e8a4f;
  --cxt-ok-bg: rgba(95, 200, 138, 0.1);
  --cxt-bad: #d92d20;
  --cxt-bad-bg: rgba(240, 68, 56, 0.1);
  --cxt-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --cxt-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 4px 10px -2px rgba(0, 0, 0, 0.08);
  --cxt-menu-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 8px 24px -6px rgba(0, 0, 0, 0.14), 0 2px 4px 0 rgba(0, 0, 0, 0.04);
  --cxt-focus: rgba(0, 96, 226, 0.7);
  --cxt-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  --cxt-spring: cubic-bezier(0.34, 1.2, 0.64, 1);
  container-type: inline-size;
  display: block;
  box-sizing: border-box;
  width: 100%;
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  color: var(--cxt-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .cxt {
  --cxt-card: #1c1c1e;
  --cxt-strong: #fff;
  --cxt-ink: rgba(255, 255, 255, 0.88);
  --cxt-text: rgba(255, 255, 255, 0.61);
  --cxt-muted: rgba(255, 255, 255, 0.45);
  --cxt-faint: rgba(255, 255, 255, 0.27);
  --cxt-line: rgba(255, 255, 255, 0.08);
  --cxt-line-strong: rgba(255, 255, 255, 0.22);
  --cxt-fill: rgba(255, 255, 255, 0.05);
  --cxt-fill-strong: rgba(255, 255, 255, 0.08);
  --cxt-seg: rgba(255, 255, 255, 0.06);
  --cxt-thumb: #2c2c2e;
  --cxt-solid: rgba(255, 255, 255, 0.9);
  --cxt-on-solid: #111;
  --cxt-accent: #4fb0fe;
  --cxt-accent-bg: rgba(79, 176, 254, 0.14);
  --cxt-ok: #5fc88a;
  --cxt-ok-bg: rgba(125, 207, 159, 0.12);
  --cxt-bad: #ff7a70;
  --cxt-bad-bg: rgba(255, 122, 112, 0.12);
  --cxt-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --cxt-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 4px 12px -2px rgba(0, 0, 0, 0.5);
  --cxt-card-hover: #232325;
  --cxt-menu-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 10px 28px -6px rgba(0, 0, 0, 0.6);
  --cxt-focus: rgba(77, 141, 255, 0.8);
}
.cxt *, .cxt *::before, .cxt *::after { box-sizing: border-box; }
.cxt p, .cxt h2, .cxt ul, .cxt ol { margin: 0; padding: 0; }
.cxt ul, .cxt ol { list-style: none; }
.cxt button { font: inherit; color: inherit; background: none; border: 0; margin: 0; padding: 0; cursor: pointer; }
.cxt button:disabled { cursor: default; }
.cxt button:focus-visible, .cxt [role="option"]:focus-visible, .cxt input:focus-visible { outline: 2px solid var(--cxt-focus); outline-offset: 2px; }
.cxt strong { font-weight: 500; color: var(--cxt-strong); }
.cxt__clip { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cxt__icon { flex: none; width: 16px; height: 16px; color: var(--cxt-muted); }

/* Head */
.cxt__head { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding-bottom: 20px; }
.cxt__who { display: flex; align-items: center; gap: 12px; min-width: 0; animation: cxt-in 420ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.cxt__mark {
  display: grid;
  place-items: center;
  flex: none;
  width: 36px;
  height: 36px;
  border-radius: 28%;
  box-shadow: inset 0 0 0 0.5px rgba(0, 0, 0, 0.1);
  color: #fff;
  font-size: 18px;
  font-weight: 500;
  line-height: 18px;
}
.cxt__who-text { display: grid; min-width: 0; }
.cxt__name { font-size: 24px; font-weight: 500; line-height: 32px; letter-spacing: -0.24px; color: var(--cxt-strong); }
.cxt__meta { font-size: 12px; line-height: 16px; color: var(--cxt-muted); }
.cxt__actions { display: flex; align-items: center; gap: 8px; flex: none; }

.cxt .cxt__chip-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px 0 8px;
  border-radius: 6px;
  background: var(--cxt-card);
  box-shadow: var(--cxt-shadow);
  color: var(--cxt-text);
  font-weight: 500;
  white-space: nowrap;
  transition: background-color 160ms, box-shadow 160ms, transform 120ms;
}
.cxt .cxt__chip-btn.cxt__strong { color: var(--cxt-strong); }
.cxt .cxt__chip-btn:hover:not(:disabled) { background: var(--cxt-card-hover); }
.cxt .cxt__chip-btn:active:not(:disabled) { transform: scale(0.97); }
.cxt .cxt__sync { gap: 8px; padding: 0 10px; }
.cxt__sync-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--cxt-faint); }
.cxt__sync-dot[data-live] { background: var(--cxt-ok); }
.cxt__spin[data-spinning] { animation: cxt-spin 900ms linear infinite; }

/* Menus */
.cxt__pop { position: relative; }
.cxt__menu, .cxt__suggest {
  position: absolute;
  z-index: 20;
  width: 220px;
  padding: 4px;
  border-radius: 10px;
  background: var(--cxt-card);
  box-shadow: var(--cxt-menu-shadow);
  animation: cxt-pop 200ms var(--cxt-ease);
}
.cxt__menu { top: calc(100% + 6px); }
.cxt__menu--end { right: 0; transform-origin: top right; }
.cxt__suggest { top: 60px; left: 8px; transform-origin: top left; }
.cxt .cxt__menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 30px;
  padding: 0 8px;
  border-radius: 6px;
  color: var(--cxt-ink);
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms;
}
.cxt .cxt__menu-item:hover, .cxt .cxt__menu-item:focus-visible, .cxt__suggest .cxt__menu-item[aria-selected="true"] { background: var(--cxt-fill); outline: none; }
.cxt__menu .cxt__menu-item[aria-selected="true"] { background: var(--cxt-fill); }
.cxt__menu-label { flex: 1; min-width: 0; }
.cxt__menu-icon { flex: none; width: 14px; height: 14px; color: var(--cxt-muted); }
.cxt__menu-check { display: grid; place-items: center; flex: none; width: 16px; height: 16px; color: var(--cxt-text); }
.cxt__menu-check > * { width: 14px; height: 14px; }
.cxt__menu-count { font-size: 12px; line-height: 16px; color: var(--cxt-muted); }
.cxt__menu-sep { height: 0.5px; margin: 4px 0; background: var(--cxt-line); }
.cxt__menu-plus { display: grid; place-items: center; width: 16px; height: 16px; color: var(--cxt-muted); }
.cxt__mini-mark { display: grid; place-items: center; flex: none; width: 16px; height: 16px; border-radius: 4px; color: #fff; font-size: 10px; font-weight: 500; line-height: 1; }
.cxt__new { display: flex; gap: 6px; padding: 2px; }
.cxt__new-input { flex: 1; min-width: 0; height: 28px; padding: 0 8px; border: 0; border-radius: 6px; background: var(--cxt-fill); color: var(--cxt-ink); font: inherit; outline: none; }
.cxt .cxt__new-add { height: 28px; padding: 0 10px; border-radius: 6px; background: var(--cxt-solid); color: var(--cxt-on-solid); font-weight: 500; }
.cxt .cxt__new-add:disabled { opacity: 0.3; }

/* KPIs */
.cxt__kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 12px; }
.cxt .cxt__kpi {
  display: grid;
  gap: 8px;
  min-width: 0;
  padding: 16px;
  border-radius: 10px;
  background: var(--cxt-card);
  box-shadow: var(--cxt-shadow);
  text-align: left;
  transition: box-shadow 200ms, opacity 240ms, transform 160ms;
  animation: cxt-in 480ms var(--cxt-ease) backwards;
}
.cxt .cxt__kpi:hover, .cxt .cxt__kpi[aria-pressed="true"] { box-shadow: var(--cxt-shadow-hover); }
.cxt .cxt__kpi:active { transform: scale(0.98); }
.cxt__kpis[data-picked] .cxt__kpi[aria-pressed="false"] { opacity: 0.5; }
.cxt__kpi-label { color: var(--cxt-text); }
.cxt__kpi-row { display: flex; align-items: flex-end; justify-content: space-between; gap: 8px; min-height: 28px; }
.cxt__kpi-value { font-size: 20px; font-weight: 500; line-height: 28px; letter-spacing: -0.2px; color: var(--cxt-strong); white-space: nowrap; }
.cxt__spark { display: block; flex: none; width: 56px; height: 22px; margin-bottom: 3px; color: var(--cxt-accent); overflow: visible; }
.cxt__spark path { fill: none; stroke: currentColor; stroke-width: 1.25; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; stroke-dashoffset: 1; animation: cxt-draw 800ms var(--cxt-ease) forwards; }
.cxt__spark circle { fill: var(--cxt-card); stroke: currentColor; stroke-width: 1.5; opacity: 0; animation: cxt-fade 240ms ease forwards; }

/* Card, toolbar, tabs */
.cxt__card { padding: 16px; border-radius: 12px; background: var(--cxt-card); box-shadow: var(--cxt-shadow); }
.cxt__toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 28px; }
.cxt__seg {
  --n: 4;
  position: relative;
  display: grid;
  grid-template-columns: repeat(var(--n), 84px);
  padding: 2px;
  border-radius: 8px;
  background: var(--cxt-seg);
}
.cxt__seg-thumb {
  position: absolute;
  top: 2px;
  bottom: 2px;
  left: 2px;
  width: calc((100% - 4px) / var(--n));
  transform: translateX(calc(100% * var(--i)));
  border-radius: 6px;
  background: var(--cxt-thumb);
  box-shadow: var(--cxt-shadow);
  transition: transform 420ms var(--cxt-spring);
}
.cxt .cxt__seg button { position: relative; height: 24px; border-radius: 6px; color: var(--cxt-text); font-weight: 500; transition: color 200ms; }
.cxt .cxt__seg button[aria-selected="true"], .cxt .cxt__seg button:hover { color: var(--cxt-strong); }
.cxt__tools { display: flex; align-items: center; gap: 8px; min-width: 0; }
.cxt__search {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 220px;
  height: 28px;
  padding: 0 4px 0 8px;
  border-radius: 6px;
  background: var(--cxt-fill);
  color: var(--cxt-muted);
  cursor: text;
  transition: background-color 160ms, box-shadow 160ms;
}
.cxt__search:focus-within { background: var(--cxt-card); box-shadow: 0 0 0 1px var(--cxt-focus); }
.cxt__search input { flex: 1; min-width: 0; height: 100%; border: 0; background: none; color: var(--cxt-ink); font: inherit; outline: none !important; }
.cxt__search input::placeholder { color: var(--cxt-muted); }
.cxt__search input::-webkit-search-cancel-button { display: none; }
.cxt__btn-label { max-width: 96px; overflow: hidden; text-overflow: ellipsis; }

.cxt__panel { padding-top: 24px; animation: cxt-in 320ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.cxt__empty { padding: 24px 0 8px; text-align: center; color: var(--cxt-muted); }

/* Composer */
.cxt__compose { display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 12px; }
.cxt__avatar { flex: none; width: 20px; height: 20px; border-radius: 50%; object-fit: cover; box-shadow: 0 0 0 0.5px var(--cxt-line); }
.cxt__avatar--me { width: 28px; height: 28px; margin-top: 8px; }
.cxt__avatar--initial { display: grid; place-items: center; background: var(--cxt-fill-strong); color: var(--cxt-text); font-size: 10px; font-weight: 500; }
.cxt__avatar--me.cxt__avatar--initial { font-size: 12px; }
.cxt__composer { position: relative; min-width: 0; border-radius: 10px; background: var(--cxt-card); box-shadow: var(--cxt-shadow); transition: box-shadow 160ms; }
.cxt__composer:focus-within { box-shadow: 0 0 0 1px var(--cxt-focus), var(--cxt-shadow); }
.cxt__composer textarea {
  display: block;
  width: 100%;
  min-height: 52px;
  padding: 12px 12px 0;
  border: 0;
  background: none;
  color: var(--cxt-ink);
  font: inherit;
  resize: none;
  outline: none;
}
.cxt__composer textarea::placeholder { color: var(--cxt-muted); }
.cxt__composer-bar { display: flex; align-items: center; gap: 8px; padding: 8px; }
.cxt .cxt__icon-btn { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 6px; color: var(--cxt-muted); transition: background-color 160ms, color 160ms; }
.cxt .cxt__icon-btn:hover { background: var(--cxt-fill); color: var(--cxt-text); }
.cxt__hint { display: flex; gap: 2px; margin-left: auto; }
.cxt__hint kbd { display: grid; place-items: center; height: 20px; padding: 0 5px; border-radius: 4px; background: var(--cxt-fill); color: var(--cxt-muted); font: inherit; font-size: 12px; line-height: 16px; }
.cxt .cxt__primary { height: 28px; padding: 0 10px; border-radius: 6px; background: var(--cxt-solid); color: var(--cxt-on-solid); font-weight: 500; white-space: nowrap; transition: background-color 160ms, opacity 160ms, transform 120ms; }
.cxt .cxt__primary:disabled { opacity: 0.3; }
.cxt .cxt__primary:active:not(:disabled) { transform: scale(0.98); }
.cxt__chips { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 12px 0; }
.cxt__chip { display: inline-flex; align-items: center; gap: 4px; max-width: 220px; height: 24px; padding: 0 4px 0 6px; border-radius: 6px; background: var(--cxt-fill); color: var(--cxt-ink); font-size: 12px; }
.cxt .cxt__chip-x { display: grid; place-items: center; width: 16px; height: 16px; border-radius: 4px; color: var(--cxt-muted); }
.cxt .cxt__chip-x:hover { background: var(--cxt-fill-strong); }
.cxt__chip-x > * { width: 12px; height: 12px; }

/* Timeline */
.cxt .cxt__timeline { margin-top: 32px; }
.cxt__item { display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 12px; padding-bottom: 24px; }
.cxt__item:last-child { padding-bottom: 0; }
.cxt__item[data-fresh] { animation: cxt-slide 420ms var(--cxt-ease) backwards; }
.cxt__node { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 8px; background: var(--cxt-card); box-shadow: var(--cxt-shadow); color: var(--cxt-muted); }
.cxt__node--app { color: #fff; box-shadow: none; }
.cxt__node--app > * { width: 16px; height: 16px; }
.cxt__body { min-width: 0; padding-top: 4px; }
.cxt__line { display: flex; align-items: flex-start; gap: 8px; min-height: 20px; color: var(--cxt-text); }
.cxt__line > .cxt__avatar { margin-top: 0; }
.cxt__when { flex: none; font-size: 12px; color: var(--cxt-muted); white-space: nowrap; }
.cxt .cxt__ref { display: inline; font-weight: 500; color: var(--cxt-strong); text-decoration: underline; text-decoration-color: var(--cxt-line-strong); text-underline-offset: 2px; transition: text-decoration-color 160ms; }
.cxt button.cxt__ref:hover { text-decoration-color: currentColor; }
.cxt__file { color: var(--cxt-text); white-space: nowrap; }
.cxt__file-icon { display: inline-block; width: 12px; height: 14px; margin: 0 4px 0 2px; vertical-align: -2px; }
.cxt__note { margin-top: 6px; color: var(--cxt-ink); overflow-wrap: anywhere; }
.cxt .cxt__mention {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin: 0 1px;
  padding: 0 6px 0 5px;
  border-radius: 5px;
  background: var(--cxt-accent-bg);
  color: var(--cxt-accent);
  font-weight: 500;
  vertical-align: bottom;
  white-space: nowrap;
  transition: background-color 160ms;
}
.cxt__mention .cxt__icon { width: 12px; height: 12px; color: currentColor; }

/* Reports, financials, settings */
.cxt .cxt__list { display: grid; gap: 4px; margin: 0 -8px; }
.cxt__report { border-radius: 8px; transition: background-color 200ms; }
.cxt__report[data-open] { background: var(--cxt-fill); }
.cxt .cxt__report-head { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 56px; padding: 8px; border-radius: 8px; text-align: left; transition: background-color 160ms; }
.cxt__report:not([data-open]) .cxt__report-head:hover { background: var(--cxt-fill); }
.cxt__row-icon, .cxt__app { display: grid; place-items: center; flex: none; width: 32px; height: 32px; border-radius: 8px; background: var(--cxt-card); box-shadow: var(--cxt-shadow); }
.cxt__app { color: #fff; box-shadow: none; }
.cxt__app > * { width: 18px; height: 18px; }
.cxt__row-main { display: grid; flex: 1; min-width: 0; }
.cxt__row-main > span { font-size: 12px; line-height: 16px; color: var(--cxt-muted); }
.cxt__chevron { width: 12px; height: 12px; transition: transform 300ms var(--cxt-ease); }
.cxt__report[data-open] .cxt__chevron { transform: rotate(180deg); }
.cxt__report-body { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 320ms var(--cxt-ease); }
.cxt__report[data-open] .cxt__report-body { grid-template-rows: 1fr; }
.cxt__report-body > div { min-height: 0; overflow: hidden; padding: 0 8px 0 52px; }
.cxt__summary { color: var(--cxt-text); }
.cxt__report-actions { display: flex; flex-wrap: wrap; gap: 8px; padding: 12px 0 16px; }

.cxt .cxt__fin > button { display: flex; align-items: center; gap: 16px; width: 100%; min-height: 56px; padding: 8px; border-radius: 8px; text-align: left; transition: background-color 200ms; }
.cxt .cxt__fin > button:hover { background: var(--cxt-fill); }
.cxt .cxt__fin > button[aria-pressed="true"] { background: var(--cxt-fill-strong); }
.cxt__fin .cxt__spark { width: 72px; height: 24px; margin: 0; }
.cxt__fin-value { display: grid; justify-items: end; gap: 2px; width: 84px; flex: none; }
.cxt__delta { display: flex; align-items: center; padding: 0 6px; border-radius: 5px; background: var(--cxt-ok-bg); color: var(--cxt-ok); font-size: 12px; font-weight: 500; line-height: 16px; }
.cxt__delta[data-down] { background: var(--cxt-bad-bg); color: var(--cxt-bad); }

.cxt__row { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 8px; }
.cxt__switch { flex: 1; min-width: 0; --swc-on: var(--cxt-accent); --swc-on-hover: var(--cxt-accent); --swc-thumb-on: #fff; --swc-thumb-on-shadow: 0 1px 2px rgba(0, 0, 0, 0.18), 0 0 0 0.5px rgba(0, 0, 0, 0.06); }
.cxt__switch .swc-label { font-weight: 500; color: var(--cxt-strong); }

/* Narrow: KPIs in two rows, tabs stretch, search under them */
@container (max-width: 680px) {
  .cxt__head { flex-wrap: wrap; row-gap: 12px; }
  .cxt__name { font-size: 20px; line-height: 28px; }
  .cxt__actions { flex-basis: 100%; justify-content: space-between; }
  .cxt__card { padding: 12px; }
  .cxt__line { flex-wrap: wrap; row-gap: 0; }
  .cxt__line > span:not(.cxt__when, .cxt__avatar) { flex: 1 1 0; min-width: 0; }
  .cxt__when { flex-basis: 100%; padding-left: 28px; }
  .cxt__file { white-space: normal; }
  /* A spark that doesn't fit beside the value drops under it; values sit on the card's bottom */
  .cxt .cxt__kpi { align-content: space-between; }
  .cxt__kpi-row { flex-wrap: wrap; }
  .cxt__kpi-row > :last-child { flex: none; }
  .cxt__kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-bottom: 8px; }
  .cxt__panel { padding-top: 20px; }
  .cxt__toolbar { flex-direction: column; align-items: stretch; }
  .cxt__seg { grid-template-columns: repeat(var(--n), minmax(0, 1fr)); }
  .cxt__tools { width: 100%; }
  .cxt__search { flex: 1; width: auto; }
  .cxt__hint { display: none; }
  .cxt .cxt__primary { margin-left: auto; }
  .cxt__fin .cxt__spark { display: none; }
}
@media (pointer: coarse) {
  .cxt .cxt__chip-btn, .cxt .cxt__primary, .cxt .cxt__icon-btn, .cxt__search { height: 36px; }
  .cxt .cxt__icon-btn { width: 36px; }
  .cxt .cxt__menu-item { height: 40px; }
  .cxt .cxt__seg button { height: 32px; }
  .cxt .cxt__chip-x { width: 24px; height: 24px; }
}

@keyframes cxt-in { from { opacity: 0; transform: translateY(6px); } }
@keyframes cxt-slide { from { opacity: 0; transform: translateY(-8px); } }
@keyframes cxt-pop { from { opacity: 0; transform: translateY(-4px) scale(0.97); } }
@keyframes cxt-draw { to { stroke-dashoffset: 0; } }
@keyframes cxt-fade { to { opacity: 1; } }
@keyframes cxt-spin { to { transform: rotate(360deg); } }

@media (prefers-reduced-motion: reduce) {
  .cxt *, .cxt *::before, .cxt *::after { animation-duration: 1ms !important; animation-delay: 0ms !important; transition-duration: 1ms !important; }
  .cxt__spin[data-spinning] { animation: none; }
}
</style>
