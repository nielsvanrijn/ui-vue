<script lang="ts">
import type { ShellGroup, ShellNavItem } from '../app-shell/shell'

const NAV: ShellNavItem[] = [
  { label: 'Thread', icon: 'i-hugeicons-bubble-chat' },
  { label: 'Inbox', icon: 'i-hugeicons-inbox', count: 5 },
  { label: 'Tasks', icon: 'i-hugeicons-task-done-01' },
  { label: 'Memory', icon: 'i-hugeicons-ai-brain-01' },
]
const GROUPS: ShellGroup[] = [{
  label: 'Workspace',
  items: [
    { label: 'Schedules', icon: 'i-hugeicons-calendar-03' },
    { label: 'Activity', icon: 'i-hugeicons-note-01' },
    { label: 'Usage', icon: 'i-hugeicons-analytics-01' },
    { label: 'Permissions', icon: 'i-hugeicons-shield-01' },
    { label: 'Settings', icon: 'i-hugeicons-settings-01' },
  ],
}]
type Filter = 'all' | 'auto' | 'approved' | 'undone'
const FILTERS: Filter[] = ['all', 'auto', 'approved', 'undone']
const PREVIEW_LINES = 6
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import { useWorkArea } from '../app-shell/shell'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Button from '../../buttons/button/Button.vue'
import {
  DEFAULT_LABELS, SAMPLE_APPS, clockTime, dayLabel, left, sampleActivity, since,
  type ActivityApp, type ActivityItem, type ActivityLabels,
} from './activity'

const props = withDefaults(defineProps<{
  apps?: ActivityApp[]
  /** Everything it did; shown newest first. Pass a stable array */
  items?: ActivityItem[]
  /** The step open on the right at the start */
  defaultSelected?: string | null
  labels?: Partial<ActivityLabels>
  loading?: boolean
  empty?: boolean
}>(), { defaultSelected: 'a1' })

const emit = defineEmits<{
  undo: [item: ActivityItem]
  openTask: [task: string]
  select: [id: string]
  navigate: [label: string]
}>()

const L = computed(() => ({ ...DEFAULT_LABELS, ...props.labels }))
const appList = computed(() => props.apps ?? SAMPLE_APPS)
const appOf = (id: string) => appList.value.find(a => a.id === id)

// Fixed at setup so server and client agree; clock times wait for the client's time zone
const now = ref(Date.now())
const mounted = ref(false)
const sample = sampleActivity(now.value)
const undoneHere = ref(new Set<string>())
const list = computed(() => (props.empty ? [] : (props.items ?? sample))
  .map(i => (undoneHere.value.has(i.id) ? { ...i, undone: true } : i))
  .sort((a, b) => b.at - a.at))

/* ---------- Filter and search ---------- */

const filter = ref<Filter>('all')
const query = ref('')
const match = (i: ActivityItem, f: Filter) => f === 'all' || (f === 'undone' ? !!i.undone : i.by === f)
const counts = computed(() => Object.fromEntries(FILTERS.map(f => [f, list.value.filter(i => match(i, f)).length])) as Record<Filter, number>)
const shown = computed(() => {
  const q = query.value.trim().toLowerCase()
  return list.value.filter(i => match(i, filter.value) && (!q || `${i.text} ${i.task ?? ''} ${appOf(i.app)?.name ?? ''}`.toLowerCase().includes(q)))
})
const days = computed(() => {
  const out: { label: string, items: ActivityItem[] }[] = []
  for (const i of shown.value) {
    const label = mounted.value ? dayLabel(i.at, now.value) : (now.value - i.at < 20 * 3_600_000 ? 'Today' : 'Earlier')
    const last = out.at(-1)
    if (last?.label === label) last.items.push(i)
    else out.push({ label, items: [i] })
  }
  return out
})
const filterName = (f: Filter) => ({ all: L.value.all, auto: L.value.auto, approved: L.value.approved, undone: L.value.undone })[f]

/* ---------- Selection and the work area ---------- */

