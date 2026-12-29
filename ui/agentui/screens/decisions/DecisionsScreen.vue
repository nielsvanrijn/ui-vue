<script lang="ts">
import type { ShellGroup, ShellNavItem, ShellUser } from '../app-shell/shell'

const NAV: ShellNavItem[] = [
  { label: 'Home', icon: 'i-hugeicons-home-03' },
  { label: 'Decisions', icon: 'i-hugeicons-inbox' },
  { label: 'Tasks', icon: 'i-hugeicons-task-daily-01' },
  { label: 'Memory', icon: 'i-hugeicons-ai-brain-01' },
]
const GROUPS: ShellGroup[] = [{ label: 'Workspace', items: [{ label: 'Settings', icon: 'i-hugeicons-settings-01' }] }]
/** The list and the item share the screen from this width */
const NARROW = 680
/** How long the button shows what happened, and how long the item then takes to leave */
const SENT_MS = 640
const LEAVE_MS = 200

interface Decided { answer: DecisionAnswer, word: string, at: number }
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import AgentMark from '../../agents/agent-branches/AgentMark.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import TextField from '../../inputs/text-field/TextField.vue'
import type { FilterValue } from '../../inputs/filter-menu/FilterMenu.vue'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'
import AnswerBar from './AnswerBar.vue'
import CodeContent from './CodeContent.vue'
import DocumentContent from './DocumentContent.vue'
import EmailContent from './EmailContent.vue'
import FilterButton from './FilterButton.vue'
import ImagesContent from './ImagesContent.vue'
import { KIND, ago, contentIcon, contentLabel, type DecisionAnswer, type DecisionDraft, type DecisionItem, type DecisionKind } from './decisions'
import { sampleItems } from './sample'

const props = defineProps<{
  /** What waits on you, in the order it shows; answers stay with their id when it changes */
  items?: DecisionItem[]
  /** The item open at the start, by id */
  defaultSelected?: string
  workspace?: string
  user?: ShellUser
  loading?: boolean
  /** Nothing asked yet */
  empty?: boolean
}>()

const emit = defineEmits<{
  /** You answered; the screen itself sends nothing */
  decide: [item: DecisionItem, answer: DecisionAnswer]
  /** An answer was taken back */
  undo: [item: DecisionItem]
  /** A sidebar item, by its label */
  navigate: [label: string]
}>()

const uid = useId()
const root = useTemplateRef<HTMLElement>('root')
const bar = useTemplateRef<InstanceType<typeof AnswerBar>>('bar')
const scroller = useTemplateRef<HTMLElement>('scroller')

const start = Date.now()
const now = ref(start)

/* ---------- Items, search and filter ---------- */

const all = computed(() => {
  if (props.empty || props.loading) return []
  const seen = new Set<string>()
  return (props.items ?? sampleItems(start)).filter(i => !seen.has(i.id) && seen.add(i.id))
})
const answers = ref<Record<string, Decided>>({})
/** Answered ids, the last one first */
const order = ref<string[]>([])

const query = ref('')
const filter = ref<FilterValue>({})
const filterGroups = computed(() => {
  const kinds = [...new Set(all.value.flatMap(i => i.content.map(c => c.type)))]
  const agents = [...new Map(all.value.map(i => [i.agent.id, i.agent.name]))]
  return [
    { id: 'type', label: 'Type', options: (Object.keys(KIND) as DecisionKind[]).filter(k => kinds.includes(k)).map(k => ({ id: k, label: KIND[k].label })) },
    { id: 'agent', label: 'Agent', options: agents.map(([id, label]) => ({ id, label })) },
  ].filter(g => g.options.length)
})
const filtering = computed(() => !!query.value.trim() || Object.values(filter.value).some(v => v.length))
function matches(i: DecisionItem) {
  const { type = [], agent = [] } = filter.value
  const q = query.value.trim().toLowerCase()
  return (!type.length || i.content.some(c => type.includes(c.type)))
    && (!agent.length || agent.includes(i.agent.id))
    && (!q || `${i.question} ${i.context ?? ''} ${i.agent.name}`.toLowerCase().includes(q))
}
function showAll() {
  query.value = ''
  filter.value = {}
}

