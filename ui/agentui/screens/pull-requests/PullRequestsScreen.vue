<script lang="ts">
import type { ShellGroup, ShellNavItem, ShellUser } from '../app-shell/shell'

const TABS = [{ value: 'open', label: 'Open' }, { value: 'needs', label: 'Needs you' }, { value: 'closed', label: 'Closed' }] as const
type Tab = typeof TABS[number]['value']
const CHECKS = [{ id: 'passing', label: 'Passing' }, { id: 'failing', label: 'Failing' }, { id: 'running', label: 'Running' }]
/** The skeleton's titles and labels, in px */
const GRAY = [[280, 120], [220, 120], [280, 120], [220, 120], [280, 120], [220, 120], [280, 120], [220, 120]]
/** How long a new pull request takes to come in */
const FRESH_MS = 1100
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useId, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import AgentMark from '../../agents/agent-branches/AgentMark.vue'
import Avatar from '../../data-display/avatar/Avatar.vue'
import Badge from '../../data-display/badge/Badge.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import type { FilterValue } from '../../inputs/filter-menu/FilterMenu.vue'
import TextField from '../../inputs/text-field/TextField.vue'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'
import FilterButton from '../decisions/FilterButton.vue'
import CheckMark from './CheckMark.vue'
import PrGraph from './PrGraph.vue'
import { ROW, checkState, checkText, labelTone, layoutGraph, reviewOf, reviewersOf, type GraphNode, type PrPerson, type PullRequest } from './pulls'
import { PLAY, SAMPLE, SAMPLE_PEOPLE } from './sample'

const props = withDefaults(defineProps<{
  /** Newest first; left out, a sample repository plays */
  pullRequests?: PullRequest[]
  /** Everyone who opens or reviews; the id "you" is the person looking */
  people?: PrPerson[]
  /** The repository on top */
  repo?: string
  workspace?: string
  user?: ShellUser
  loading?: boolean
  /** No pull requests yet */
  empty?: boolean
}>(), { repo: 'web' })

const emit = defineEmits<{
  /** A row was opened, with a click or Enter */
  open: [pr: PullRequest]
  /** New pull request */
  new: []
  /** A sidebar item, by its label */
  navigate: [label: string]
}>()

const uid = useId()
const sample = shallowRef(SAMPLE)
const all = computed(() => {
  if (props.loading || props.empty) return []
  const seen = new Set<string>()
  return (props.pullRequests ?? sample.value).filter(p => !seen.has(p.id) && seen.add(p.id))
})
const people = computed(() => new Map((props.people ?? (props.pullRequests ? [] : SAMPLE_PEOPLE)).map(p => [p.id, p])))
const person = (id: string): PrPerson => people.value.get(id) ?? { id, name: id === 'you' ? 'You' : id }

/* ---------- Tabs, filter and search ---------- */

const tab = ref<Tab>('open')
const query = ref('')
const filter = ref<FilterValue>({})
const isOpen = (p: PullRequest) => p.state === 'open' || p.state === 'draft'
const openCount = computed(() => all.value.filter(isOpen).length)
const needs = computed(() => all.value.filter(p => reviewOf(p).needsYou).length)
const tabs = computed(() => TABS.map(t => ({ ...t, controls: `${uid}-table`, ...(t.value === 'needs' && needs.value && { count: needs.value }) })))

const groups = computed(() => {
  const authors = [...new Set(all.value.map(p => p.author))].map(id => ({ id, label: person(id).name }))
  const labels = [...new Set(all.value.flatMap(p => p.label ?? []))].map(l => ({ id: l, label: l }))
  return [
    { id: 'status', label: 'Status', options: [{ id: 'open', label: 'Ready' }, { id: 'draft', label: 'Draft' }] },
    { id: 'author', label: 'Author', options: authors.sort((a, b) => a.label.localeCompare(b.label)) },
    { id: 'label', label: 'Label', options: labels },
    { id: 'checks', label: 'Checks', options: CHECKS },
  ].filter(g => g.options.length)
})
const narrowed = computed(() => !!query.value.trim() || Object.values(filter.value).some(v => v.length))
function shows(p: PullRequest) {
  if (tab.value === 'closed' ? isOpen(p) : !isOpen(p)) return false
  if (tab.value === 'needs' && !reviewOf(p).needsYou) return false
  const has = (group: string, value?: string) => !filter.value[group]?.length || (value !== undefined && filter.value[group].includes(value))
  if (!has('status', p.state) || !has('author', p.author) || !has('label', p.label) || !has('checks', checkState(p))) return false
  const q = query.value.trim().toLowerCase()
  return !q || `${p.title} #${p.number} ${p.branch} ${p.label ?? ''} ${person(p.author).name}`.toLowerCase().includes(q)
}
const nodes = computed(() => layoutGraph(all.value.filter(shows)))
function showAll() {
  query.value = ''
  filter.value = {}
}