const selected = ref<string | null>(props.defaultSelected)
const current = computed(() => list.value.find(i => i.id === selected.value))
const stepTab = { id: 'step', title: 'Step', icon: 'i-hugeicons-file-02' }
const wa = useWorkArea({ tabs: [stepTab], newTab: false }, !!props.defaultSelected)
function syncTab() {
  const title = current.value?.text ?? 'Step'
  stepTab.title = title
  wa.tabs.value = wa.tabs.value.map(t => (t.id === 'step' ? { ...t, title } : t))
}
watch(current, syncTab, { immediate: true })
function select(id: string) {
  selected.value = id
  syncTab()
  wa.show('step')
  emit('select', id)
}

/* ---------- Undo ---------- */

const undoing = ref(new Set<string>())
const announce = ref('')
const canUndo = (i: ActivityItem) => !!i.undo && !i.undone && !i.final && i.undo.until > now.value
function undo(i: ActivityItem) {
  if (!canUndo(i)) return
  undoing.value = new Set([...undoing.value, i.id])
  undoneHere.value = new Set([...undoneHere.value, i.id])
  announce.value = `${L.value.undone}: ${i.text}`
  setTimeout(() => (undoing.value = new Set([...undoing.value].filter(x => x !== i.id))), 700)
  emit('undo', { ...i, undone: true })
}

/* ---------- Keyboard ---------- */