const openItems = computed(() => all.value.filter(i => !answers.value[i.id]))
const openRows = computed(() => openItems.value.filter(matches))
const decidedRows = computed(() => order.value.flatMap(id => all.value.filter(i => i.id === id)).filter(matches))
const rows = computed(() => [...openRows.value, ...decidedRows.value])

const selected = ref<string | null>(all.value.some(i => i.id === props.defaultSelected) ? props.defaultSelected! : all.value[0]?.id ?? null)
const current = computed(() => all.value.find(i => i.id === selected.value))
const decided = computed(() => (current.value ? answers.value[current.value.id] : undefined))
const position = computed(() => openRows.value.findIndex(i => i.id === selected.value))
// The row Tab stops at: the open one, or the first when that is filtered out
const tabRow = computed(() => (rows.value.some(i => i.id === selected.value) ? selected.value : rows.value[0]?.id))
watch(all, (items) => {
  if (!items.some(i => i.id === selected.value)) selected.value = openItems.value[0]?.id ?? null
})

/* ---------- What you did to each item so far ---------- */

const drafts = ref<Record<string, DecisionDraft>>({})
const blank = (): DecisionDraft => ({ tab: 0, note: '', rejected: [] })
const draft = computed(() => (selected.value && drafts.value[selected.value]) || blank())
function edit(patch: Partial<DecisionDraft>) {
  if (!selected.value) return
  drafts.value = { ...drafts.value, [selected.value]: { ...draft.value, ...patch } }
}
const tabs = computed(() => current.value?.content.map((c, i) => ({ value: String(i), label: contentLabel(c), icon: contentIcon(c), controls: `${uid}-panel` })) ?? [])
const tab = computed(() => Math.min(draft.value.tab, Math.max(0, tabs.value.length - 1)))
const content = computed(() => current.value?.content[tab.value])

const picks = (i: DecisionItem) => i.content.find(c => c.type === 'images' && c.mode === 'pick')
function pickedIn(i: DecisionItem) {
  const c = picks(i)
  return c?.type === 'images' ? drafts.value[i.id]?.image ?? c.recommended ?? c.images[0]?.id : undefined
}

/* ---------- Answer and undo ---------- */

const sending = ref<{ id: string, verdict: DecisionAnswer['verdict'], leaving: boolean }>()
const live = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
let finish: (() => void) | undefined
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function decide(verdict: DecisionAnswer['verdict']) {
  const item = current.value
  if (!item || decided.value || sending.value) return
  const d = draft.value
  const note = d.note.trim()
  if (verdict === 'changes' && !note) return
  const mail = item.content.find(c => c.type === 'email')
  const image = pickedIn(item)
  const doc = item.content.some(c => c.type === 'document')
  const answer: DecisionAnswer = {
    verdict,
    ...(note && { note }),
    ...(image && { image }),
    ...(mail?.type === 'email' && { email: { to: mail.to, subject: mail.subject, body: d.body ?? mail.body } }),
    ...(doc && { rejected: [...d.rejected] }),
  }
  const pick = picks(item)
  const picked = verdict === 'primary' && pick?.type === 'images' && pick.images.find(i => i.id === image)?.label
  const word = verdict === 'changes' ? 'Asked for changes' : `${item[verdict].done}${picked ? `: ${picked}` : ''}`

  sending.value = { id: item.id, verdict, leaving: false }
  emit('decide', item, answer)
  finish = () => {
    clearTimeout(timer)
    finish = undefined
    settle(item, { answer, word, at: Date.now() })
  }
  timer = setTimeout(() => {
    if (sending.value) sending.value.leaving = true
    timer = setTimeout(() => finish?.(), reduced() ? 0 : LEAVE_MS)
  }, SENT_MS)
}
function settle(item: DecisionItem, done: Decided) {
  const at = Math.max(0, openRows.value.findIndex(i => i.id === item.id))
  const stayed = selected.value === item.id
  now.value = Date.now()
  answers.value = { ...answers.value, [item.id]: done }
  order.value = [item.id, ...order.value.filter(id => id !== item.id)]
  sending.value = undefined
  if (stayed) selected.value = (openRows.value[at] ?? openRows.value[at - 1] ?? openItems.value[0])?.id ?? null
  const left = openItems.value.length
  live.value = `${done.word}. ${left ? `${left} left.` : 'All decided.'}`
  if (stayed) focusHeading()
}
function undo(id = order.value[0]) {
  finish?.()
  id ??= order.value[0]
  const item = all.value.find(i => i.id === id)
  if (!item) return
  const { [item.id]: _, ...rest } = answers.value
  answers.value = rest
  order.value = order.value.filter(x => x !== item.id)
  selected.value = item.id
  emit('undo', item)
  live.value = `Taken back: ${item.question}`
  focusHeading()
}
onBeforeUnmount(() => clearTimeout(timer))