/* ---------- New ones grow in ---------- */

const fresh = ref(new Set<string>())
const live = ref('')
let freshTimer: ReturnType<typeof setTimeout> | undefined
const timers: ReturnType<typeof setTimeout>[] = []
watch(all, (list, before) => {
  const known = new Set(before.map(p => p.id))
  const added = list.filter(p => !known.has(p.id))
  // A whole new list is not news
  if (!before.length || !added.length || added.length === list.length) return
  fresh.value = new Set(added.map(p => p.id))
  live.value = added.map(p => `New pull request #${p.number}: ${p.title}`).join('. ')
  clearTimeout(freshTimer)
  freshTimer = setTimeout(() => (fresh.value = new Set()), FRESH_MS)
}, { flush: 'pre' })

onMounted(() => {
  if (props.pullRequests || props.loading || props.empty) return
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    sample.value = PLAY.reduce((list, [, step]) => step(list), sample.value)
    return
  }
  for (const [ms, step] of PLAY) timers.push(setTimeout(() => (sample.value = step(sample.value)), ms))
})
onBeforeUnmount(() => {
  timers.forEach(clearTimeout)
  clearTimeout(freshTimer)
})

/* ---------- Rows ---------- */

const over = ref<string>()
const lit = computed(() => (nodes.value.some(n => n.stack === over.value) ? over.value : undefined))
const body = useTemplateRef<HTMLElement>('body')