const root = useTemplateRef<HTMLElement>('root')
const search = useTemplateRef<HTMLInputElement>('search')
function rows() {
  return [...(root.value?.querySelectorAll<HTMLElement>('.aga-main') ?? [])]
}
function onListKey(e: KeyboardEvent) {
  const all = rows()
  const at = all.indexOf(document.activeElement as HTMLElement)
  const k = e.key.toLowerCase()
  if (k === 'j' || e.key === 'ArrowDown') {
    e.preventDefault()
    all[Math.min(all.length - 1, at + 1)]?.focus()
  }
  else if (k === 'k' || e.key === 'ArrowUp') {
    e.preventDefault()
    if (at <= 0) search.value?.focus()
    else all[at - 1]?.focus()
  }
  else if (k === 'u' && !e.metaKey && !e.ctrlKey) {
    const id = (document.activeElement as HTMLElement | null)?.dataset.id ?? selected.value
    const item = list.value.find(i => i.id === id)
    if (item) undo(item)
  }
}
function onRootKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement
  if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(t.tagName) && !t.isContentEditable) {
    e.preventDefault()
    search.value?.focus()
  }
}
function onSearchKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && query.value) {
    e.preventDefault()
    query.value = ''
  }
  else if (e.key === 'ArrowDown') {
    e.preventDefault()
    rows()[0]?.focus()
  }
}
function onTabKey(e: KeyboardEvent) {
  const i = FILTERS.indexOf(filter.value)
  const next = e.key === 'ArrowRight' ? FILTERS[(i + 1) % FILTERS.length] : e.key === 'ArrowLeft' ? FILTERS[(i + FILTERS.length - 1) % FILTERS.length] : undefined
  if (!next) return
  e.preventDefault()
  filter.value = next
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-filter="${next}"]`)?.focus())
}

/* ---------- Labels ---------- */

function rowLabel(i: ActivityItem) {
  const who = i.by === 'auto' ? L.value.auto : L.value.approved
  return [mounted.value ? clockTime(i.at) : '', i.text, `in ${appOf(i.app)?.name ?? i.app}`, i.task && `for ${i.task}`, who, i.undone && L.value.undone].filter(Boolean).join(', ')
}
const previewOpen = ref(false)
watch(selected, () => (previewOpen.value = false))
const longPreview = computed(() => (current.value?.preview?.length ?? 0) > PREVIEW_LINES * 48)

/* ---------- Tab fill: slides to the picked filter once measured ---------- */

const tabs = useTemplateRef<HTMLElement>('tabs')
const fill = ref<{ x: number, w: number } | null>(null)
function measureFill() {
  const b = tabs.value?.querySelector<HTMLElement>(`[data-filter="${filter.value}"]`)
  if (b) fill.value = { x: b.offsetLeft, w: b.offsetWidth }
}
watch([filter, counts, () => props.loading], () => nextTick(measureFill))

let clock: ReturnType<typeof setInterval> | undefined
let ro: ResizeObserver | undefined
onMounted(() => {
  mounted.value = true
  clock = setInterval(() => (now.value = Date.now()), 30_000)
  measureFill()
  ro = new ResizeObserver(measureFill)
  if (tabs.value) ro.observe(tabs.value)
})
onBeforeUnmount(() => {
  clearInterval(clock)
  ro?.disconnect()
})
</script>

<template>
  <AppShell
    active="Activity"
    :nav="NAV"
    :groups="GROUPS"
    :side-cards="false"
    :work-area="wa"
    panel-title="Step"
    :panel-width="{ default: 400, min: 300, max: 560 }"
    @navigate="emit('navigate', $event)"
  >
    <div ref="root" class="aga @container flex h-full min-h-0 flex-col" @keydown="onRootKey">
      <header class="aga-head flex h-12 shrink-0 items-center gap-3 pr-3 pl-5">
        <h1 class="aga-title m-0 shrink-0 text-[13px]/5 font-medium text-(--as-ink)">
          {{ L.activity }}
        </h1>
        <div ref="tabs" class="aga-tabs relative flex min-w-0 gap-0.5" role="tablist" aria-label="Show" @keydown="onTabKey">
          <span v-if="fill" class="aga-fill absolute top-0 left-0 h-7 rounded-md bg-(--as-chip)" :style="{ transform: `translateX(${fill.x}px)`, width: `${fill.w}px` }" aria-hidden="true" />
          <button
            v-for="f in FILTERS"
            :key="f"
            type="button"
            role="tab"
            class="aga-tab relative flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2"
            :class="[filter === f ? 'text-(--as-ink)' : 'text-(--as-muted) hover:text-(--as-ink)', filter === f && !fill && 'bg-(--as-chip)']"
            :data-filter="f"
            :aria-selected="filter === f"
            aria-controls="aga-list"
            :tabindex="filter === f ? 0 : -1"
            @click="filter = f"
          >
            {{ filterName(f) }}
            <span class="aga-tab-count text-xs text-(--as-faint) tabular-nums">{{ loading ? '' : counts[f] }}</span>
          </button>
        </div>
        <label class="aga-search ml-auto flex h-7 w-[220px] shrink items-center gap-1.5 rounded-md px-2 text-(--as-faint)">
          <UIcon name="i-hugeicons-search-01" class="size-3.5 shrink-0" />
          <input
            ref="search"
            v-model="query"
            type="search"
            :placeholder="L.search"
            :aria-label="L.search"
            aria-keyshortcuts="/"
            aria-controls="aga-list"
            class="h-full min-w-0 flex-1 bg-transparent text-[13px] text-(--as-ink) outline-none placeholder:text-(--as-faint)"
            @keydown="onSearchKey"
          >
        </label>
      </header>
      <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

      <div class="min-h-0 flex-1 overflow-auto">
        <!-- Loading -->
        <div v-if="loading" class="grid gap-4 px-2 pt-2.5 pb-10" aria-busy="true">
          <section v-for="d in [4, 3]" :key="d" class="grid gap-1">
            <div class="aga-day flex h-8 items-center rounded-[10px] px-3">
              <Skeleton :width="64" :height="10" />
            </div>
            <div v-for="i in d" :key="i" class="flex h-14 items-center gap-3 pl-3">
              <Skeleton :width="34" :height="10" />
              <Skeleton :width="26" :height="26" :radius="7" />
              <span class="grid flex-1 gap-2">
                <Skeleton :width="`${40 + (i * 17) % 30}%`" :height="10" />
                <Skeleton :width="`${20 + (i * 7) % 12}%`" :height="8" />
              </span>
            </div>
          </section>
        </div>

        <!-- Nothing at all -->
        <div v-else-if="!list.length" class="grid h-full place-items-center px-6 pb-12">
          <EmptyState title="Nothing yet" text="Every step your agent takes in your apps shows up here – what it did, who let it and whether you can take it back." icon="i-hugeicons-note-01" class="max-w-[420px]">
            <template #action>
              <Button size="sm" variant="secondary" icon="i-hugeicons-shield-01" @click="emit('navigate', 'Permissions')">
                Set permissions
              </Button>
            </template>
          </EmptyState>
        </div>

        <div v-else id="aga-list" class="grid gap-4 px-2 pt-2.5 pb-10" @keydown="onListKey">
          <p v-if="!shown.length" class="m-0 px-3 py-6 text-center text-(--as-muted)">
            Nothing matches “{{ query }}”
          </p>
          <section v-for="d in days" :key="d.label" class="grid gap-1" :aria-label="d.label">
            <h2 class="aga-day m-0 flex h-8 items-center gap-2 rounded-[10px] px-3 text-[12.5px] font-medium text-(--as-ink)">
              {{ d.label }}
              <span class="aga-count rounded-md px-[5px] text-[11.5px]/[18px] font-normal text-(--as-muted) tabular-nums">{{ d.items.length }}</span>
            </h2>
            <ul class="m-0 grid list-none gap-0.5 p-0">
              <li
                v-for="i in d.items"
                :key="i.id"
                class="aga-row relative flex min-h-14 items-center gap-2 rounded-lg pr-2.5"
                :data-selected="selected === i.id || undefined"
                :data-undone="i.undone || undefined"
                :data-undoing="undoing.has(i.id) || undefined"
              >
                <button
                  type="button"
                  class="aga-main flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg py-2 pl-3 text-left"
                  :data-id="i.id"
                  :aria-current="selected === i.id || undefined"
                  :aria-label="rowLabel(i)"
                  aria-keyshortcuts="U"
                  @click="select(i.id)"
                >
                  <span class="w-[38px] shrink-0 text-xs text-(--as-faint) tabular-nums">{{ mounted ? clockTime(i.at) : '' }}</span>
                  <span class="aga-tile size-[26px]" :data-tile="appOf(i.app)?.tile ? '' : undefined" :style="{ background: appOf(i.app)?.tile }" aria-hidden="true">
                    <UIcon :name="appOf(i.app)?.logo ?? appOf(i.app)?.icon ?? 'i-hugeicons-grid'" class="size-4" :class="appOf(i.app)?.tile && 'text-white'" />
                  </span>
                  <span class="grid min-w-0 flex-1">
                    <span class="aga-text truncate text-[13px]/5 text-(--as-ink)" :title="i.text"><span class="aga-sentence relative">{{ i.text }}</span></span>
                    <span class="flex min-w-0 items-center gap-[5px] text-xs/4 text-(--as-muted)">
                      <span class="flex shrink-0 items-center gap-1.5"><span class="aga-dot" :data-by="i.by" aria-hidden="true" />{{ i.by === 'auto' ? L.auto : L.approved }}</span>
                      <span v-if="i.task" class="truncate text-(--as-faint)">· {{ i.task }}</span>
                    </span>
                  </span>
                </button>
                <span class="aga-undo-cell flex w-[84px] shrink-0 justify-end">
                  <span v-if="i.undone" class="aga-undone rounded px-1.5 text-[11px]/[14px] text-(--as-muted)">{{ L.undone }}</span>
                  <button v-else-if="canUndo(i)" type="button" class="aga-btn flex h-[26px] items-center gap-1.5 rounded-[7px] pr-2.5 pl-2 text-[12.5px] font-medium text-(--as-ink)" aria-keyshortcuts="U" :aria-label="`${L.undo}: ${i.text}`" :title="i.undo!.how" @click="undo(i)">
                    <UIcon name="i-hugeicons-arrow-turn-backward" class="size-3.5 text-(--as-muted)" /><span class="aga-undo-label">{{ L.undo }}</span>
                  </button>
                  <span v-else class="flex items-center gap-1 text-xs text-(--as-faint)" :title="i.final">
                    <UIcon name="i-hugeicons-circle-lock-02" class="size-3" />{{ L.final }}
                  </span>
                </span>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>

    <template #tab-step>
      <div v-if="loading" class="grid gap-5 p-1" aria-busy="true">
        <div class="flex gap-3">
          <Skeleton :width="36" :height="36" :radius="7" />
          <span class="grid flex-1 gap-2"><Skeleton width="70%" :height="12" /><Skeleton width="40%" :height="9" /></span>
        </div>
        <Skeleton v-for="i in 3" :key="i" :width="`${80 - i * 12}%`" :height="10" />
        <Skeleton width="100%" :height="96" :radius="10" />
      </div>
      <p v-else-if="!current" class="m-0 grid flex-1 place-items-center px-1 py-6 text-center text-(--as-muted)">
        Open a step to see what happened
      </p>
      <div v-else class="aga-panel flex flex-col gap-[22px] px-1 pt-1 pb-4 text-[13px]" :aria-label="current.text">
        <div class="flex items-start gap-3">
          <span class="aga-tile size-9" :data-tile="appOf(current.app)?.tile ? '' : undefined" :style="{ background: appOf(current.app)?.tile }" aria-hidden="true">
            <UIcon :name="appOf(current.app)?.logo ?? appOf(current.app)?.icon ?? 'i-hugeicons-grid'" class="size-5" :class="appOf(current.app)?.tile && 'text-white'" />
          </span>
          <span class="grid min-w-0 gap-0.5">
            <h2 class="m-0 text-[15px]/[22px] font-medium text-(--as-ink)" :class="current.undone && 'line-through decoration-(--as-muted)'">{{ current.text }}</h2>
            <span class="truncate text-xs/4 text-(--as-muted)">{{ [appOf(current.app)?.name, appOf(current.app)?.account].filter(Boolean).join(' · ') }}</span>
          </span>
        </div>

        <dl class="m-0 grid gap-0.5">
          <div class="grid h-7 grid-cols-[68px_1fr] items-center">
            <dt class="text-xs text-(--as-muted)">
              When
            </dt>
            <dd class="m-0 flex min-w-0 items-center gap-1.5 text-(--as-ink)">
              {{ mounted ? `${dayLabel(current.at, now)} ${clockTime(current.at)}` : '' }}
              <span class="truncate text-(--as-faint)">· {{ since(now - current.at) }}</span>
            </dd>
          </div>
          <div v-if="current.task" class="grid h-7 grid-cols-[68px_1fr] items-center">
            <dt class="text-xs text-(--as-muted)">
              Task
            </dt>
            <dd class="m-0 flex min-w-0 items-center gap-1.5 text-(--as-ink)">
              <span class="truncate">{{ current.task }}</span>
              <button type="button" class="aga-link grid size-6 place-items-center rounded-md" :aria-label="`Open task: ${current.task}`" @click="emit('openTask', current.task!); emit('navigate', 'Tasks')">
                <UIcon name="i-hugeicons-arrow-right-01" class="size-3.5" />
              </button>
            </dd>
          </div>
          <div v-if="current.cost" class="grid h-7 grid-cols-[68px_1fr] items-center">
            <dt class="text-xs text-(--as-muted)">
              Cost
            </dt>
            <dd class="m-0 text-(--as-ink) tabular-nums">
              {{ current.cost }}
            </dd>
          </div>
        </dl>

        <section v-if="current.details?.length || current.preview" class="grid gap-2" aria-label="What happened">
          <h3 class="m-0 text-xs/4 font-medium text-(--as-muted)">
            What happened
          </h3>
          <div class="aga-card -mx-2 grid gap-2.5 rounded-[10px] px-3 py-2.5">
            <dl v-if="current.details?.length" class="m-0 grid gap-1">
              <div v-for="d in current.details" :key="d.label" class="grid grid-cols-[80px_1fr] gap-2 text-[13px]/5">
                <dt class="text-(--as-muted)">
                  {{ d.label }}
                </dt>
                <dd class="m-0 min-w-0 break-words text-(--as-ink)">
                  {{ d.value }}
                </dd>
              </div>
            </dl>
            <div v-if="current.preview" class="grid gap-1">
              <blockquote class="aga-preview m-0 pl-2.5 text-[13px]/5 text-(--as-text)" :class="!previewOpen && 'line-clamp-6'">
                {{ current.preview }}
              </blockquote>
              <button v-if="longPreview" type="button" class="justify-self-start text-xs text-(--as-muted) hover:text-(--as-ink)" @click="previewOpen = !previewOpen">
                {{ previewOpen ? 'Show less' : 'Show all' }}
              </button>
            </div>
          </div>
        </section>

        <section class="grid gap-2" aria-label="Why it could">
          <h3 class="m-0 text-xs/4 font-medium text-(--as-muted)">
            Why it could
          </h3>
          <div class="aga-card -mx-2 grid gap-1.5 rounded-[10px] px-3 py-2.5">
            <span class="flex items-center gap-1.5 text-xs font-medium text-(--as-ink)"><span class="aga-dot" :data-by="current.by" aria-hidden="true" />{{ current.by === 'auto' ? L.auto : L.approved }}</span>
            <p class="m-0 text-[13px]/5 text-(--as-text)">
              {{ current.by === 'approved' ? `You approved it ${current.approvedAt ? since(now - current.approvedAt) : 'before it ran'}` : 'A rule lets it do this without asking' }}
            </p>
            <p v-if="current.rule" class="aga-rule m-0 mt-0.5 flex items-center gap-1.5 pt-2 text-[12.5px] text-(--as-ink)">
              <UIcon name="i-hugeicons-shield-01" class="size-3.5 shrink-0 text-(--as-muted)" />
              <span class="truncate">{{ current.rule }}</span>
              <button type="button" class="aga-link ml-auto flex h-6 items-center gap-0.5 rounded-md pr-1 pl-1.5 text-xs" @click="emit('navigate', 'Permissions')">
                Permissions <UIcon name="i-hugeicons-arrow-right-01" class="size-3" />
              </button>
            </p>
          </div>
        </section>

        <section class="grid gap-2" aria-label="Taking it back">
          <h3 class="m-0 text-xs/4 font-medium text-(--as-muted)">
            Taking it back
          </h3>
          <div class="aga-card -mx-2 flex items-center gap-3 rounded-[10px] py-2.5 pr-2.5 pl-3">
            <template v-if="current.undone">
              <UIcon name="i-hugeicons-arrow-turn-backward" class="size-4 shrink-0 text-(--as-muted)" />
              <span class="text-(--as-ink)">Taken back – {{ current.undo?.how.charAt(0).toLowerCase() }}{{ current.undo?.how.slice(1) }}</span>
            </template>
            <template v-else-if="canUndo(current)">
              <span class="grid min-w-0 flex-1 text-xs/4">
                <span class="text-[13px]/5 text-(--as-ink)">{{ current.undo!.how }}</span>
                <span class="text-(--as-faint)">Possible for {{ left(current.undo!.until - now) }}</span>
              </span>
              <button type="button" class="aga-btn-dark flex h-7 shrink-0 items-center gap-1.5 rounded-[7px] pr-2.5 pl-2 font-medium" aria-keyshortcuts="U" @click="undo(current)">
                <UIcon name="i-hugeicons-arrow-turn-backward" class="size-3.5" />{{ L.undo }}
              </button>
            </template>
            <template v-else>
              <UIcon name="i-hugeicons-circle-lock-02" class="size-4 shrink-0 text-(--as-muted)" />
              <span class="grid min-w-0 text-xs/4">
                <span class="text-[13px]/5 text-(--as-ink)">{{ L.final }}</span>
                <span class="text-(--as-muted)">{{ current.final ?? 'The time to take it back has passed' }}</span>
              </span>
            </template>
          </div>
        </section>
      </div>
    </template>
  </AppShell>
</template>

<style>
.aga-head { box-shadow: inset 0 -0.5px 0 0 var(--as-line); }
.aga-day { background: color-mix(in srgb, var(--as-strong) 3%, var(--as-main)); }
.aga-count { background: var(--as-card); box-shadow: 0 0 0 0.5px var(--as-line); }
.aga-fill { transition: transform 380ms cubic-bezier(0.32, 0.72, 0, 1), width 380ms cubic-bezier(0.32, 0.72, 0, 1); }
.aga-tab { transition: color 200ms ease; }
.aga-search { background: var(--as-chip); transition: box-shadow 140ms ease, background-color 140ms ease; }
.aga-search:focus-within { background: var(--as-card); box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 2px 6px -1px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.05); }
.dark .aga-search:focus-within { box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 6px rgba(0, 0, 0, 0.4); }
.aga-row { transition: background-color 140ms ease; }
.aga-row:hover, .aga-row[data-selected] { background: var(--as-chip); }
.aga-row[data-selected] { background: var(--as-select); }
.aga-main:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }
.aga-tile {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  border-radius: 7px;
  background: #fff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.12);
}
.aga-tile[data-tile] { box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.16) inset, 0 1px 2px rgba(0, 0, 0, 0.12); }
.aga-dot { width: 6px; height: 6px; border-radius: 50%; background: #4fb0fe; }
.aga-dot[data-by="approved"] { background: #e6c24d; }
.aga-row[data-undone] .aga-dot { background: var(--as-faint); }
.aga-btn { background: var(--as-card); box-shadow: var(--as-shadow-card); transition: box-shadow 140ms ease, filter 140ms ease; }
.aga-btn:hover { box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 2px 4px rgba(0, 0, 0, 0.06); }
.aga-btn-dark { background: var(--as-ink); color: var(--as-card); transition: box-shadow 140ms ease, filter 140ms ease; }
.aga-btn-dark:hover { filter: brightness(1.15); }
.aga-undone { background: var(--as-chip); }
.aga-card { background: var(--as-card); box-shadow: 0 0 0 0.5px var(--as-line), 0 1px 2px rgba(0, 0, 0, 0.04); }
.aga-preview { box-shadow: inset 2px 0 0 0 var(--as-line-strong); }
.aga-rule { box-shadow: inset 0 0.5px 0 0 var(--as-line); }
.aga-link { color: var(--as-faint); transition: background-color 140ms ease, color 140ms ease; }
.aga-link:hover { background: var(--as-chip); color: var(--as-ink); }

/* Undone: a line draws through the sentence, then the words fade */
.aga-sentence { background: linear-gradient(var(--as-faint), var(--as-faint)) 0 55% / 0 1px no-repeat; transition: color 400ms 300ms; }
.aga-row[data-undone] .aga-sentence { color: var(--as-faint); background-size: 100% 1px; }
.aga-row[data-undoing] .aga-sentence { animation: aga-strike 520ms backwards; }
.aga-row[data-undoing] .aga-undone { animation: aga-pop 360ms cubic-bezier(0.23, 1, 0.32, 1) 360ms backwards; }
@keyframes aga-strike {
  0% { color: var(--as-ink); background-size: 0 1px; animation-timing-function: cubic-bezier(0.23, 1, 0.32, 1); }
  60% { color: var(--as-ink); background-size: 100% 1px; animation-timing-function: cubic-bezier(0.23, 1, 0.32, 1); }
}
@keyframes aga-pop { from { opacity: 0; transform: scale(0.8); } }
@media (prefers-reduced-motion: reduce) {
  .aga-row[data-undoing] .aga-sentence, .aga-row[data-undoing] .aga-undone { animation: none; }
  .aga-fill, .aga-tab, .aga-sentence { transition: none; }
}
/* Narrow shell: the header leaves room for the open buttons */
.as-root[data-narrow] .aga-head { padding: 0 calc(22px + var(--as-trail, 0px)) 0 calc(14px + var(--as-lead, 0px)); }
/* Narrow page: no time, wrapping rows, icon-only undo, the search folds to a button that opens over the filters */
@container (max-width: 560px) {
  .aga-main > span:first-child { display: none; }
  .aga-title { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .aga-tabs { overflow-x: auto; scrollbar-width: none; mask-image: linear-gradient(90deg, #000 85%, transparent); }
  .aga-tab-count { display: none; }
  .aga-search { width: 28px; padding: 0 7px; cursor: pointer; }
  .aga-search input { width: 0; flex: 0 0 0; }
  .aga-head:has(.aga-search :is(input:focus, input:not(:placeholder-shown))) .aga-tabs { display: none; }
  .aga-search:has(:is(input:focus, input:not(:placeholder-shown))) { flex: 1; width: auto; margin-left: 0; cursor: text; }
  .aga-search:has(:is(input:focus, input:not(:placeholder-shown))) input { width: auto; flex: 1 1 0; }
  .aga-text { white-space: normal; overflow: visible; }
  .aga-undo-cell { width: auto; }
  .aga-undo-label { display: none; }
  .aga-undo-cell .aga-btn { width: 28px; justify-content: center; padding: 0; }
}
</style>