/* ---------- Moving around ---------- */

const reading = ref(!!props.defaultSelected)
const width = ref(1000)
const narrow = computed(() => width.value < NARROW)

watch(selected, () => scroller.value?.scrollTo({ top: 0 }), { flush: 'post' })

function focusHeading() {
  nextTick(() => root.value?.querySelector<HTMLElement>('[data-dcs-heading]')?.focus({ preventScroll: true }))
}
function focusRow(id: string | null | undefined) {
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id ?? '')}"]`)?.focus())
}
function open(id: string, into = false) {
  finish?.()
  selected.value = id
  if (narrow.value) reading.value = true
  if (into || narrow.value) focusHeading()
}
function back() {
  reading.value = false
  focusRow(tabRow.value)
}
function step(by: number) {
  // An answer on its way already moves to the next one
  if (finish) {
    finish()
    if (by > 0) return
  }
  const i = rows.value.findIndex(r => r.id === selected.value)
  const to = rows.value[i < 0 ? 0 : i + by]
  if (!to) return
  const inItem = root.value?.querySelector('.dcs-item')?.contains(document.activeElement)
  const inList = root.value?.querySelector('.dcs-rows')?.contains(document.activeElement)
  selected.value = to.id
  if (inItem) focusHeading()
  else if (inList) focusRow(to.id)
}
const stepEnd = (by: number) => {
  const i = rows.value.findIndex(r => r.id === selected.value)
  return i >= 0 && !rows.value[i + by]
}

function onListKey(e: KeyboardEvent) {
  const from = (e.target as HTMLElement).closest<HTMLElement>('[data-row]')?.dataset.row
  if (from === undefined || e.metaKey || e.ctrlKey || e.altKey) return
  const n = rows.value.length
  const i = rows.value.findIndex(r => r.id === from)
  const to = { ArrowDown: Math.min(n - 1, i + 1), ArrowUp: Math.max(0, i - 1), Home: 0, End: n - 1 }[e.key]
  if (to === undefined) return
  e.preventDefault()
  const id = rows.value[to]!.id
  if (!narrow.value) open(id)
  focusRow(id)
}
function onSearchKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    focusRow(rows.value[0]?.id)
  }
}

const typing = (el: HTMLElement) => (el.tagName === 'INPUT' && (el as HTMLInputElement).type !== 'range') || el.tagName === 'TEXTAREA' || el.isContentEditable
// On the document, so the keys also work with nothing focused; other parts of the page keep theirs
function onKey(e: KeyboardEvent) {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return
  const t = e.target as HTMLElement
  if (t !== document.body && !root.value?.contains(t)) return
  if (!root.value?.offsetParent || document.querySelector('[data-reka-popper-content-wrapper], [role="dialog"][data-state="open"]')) return
  if (e.key === 'Escape') {
    if (typing(t) && t.closest('.dcs-item')) focusHeading()
    else if (typing(t)) focusRow(tabRow.value)
    else if (t.closest('.dcs-item') || (narrow.value && reading.value)) back()
    else return
    e.preventDefault()
    return
  }
  if (typing(t) || props.loading) return
  const key = e.key.toLowerCase()
  const item = current.value
  if (key === 'j' || key === 'k') step(key === 'j' ? 1 : -1)
  else if (key === '/') {
    if (narrow.value) reading.value = false
    nextTick(() => root.value?.querySelector<HTMLInputElement>('.dcs-search input')?.focus())
  }
  else if (key === 'z') {
    if (!e.repeat && (order.value.length || finish)) undo()
  }
  // On a phone the list hides the item, so its keys rest
  else if (!item || decided.value || (narrow.value && !reading.value)) return
  else if (key === 'a' || key === 'd') {
    if (!e.repeat) decide(key === 'a' ? 'primary' : draft.value.note.trim() ? 'changes' : 'secondary')
  }
  else if (key === 'r') bar.value?.focus()
  else if (/^[1-9]$/.test(key) && content.value?.type === 'images' && content.value.mode === 'pick' && content.value.images[+key - 1]) edit({ image: content.value.images[+key - 1]!.id })
  else return
  e.preventDefault()
}