function rowName(n: GraphNode) {
  const p = n.pr
  return `#${p.number} ${p.title}, by ${person(p.author).name}, ${reviewOf(p).label}, ${p.branch} into ${p.base ?? 'main'}`
}
function onRowKey(e: KeyboardEvent, n: GraphNode) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === 'Enter') {
    if (!e.repeat) emit('open', n.pr)
  }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const rows = body.value?.querySelectorAll<HTMLElement>('.prs-row')
    rows?.[Math.max(0, Math.min(rows.length - 1, n.row + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus()
  }
  else return
  e.preventDefault()
}

const nav = computed<ShellNavItem[]>(() => [
  { label: 'Overview', icon: 'i-hugeicons-home-03' },
  { label: 'Code', icon: 'i-hugeicons-code-square' },
  { label: 'Pull requests', icon: 'i-hugeicons-git-pull-request', ...(openCount.value && { count: openCount.value }) },
  { label: 'Issues', icon: 'i-hugeicons-alert-circle' },
  { label: 'Actions', icon: 'i-hugeicons-play' },
])
const sideGroups = computed<ShellGroup[]>(() => [
  { label: 'Repositories', items: [...new Set([props.repo, ...(props.pullRequests ? [] : ['web', 'api', 'mobile'])])].map(label => ({ label, icon: 'i-hugeicons-git-branch' })) },
  { label: 'You', items: [
    { label: 'Review requests', icon: 'i-hugeicons-inbox' },
    { label: 'Releases', icon: 'i-hugeicons-tag-01' },
    { label: 'Settings', icon: 'i-hugeicons-settings-01' },
  ] },
])
const isEmpty = computed(() => !props.loading && !all.value.length)
</script>

<template>
  <AppShell active="Pull requests" :workspace="workspace" :user="user" :nav="nav" :groups="sideGroups" :side-cards="false" @navigate="emit('navigate', $event)">
    <div class="prs flex h-full min-h-0 flex-col text-[13px]">
      <header class="prs-top flex h-12 shrink-0 items-center justify-between gap-3 pr-3">
        <h1 class="m-0 flex min-w-0 items-center gap-1.5 text-[13px]/5 font-medium">
          <span class="truncate text-(--as-muted)">{{ repo }}</span>
          <span class="text-(--as-faint)" aria-hidden="true">/</span>
          <span class="shrink-0 text-(--as-ink)">Pull requests</span>
        </h1>
        <button type="button" class="prs-new" :disabled="loading" aria-label="New pull request" @click="emit('new')">
          <UIcon name="i-hugeicons-add-01" class="size-4 shrink-0" /><span class="prs-new-word">New pull request</span>
        </button>
      </header>

      <div class="prs-bar flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2.5" :inert="loading || undefined">
        <SegmentedControl v-model="tab" class="prs-tabs" :data-dim="loading || undefined" size="lg" kind="tabs" motion="slide" aria-label="Which pull requests" :options="tabs" />
        <div class="prs-tools flex min-h-8 min-w-0 items-center gap-2">
          <FilterButton v-if="!loading && !isEmpty" v-model="filter" flat :groups="groups" />
          <TextField v-model="query" size="sm" class="prs-search" type="search" clearable placeholder="Search pull requests" aria-label="Search pull requests">
            <template #prefix>
              <UIcon name="i-hugeicons-search-01" class="size-4" />
            </template>
          </TextField>
        </div>
      </div>

      <div v-if="isEmpty" class="grid min-h-0 flex-1 place-items-center overflow-y-auto px-5 pb-3">
        <EmptyState icon="i-hugeicons-git-pull-request" title="No pull requests yet" text="Push a branch and open one. It shows up here with its checks and reviews." class="prs-empty">
          <template #action>
            <button type="button" class="prs-second" @click="emit('new')">
              <UIcon name="i-hugeicons-add-01" class="size-3.5" />New pull request
            </button>
          </template>
        </EmptyState>
      </div>

      <div v-else class="prs-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
        <div :id="`${uid}-table`" role="table" aria-label="Pull requests" :aria-busy="loading || undefined" :aria-rowcount="loading ? undefined : nodes.length + 1">
          <div role="rowgroup" class="prs-head sticky top-0 z-2">
            <div role="row" class="prs-grid h-9 text-xs font-medium text-(--as-muted)">
              <span class="flex items-center gap-[3px] ps-1.5 text-[11px]"><UIcon name="i-hugeicons-git-branch" class="size-3 shrink-0" aria-hidden="true" /><span aria-hidden="true">main</span></span>
              <span role="columnheader" class="px-2.5">Pull request</span>
              <span role="columnheader" class="prs-c-checks px-2.5">Checks</span>
              <span role="columnheader" class="prs-c-review px-2.5">Review</span>
              <span role="columnheader" class="prs-c-size px-2.5">Changes</span>
              <span role="columnheader" class="px-2.5 text-end">Updated</span>
            </div>
          </div>

          <div v-if="loading" class="relative" aria-label="Loading pull requests">
            <svg class="prs-graph text-(--as-faint) opacity-50" width="58" :height="GRAY.length * ROW" aria-hidden="true">
              <path :d="`M14 ${ROW / 2}V${GRAY.length * ROW - ROW / 2}`" stroke="currentColor" stroke-dasharray="1.5 4" />
              <circle v-for="(_, i) in GRAY" :key="i" cx="14" :cy="i * ROW + ROW / 2" r="2" fill="currentColor" />
            </svg>
            <div v-for="([title, label], i) in GRAY" :key="i" class="prs-grid h-11">
              <span />
              <span class="flex min-w-0 items-center gap-2 px-2.5"><Skeleton :width="20" :height="20" radius="50%" /><Skeleton class="shrink" :width="title" :height="10" /><Skeleton class="prs-c-label shrink" :width="label" :height="10" /></span>
              <span class="prs-c-checks px-2.5"><Skeleton :width="44" :height="10" /></span>
              <span class="prs-c-review px-2.5"><Skeleton :width="90" :height="18" /></span>
              <span class="prs-c-size px-2.5"><Skeleton :width="70" :height="10" /></span>
              <span class="flex justify-end px-2.5"><Skeleton :width="24" :height="10" /></span>
            </div>
          </div>

          <div v-else ref="body" role="rowgroup" class="relative" :data-pushing="fresh.size || undefined" @pointerleave="over = undefined">
            <PrGraph :nodes="nodes" :fresh="fresh" :lit="lit" :newest="tab === 'open' && !narrowed" />
            <div
              v-for="n in nodes"
              :key="n.pr.id"
              role="row"
              class="prs-row"
              tabindex="0"
              :data-fresh="fresh.has(n.pr.id) || undefined"
              :aria-label="rowName(n)"
              :aria-rowindex="n.row + 2"
              @click="emit('open', n.pr)"
              @keydown.self="onRowKey($event, n)"
              @pointerenter="over = $event.pointerType === 'mouse' ? n.stack : undefined"
            >
              <div class="prs-grid prs-cells h-11">
                <span />
                <span role="cell" class="flex min-w-0 items-center gap-2 px-2.5">
                  <span v-if="person(n.pr.author).agent" class="prs-agent" :title="person(n.pr.author).name"><AgentMark :id="n.pr.author" :size="11" :color="person(n.pr.author).color" /></span>
                  <Avatar v-else :size="20" :name="person(n.pr.author).name" :src="person(n.pr.author).avatar" :title="person(n.pr.author).name" />
                  <span class="truncate font-medium text-(--as-strong)" :title="n.pr.title" dir="auto">{{ n.pr.title }}</span>
                  <Badge v-if="n.pr.label" class="prs-c-label shrink-0" :tone="labelTone(n.pr.label)">
                    {{ n.pr.label }}
                  </Badge>
                  <span class="shrink-0 text-xs text-(--as-muted) tabular-nums" dir="ltr">#{{ n.pr.number }}</span>
                  <span v-if="n.crowded" class="prs-c-label shrink-0 text-xs text-(--as-muted)">on #{{ n.crowded.number }}</span>
                </span>
                <span role="cell" class="prs-c-checks flex items-center gap-1.5 px-2.5 text-xs text-(--as-muted) tabular-nums">
                  <CheckMark :pr="n.pr" />
                  <span dir="ltr" :class="(!checkState(n.pr) || checkState(n.pr) === 'passing') && 'sr-only'">{{ checkText(n.pr) }}</span>
                </span>
                <span role="cell" class="prs-c-review flex items-center justify-between gap-2 px-2.5">
                  <Badge :key="reviewOf(n.pr).label" class="prs-review shrink-0" :tone="reviewOf(n.pr).tone" :icon="reviewOf(n.pr).icon">
                    {{ reviewOf(n.pr).label }}
                  </Badge>
                  <span v-if="n.pr.reviewers?.length" class="prs-faces flex shrink-0">
                    <Avatar v-for="r in reviewersOf(n.pr).slice(0, 3)" :key="r.id" :size="20" :name="person(r.id).name" :src="person(r.id).avatar" :kind="person(r.id).agent ? 'agent' : 'person'" :color="person(r.id).color" :title="person(r.id).name" />
                  </span>
                </span>
                <span role="cell" class="prs-c-size flex items-center gap-1.5 px-2.5 text-xs tabular-nums" dir="ltr">
                  <span v-if="n.pr.additions !== undefined" class="text-(--prs-green)">+{{ n.pr.additions }}</span>
                  <span v-if="n.pr.deletions !== undefined" class="text-(--prs-red)">−{{ n.pr.deletions }}</span>
                </span>
                <span role="cell" class="px-2.5 text-end text-xs text-(--as-muted) tabular-nums">{{ n.pr.updated }}</span>
              </div>
            </div>
          </div>
          <p v-if="!loading && !nodes.length" class="m-0 flex h-24 items-center justify-center gap-2 text-(--as-muted)">
            {{ narrowed ? 'Nothing found' : tab === 'needs' ? 'Nothing waits on you' : 'Nothing here yet' }}
            <button v-if="narrowed" type="button" class="prs-link" @click="showAll">
              Show all
            </button>
          </p>
        </div>
      </div>
      <p class="sr-only" role="status" aria-live="polite">
        {{ live }}
      </p>
    </div>
  </AppShell>
</template>

<style>
.prs {
  container: prs / inline-size;
  --prs-pad: 20px;
  --prs-cols: 58px minmax(0, 1fr) 92px 204px 120px 72px;
  --prs-green: #1e8a4f;
  --prs-red: #c4320a;
  --prs-blue: #0070d6;
}
.prs-top { padding-inline-start: var(--prs-pad); }
.prs-bar, .prs-scroll { padding-inline: var(--prs-pad); }
.prs-bar { padding-block: 4px 12px; }
.prs-tabs { --segc-line: transparent !important; margin: -2px; }
.prs-tabs .segc-count { min-width: 0 !important; padding: 0 !important; font-size: 12px !important; background: none !important; box-shadow: none !important; color: var(--as-muted) !important; }
.prs-tabs[data-dim] { opacity: 0.4; }
.prs-search { width: 220px; }
.prs-new { display: flex; flex: none; align-items: center; justify-content: center; gap: 6px; height: 28px; padding: 0 10px 0 8px; border-radius: 6px; background: var(--as-ink); color: var(--as-card); font-size: 13px; line-height: 20px; font-weight: 500; cursor: pointer; transition: background-color 140ms; }
.prs-new:hover { background: color-mix(in srgb, var(--as-ink) 88%, transparent); }
.prs-new:disabled { opacity: 0.5; pointer-events: none; }
.prs-second { display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; border-radius: 6px; background: var(--as-card); box-shadow: var(--as-shadow-card); color: var(--as-ink); font-size: 13px; font-weight: 500; cursor: pointer; }
.prs-second:hover { background: color-mix(in srgb, var(--as-ink) 4%, var(--as-card)); }
.prs-link { border-radius: 4px; color: var(--as-text); font-size: 12px; cursor: pointer; }
.prs-link:hover { color: var(--as-ink); }
.prs-empty { width: 100%; max-width: 478px; }

.prs-grid { display: grid; grid-template-columns: var(--prs-cols); align-items: center; padding-inline-end: 6px; }
.prs-head { background: var(--as-main); box-shadow: inset 0 -1px 0 var(--as-line-strong); }
.prs-row { display: grid; border-radius: 8px; cursor: pointer; transition: background-color 120ms; }
.prs-row:hover { background: var(--as-hover); }
.prs-row:focus-visible { outline-offset: -2px !important; }
.prs-agent { display: grid; flex: none; place-items: center; width: 20px; height: 20px; border-radius: 5px; background: var(--as-card); box-shadow: 0 0 0 0.5px var(--as-line-strong); }
.prs-faces > * + * { margin-inline-start: -5px; }
.prs-faces > *:not(:last-child) { mask: radial-gradient(circle 11.5px at calc(100% + 5px) 50%, transparent 98%, #000); }
.prs-faces:dir(rtl) > *:not(:last-child) { mask: radial-gradient(circle 11.5px at -5px 50%, transparent 98%, #000); }
.prs-review { animation: prs-fade 260ms ease backwards; }
@keyframes prs-fade { from { opacity: 0; } }

.prs-row[data-fresh] { animation: prs-open 260ms var(--as-ease) backwards; }
.prs-row[data-fresh] .prs-cells { animation: prs-focus 360ms 180ms var(--as-ease) backwards; }
@keyframes prs-open { from { height: 0; } to { height: 44px; } }
@keyframes prs-focus { from { opacity: 0; filter: blur(5px); } }

@container prs (max-width: 860px) {
  .prs-c-size, .prs-faces { display: none; }
  .prs-grid { --prs-cols: 58px minmax(0, 1fr) 92px 150px 72px; }
}
@container prs (max-width: 640px) {
  .prs-c-checks { display: none; }
  .prs-grid { --prs-cols: 58px minmax(0, 1fr) 150px 72px; }
}
@container prs (max-width: 520px) {
  .prs-c-review, .prs-c-label, .prs-new-word { display: none; }
  .prs-grid { --prs-cols: 58px minmax(0, 1fr) 72px; }
  .prs-top, .prs-bar, .prs-scroll { --prs-pad: 12px; }
  .prs-new { width: 34px; padding: 0; }
  .prs-tools { width: 100%; }
  .prs-search { flex: 1; width: auto; }
}
/* The shell's own button takes the corner below 900px */
.as-root[data-narrow] .prs-top { padding-left: 52px; }
@media (hover: none) and (pointer: coarse) {
  .prs-new, .prs-second { min-width: 44px; height: 44px; }
  .prs-top { height: 56px; }
  .prs-tabs { --segc-h: 44px !important; }
  .prs-search { --tfc-h: 44px !important; }
}
@media (prefers-reduced-motion: reduce) {
  .prs-review, .prs-row[data-fresh], .prs-row[data-fresh] .prs-cells { animation: none; }
}
</style>