/* ---------- Size, clock and the on-screen keyboard ---------- */

const covered = ref(0)
function onViewport() {
  const vv = window.visualViewport
  const el = root.value
  if (!vv || !el) return
  const writes = !!document.activeElement && el.contains(document.activeElement) && typing(document.activeElement as HTMLElement)
  covered.value = writes && matchMedia('(pointer: coarse)').matches ? Math.max(0, Math.round(el.getBoundingClientRect().bottom - vv.offsetTop - vv.height)) : 0
}
let observer: ResizeObserver | undefined
let ticker: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    if (entry) width.value = entry.contentRect.width
  })
  if (root.value) observer.observe(root.value)
  ticker = setInterval(() => (now.value = Date.now()), 30_000)
  document.addEventListener('keydown', onKey)
  window.visualViewport?.addEventListener('resize', onViewport)
  window.visualViewport?.addEventListener('scroll', onViewport)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  clearInterval(ticker)
  document.removeEventListener('keydown', onKey)
  window.visualViewport?.removeEventListener('resize', onViewport)
  window.visualViewport?.removeEventListener('scroll', onViewport)
})
</script>

<template>
  <AppShell
    active="Decisions"
    :workspace="workspace"
    :user="user"
    :nav="NAV.map(n => (n.label === 'Decisions' && openItems.length ? { ...n, count: openItems.length } : n))"
    :groups="GROUPS"
    :side-cards="false"
    @navigate="emit('navigate', $event)"
  >
    <div ref="root" class="dcs flex h-full min-h-0 text-[13px]" :data-reading="reading || undefined" :style="covered ? { paddingBottom: `${covered}px` } : undefined">
      <h1 class="sr-only">
        Decisions
      </h1>

      <!-- The list -->
      <nav class="dcs-list flex w-80 shrink-0 flex-col" aria-label="Decisions">
        <div class="dcs-line-b dcs-bar-top flex h-12 shrink-0 items-center gap-2 px-3">
          <TextField v-model="query" size="sm" class="dcs-search flex-1" type="search" clearable placeholder="Search decisions" aria-label="Search decisions" aria-keyshortcuts="/" @keydown="onSearchKey">
            <template #prefix>
              <UIcon name="i-hugeicons-search-01" class="size-4" />
            </template>
          </TextField>
          <FilterButton v-model="filter" :groups="filterGroups" />
        </div>
        <div v-if="loading" class="min-h-0 flex-1 overflow-hidden" aria-busy="true" aria-label="Loading decisions">
          <div v-for="w in [188, 212, 164, 200, 176]" :key="w" class="dcs-line-b flex h-[84px] gap-3 px-5 pt-3.5">
            <Skeleton :width="28" :height="28" :radius="7" />
            <span class="grid content-start gap-3"><Skeleton :width="w" :height="10" /><Skeleton :width="92" :height="8" /></span>
          </div>
        </div>
        <div v-else class="dcs-rows min-h-0 flex-1 overflow-y-auto" @keydown="onListKey">
          <p v-if="filtering && !rows.length && !empty" class="dcs-line-b m-0 flex h-12 items-center justify-between px-5 text-(--as-muted)">
            Nothing found
            <button type="button" class="dcs-ring rounded text-xs text-(--as-text) hover:text-(--as-ink)" @click="showAll">
              Show all
            </button>
          </p>
          <p v-else-if="!openItems.length" class="dcs-line-b m-0 flex h-12 items-center px-5 text-(--as-muted)">
            Nothing waits on you
          </p>
          <template v-for="g in [{ id: 'open', rows: openRows }, { id: 'done', rows: decidedRows }]" :key="g.id">
            <h2 v-if="g.id === 'done' && g.rows.length" class="dcs-line-b dcs-fade m-0 flex h-[45px] items-end px-5 pb-3 text-xs/4 font-normal text-(--as-muted)">
              Decided
            </h2>
            <ul v-if="g.rows.length" class="m-0 list-none p-0" :aria-label="g.id === 'open' ? 'Waiting on you' : 'Decided'">
              <li v-for="i in g.rows" :key="i.id" class="dcs-li grid" :data-done="g.id === 'done' || undefined" :data-leaving="(sending?.id === i.id && sending.leaving) || undefined">
                <div class="min-h-0 overflow-hidden">
                  <button
                    type="button"
                    class="dcs-row dcs-ring-in dcs-line-b flex w-full gap-3 px-5 pt-3.5 pb-3.5 text-start"
                    :data-row="i.id"
                    :aria-current="selected === i.id || undefined"
                    :tabindex="tabRow === i.id ? 0 : -1"
                    @click="open(i.id, $event.detail === 0)"
                  >
                    <span class="dcs-kind mt-px grid size-7 shrink-0 place-items-center rounded-[7px]" :data-kind="g.id === 'done' ? undefined : i.content[0]?.type" aria-hidden="true">
                      <UIcon :name="g.id === 'done' ? (answers[i.id]?.answer.verdict === 'primary' ? 'i-hugeicons-tick-02' : answers[i.id]?.answer.verdict === 'changes' ? 'i-hugeicons-pencil-edit-01' : 'i-hugeicons-cancel-01') : i.content[0] ? contentIcon(i.content[0]) : KIND.custom.icon" class="size-4" />
                    </span>
                    <span class="min-w-0 flex-1">
                      <span class="line-clamp-2 text-[13px]/[18px]" :class="g.id === 'done' ? 'text-(--as-muted)' : 'text-(--as-ink)'" :title="i.question" dir="auto">{{ i.question }}</span>
                      <span class="mt-0.5 flex min-w-0 items-center gap-2.5 text-xs/4 text-(--as-muted)">
                        <span class="truncate" dir="auto">{{ g.id === 'done' ? answers[i.id]?.word : i.agent.name }}</span>
                        <span class="flex shrink-0 items-center gap-1 tabular-nums"><UIcon name="i-hugeicons-clock-01" class="size-3" />{{ ago(now - (answers[i.id]?.at ?? i.at)) }}</span>
                      </span>
                    </span>
                  </button>
                </div>
              </li>
            </ul>
          </template>
        </div>
      </nav>

      <!-- The item -->
      <div v-if="loading" class="dcs-item flex min-w-0 flex-1 flex-col" aria-busy="true" aria-label="Loading">
        <div class="dcs-line-b flex h-12 shrink-0 items-center gap-2 px-5">
          <Skeleton :width="16" :height="16" :radius="4" /><Skeleton :width="128" :height="10" />
        </div>
        <div class="dcs-col">
          <Skeleton width="58%" :height="18" />
          <Skeleton class="mt-3" width="72%" :height="10" />
          <Skeleton class="mt-3" width="100%" :height="380" :radius="10" />
        </div>
      </div>

      <section v-else-if="current" class="dcs-item relative flex min-w-0 flex-1 flex-col" :aria-labelledby="`${uid}-q`">
        <header class="dcs-line-b dcs-item-top flex h-12 shrink-0 items-center gap-2 pr-3 pl-5">
          <button v-if="narrow" type="button" class="dcs-sq dcs-ring" aria-label="Back to the list" title="Back to the list (Esc)" @click="back">
            <UIcon name="i-hugeicons-arrow-left-01" class="size-[15px] rtl:-scale-x-100" />
          </button>
          <AgentMark :id="current.agent.id" class="mx-px" :color="current.agent.color" :size="14" />
          <span class="truncate leading-5 font-medium text-(--as-ink)" dir="auto">{{ current.agent.name }}</span>
          <span class="shrink-0 leading-5 text-(--as-muted) tabular-nums">{{ decided ? `decided ${ago(now - decided.at) === 'now' ? 'just now' : `${ago(now - decided.at)} ago`}` : `waiting ${ago(now - current.at) === 'now' ? 'since now' : ago(now - current.at)}` }}</span>
          <span class="ms-auto flex shrink-0 items-center gap-0.5">
            <span v-if="position >= 0 && !narrow" dir="ltr" class="me-2 text-xs/5 text-(--as-muted) tabular-nums" :aria-label="`${position + 1} of ${openRows.length}`">{{ position + 1 }} / {{ openRows.length }}</span>
            <button type="button" class="dcs-sq dcs-ring" aria-label="Previous" title="Previous (K)" aria-keyshortcuts="K" :aria-disabled="stepEnd(-1) || undefined" @click="step(-1)"><UIcon name="i-hugeicons-arrow-up-01" class="size-[15px]" /></button>
            <button type="button" class="dcs-sq dcs-ring" aria-label="Next" title="Next (J)" aria-keyshortcuts="J" :aria-disabled="stepEnd(1) || undefined" @click="step(1)"><UIcon name="i-hugeicons-arrow-down-01" class="size-[15px]" /></button>
          </span>
        </header>

        <div ref="scroller" class="dcs-scroll min-h-0 flex-1 overflow-y-auto">
          <div :key="current.id" class="dcs-col dcs-glide" :data-leaving="sending?.leaving || undefined">
            <h2 :id="`${uid}-q`" class="dcs-q m-0 font-medium text-(--as-ink) outline-none" tabindex="-1" data-dcs-heading dir="auto">
              {{ current.question }}
            </h2>
            <p v-if="current.context" class="m-0 mt-2 max-w-[640px] text-sm/[22px] text-(--as-text)" dir="auto">
              {{ current.context }}
            </p>
            <div v-if="tabs.length > 1" class="mt-[18px] -mb-3">
              <SegmentedControl
                class="dcs-tabs"
                kind="tabs"
                motion="slide"
                aria-label="What it is about"
                :options="tabs"
                :model-value="String(tab)"
                @update:model-value="edit({ tab: Number($event) })"
              />
            </div>
            <div :id="`${uid}-panel`" class="mt-6" :role="tabs.length > 1 ? 'tabpanel' : undefined" :aria-label="tabs.length > 1 ? tabs[tab]?.label : undefined">
              <EmailContent v-if="content?.type === 'email'" :content="content" :body="draft.body ?? content.body" :readonly="!!decided || !!sending" @update:body="edit({ body: $event })" />
              <CodeContent v-else-if="content?.type === 'code'" :content="content" />
              <ImagesContent v-else-if="content?.type === 'images'" :content="content" :label="current.question" :picked="pickedIn(current)" :readonly="!!decided || !!sending" @update:picked="edit({ image: $event })" />
              <DocumentContent v-else-if="content?.type === 'document'" :content="content" :rejected="draft.rejected" :readonly="!!decided || !!sending" @update:rejected="edit({ rejected: $event })" />
              <component :is="content.node" v-else-if="content?.type === 'custom'" />
            </div>
          </div>
        </div>

        <footer class="dcs-foot relative shrink-0">
          <div class="mx-auto max-w-[900px]">
            <div v-if="decided" class="dcs-fade flex items-center justify-between gap-4">
              <span class="flex min-w-0 items-center gap-2 text-(--as-ink)">
                <UIcon :name="decided.answer.verdict === 'secondary' ? 'i-hugeicons-cancel-01' : 'i-hugeicons-tick-02'" class="size-4 shrink-0 text-(--as-muted)" />
                <span class="truncate" dir="auto">{{ decided.word }}</span>
              </span>
              <button type="button" class="dcs-raised dcs-ring" title="Undo (Z)" aria-keyshortcuts="Z" @click="undo(current.id)">
                <UIcon name="i-hugeicons-rotate-ccw" class="size-[15px] text-(--as-muted)" />Undo
              </button>
            </div>
            <AnswerBar v-else ref="bar" :key="current.id" :item="current" :note="draft.note" :sent="sending?.id === current.id ? sending.verdict : undefined" @update:note="edit({ note: $event })" @answer="decide" />
          </div>
        </footer>
      </section>

      <div v-else class="dcs-item dcs-none relative grid min-w-0 flex-1 place-items-center px-6">
        <button v-if="narrow && !empty" type="button" class="dcs-sq dcs-ring absolute top-2.5 left-[42px]" aria-label="Back to the list" @click="back">
          <UIcon name="i-hugeicons-arrow-left-01" class="size-[15px] rtl:-scale-x-100" />
        </button>
        <EmptyState v-if="empty || !all.length" bare icon="i-hugeicons-inbox" title="No questions so far" text="When an agent wants your answer, the question comes in here, with everything it is about." class="max-w-[320px]" />
        <EmptyState v-else bare icon="i-hugeicons-tick-02" class="dcs-fade">
          <template #title>
            <span tabindex="-1" class="outline-none" data-dcs-heading>All decided</span>
          </template>
          <template #text>
            Your agents can go on. New questions come in here.
          </template>
          <template v-if="order.length" #action>
            <button type="button" class="dcs-raised dcs-ring" title="Undo the last one (Z)" aria-keyshortcuts="Z" @click="undo()">
              <UIcon name="i-hugeicons-rotate-ccw" class="size-[15px] text-(--as-muted)" />Undo the last one
            </button>
          </template>
        </EmptyState>
      </div>
      <p class="sr-only" role="status" aria-live="polite">
        {{ live }}
      </p>
    </div>
  </AppShell>
</template>

<style>
.dcs {
  container: dcs / inline-size;
  position: relative;
  box-sizing: border-box;
  --dcs-green: #1a7f4b;
  --dcs-green-soft: rgba(46, 160, 97, 0.1);
  --dcs-red: #b8323c;
  --dcs-red-soft: rgba(220, 60, 70, 0.08);
  --dcs-tok-word: #8a35d6;
  --dcs-tok-text: #006bbd;
  --dcs-field-edge: rgba(0, 0, 0, 0.28);
  --dcs-focus-solid: #2f7bea;
}
.dark .dcs {
  --dcs-green: #7dcf9f;
  --dcs-green-soft: rgba(95, 200, 138, 0.13);
  --dcs-red: #ff9a9f;
  --dcs-red-soft: rgba(255, 100, 110, 0.13);
  --dcs-tok-word: #c7a2f3;
  --dcs-tok-text: #7dc5fe;
  --dcs-field-edge: rgba(255, 255, 255, 0.3);
  --dcs-focus-solid: #4d8dff;
}
.dcs-list { box-shadow: inset -1px 0 0 var(--as-line); padding-inline-end: 1px; }
.dcs-list:dir(rtl) { box-shadow: inset 1px 0 0 var(--as-line); }
.dcs-line-b { box-shadow: inset 0 -0.5px 0 var(--as-line); }
/* The shell outlines everything focused; a heading only takes focus to be read out */
.dcs [data-dcs-heading]:focus-visible { outline: none !important; }
.dcs-list > :not(.dcs-bar-top) .dcs-line-b { box-shadow: inset 0 -1px 0 var(--as-line); }
.dcs-card { background: var(--as-card); box-shadow: var(--as-shadow-card); }
.dcs-ring:focus-visible { outline: 2px solid var(--as-focus); outline-offset: 1px; }
.dcs-ring-in:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }

.dcs-li { grid-template-rows: 1fr; transition: grid-template-rows 200ms ease-in-out, opacity 160ms; }
.dcs-li[data-leaving] { grid-template-rows: 0fr; opacity: 0; }
.dcs-li[data-done] { animation: dcs-unfold 320ms var(--as-ease) backwards; }
@keyframes dcs-unfold { from { grid-template-rows: 0fr; opacity: 0; } }
.dcs-row { cursor: pointer; transition: background-color 140ms; }
.dcs-row:hover { background: var(--as-hover); }
.dcs-row[aria-current] { background: var(--as-chip); }
.dcs-kind { --k: var(--as-muted); background: var(--as-chip); color: var(--k); }
.dcs-kind[data-kind] { background: color-mix(in srgb, var(--k) 12%, transparent); }
.dcs-kind[data-kind="email"] { --k: #0190fe; }
.dcs-kind[data-kind="code"] { --k: #a651f0; }
.dcs-kind[data-kind="images"] { --k: #ee3e9e; }
.dcs-kind[data-kind="document"] { --k: #f28a2e; }
.dcs-kind[data-kind="custom"] { --k: #13b3a0; }
.dark .dcs-kind[data-kind="email"] { --k: #4fb0fe; }
.dark .dcs-kind[data-kind="code"] { --k: #b98af0; }
.dark .dcs-kind[data-kind="document"] { --k: #f2a15c; }

.dcs-sq { display: grid; place-items: center; flex: none; width: 28px; height: 28px; border-radius: 6px; background: var(--as-card); box-shadow: var(--as-shadow-card); color: var(--as-muted); cursor: pointer; transition: color 140ms; }
.dcs-sq:hover { color: var(--as-ink); }
.dcs-sq[aria-disabled] { color: var(--as-faint); cursor: default; }
.dcs-raised { display: flex; flex: none; align-items: center; gap: 7px; height: 32px; padding: 0 12px; border-radius: 8px; background: var(--as-card); box-shadow: var(--as-shadow-card); color: var(--as-ink); font-size: 13px; line-height: 20px; font-weight: 500; cursor: pointer; }
.dcs-raised:hover { background: color-mix(in srgb, var(--as-ink) 4%, var(--as-card)); }

.dcs-col { box-sizing: border-box; width: 100%; max-width: 980px; margin: 0 auto; padding: 36px 40px 28px; }
.dcs-q { font-size: 22px; line-height: 30px; text-wrap: balance; }
.dcs-glide { animation: dcs-glide 340ms var(--as-ease) backwards; transition: opacity 180ms, filter 180ms; }
.dcs-glide[data-leaving] { opacity: 0; filter: blur(6px); }
@keyframes dcs-glide { from { opacity: 0; filter: blur(4px); transform: translateY(10px); } }
.dcs-fade { animation: dcs-fade 260ms ease backwards; }
@keyframes dcs-fade { from { opacity: 0; } }
.dcs-tabs { --segc-line: transparent !important; --segc-px: 8px !important; --segc-gap: 6px !important; --segc-icon: 14px !important; font-weight: 400 !important; margin-inline-start: -2px; }

.dcs-foot { z-index: 2; padding: 0 40px max(16px, env(safe-area-inset-bottom)); background: var(--as-main); }
.dcs-foot::before { content: ""; position: absolute; inset: -24px 0 100%; background: linear-gradient(to top, var(--as-main), transparent); pointer-events: none; }

/* The shell's own button takes the corner below 900px */
.as-root[data-narrow] .dcs-bar-top { padding-left: 44px; }
@container dcs (max-width: 679px) {
  .dcs-list { width: 100%; box-shadow: none; padding: 0; }
  .dcs-item { display: none; }
  .dcs[data-reading] .dcs-list { display: none; }
  .dcs[data-reading] .dcs-item { display: flex; }
  .dcs[data-reading] .dcs-none { display: grid; }
  .as-root[data-narrow] .dcs-item-top { padding-left: 42px; padding-right: 8px; }
  .dcs-col { padding: 24px 16px 28px; }
  .dcs-q { font-size: 20px; line-height: 28px; }
  .dcs-foot { padding-inline: 16px; }
}
@media (hover: none) and (pointer: coarse) {
  .dcs-row:hover:not([aria-current]) { background: none; }
  .dcs-sq { width: 44px; height: 44px; }
  .dcs-raised { height: 44px; }
  .dcs-bar-top, .dcs-item-top { height: 56px; }
  .dcs-search { --tfc-h: 44px !important; }
  .dcs-tabs { --segc-line: transparent !important; --segc-h: 44px !important; }
}
@media (prefers-reduced-motion: reduce) {
  .dcs-li, .dcs-li[data-done], .dcs-glide, .dcs-fade { animation: none; transition: none; }
  .dcs-glide[data-leaving] { filter: none; }
}
</style>
