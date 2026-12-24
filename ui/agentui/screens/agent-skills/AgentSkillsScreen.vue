<script lang="ts">
import type { ShellGroup, ShellNavItem } from '../app-shell/shell'

const NAV: ShellNavItem[] = [
  { label: 'Thread', icon: 'i-hugeicons-bubble-chat' },
  { label: 'Inbox', icon: 'i-hugeicons-inbox', count: 5 },
  { label: 'Tasks', icon: 'i-hugeicons-left-to-right-list-bullet' },
  { label: 'Memory', icon: 'i-hugeicons-brain-02' },
  { label: 'Skills', icon: 'i-hugeicons-ai-magic' },
]
const GROUPS: ShellGroup[] = [{
  label: 'Workspace',
  items: [
    { label: 'Schedules', icon: 'i-hugeicons-calendar-03' },
    { label: 'Activity', icon: 'i-hugeicons-task-01' },
    { label: 'Usage', icon: 'i-hugeicons-analytics-01' },
    { label: 'Permissions', icon: 'i-hugeicons-shield-01' },
    { label: 'Settings', icon: 'i-hugeicons-settings-01' },
  ],
}]
// Install shows its ring at least this long, so it reads as a moment
const MIN_INSTALL = 1400
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import { useWorkArea, type WorkAreaTab } from '../app-shell/shell'
import NewSkillModal from './NewSkillModal.vue'
import { compact, DEFAULT_LABELS, sourceLabel, TONE_ICON, type Skill, type SkillLabels } from './skills'

const props = withDefaults(defineProps<{
  skills: Skill[]
  defaultSelected?: string | null
  /** Called with Install; a returned promise keeps the ring filling until it settles */
  onInstall?: (id: string) => void | Promise<unknown>
  labels?: SkillLabels
  active?: string
}>(), { defaultSelected: 'voice', active: 'Skills' })

const emit = defineEmits<{
  toggle: [id: string, enabled: boolean]
  remove: [id: string]
  create: [skill: Skill]
  select: [id: string]
  navigate: [label: string]
}>()

const L = computed(() => ({ ...DEFAULT_LABELS, ...props.labels }))
const list = ref<Skill[]>([...props.skills])
watch(() => props.skills, (v) => { list.value = [...v] })

const category = ref('All')
const ORDER = ['Writing', 'Research', 'Engineering', 'Data', 'Documents']
const categories = computed(() => ['All', ...[...new Set(list.value.map(s => s.category))].sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99))])
const query = ref('')
const match = (s: Skill) => {
  if (category.value !== 'All' && s.category !== category.value) return false
  const q = query.value.trim().toLowerCase()
  return !q || `${s.name} ${s.description} ${s.category} ${s.author ?? ''}`.toLowerCase().includes(q)
}
const installed = computed(() => list.value.filter(s => s.installed && match(s)))
const discover = computed(() => list.value.filter(s => !s.installed && match(s)))
const installedCount = computed(() => list.value.filter(s => s.installed).length)
const ordered = computed(() => [...installed.value, ...discover.value])

const selectedId = ref<string | null>(props.defaultSelected)
const current = computed(() => list.value.find(s => s.id === selectedId.value) ?? null)
const tab = { id: 'skill', title: 'Skill', icon: 'i-hugeicons-ai-magic' } satisfies WorkAreaTab
const wa = useWorkArea({ tabs: [tab], newTab: false }, !!props.defaultSelected)
watch(current, (s) => {
  tab.title = s?.name ?? 'Skill'
  tab.icon = s?.icon ?? 'i-hugeicons-ai-magic'
  for (const t of wa.tabs.value) {
    if (t.id === 'skill') {
      t.title = tab.title
      t.icon = tab.icon
    }
  }
}, { immediate: true })

function select(s: Skill) {
  selectedId.value = s.id
  wa.show('skill')
  emit('select', s.id)
}

function update(id: string, patch: Partial<Skill>) {
  list.value = list.value.map(s => (s.id === id ? { ...s, ...patch } : s))
}
const live = ref('')
function toggle(s: Skill) {
  const enabled = !s.enabled
  update(s.id, { enabled })
  live.value = `${s.name}: ${enabled ? 'On' : 'Off'}`
  emit('toggle', s.id, enabled)
}
function remove(s: Skill) {
  update(s.id, { installed: false, enabled: false })
  live.value = `${s.name}: Removed`
  emit('remove', s.id)
}

// Install: ring → check → the card moves to Installed
const installing = ref<Record<string, 'ring' | 'done'>>({})
const landed = ref<string | null>(null)
const timers: ReturnType<typeof setTimeout>[] = []
// The original compacts the header and page at 560px; the header sits outside any container
const tight = ref(false)
let ro: ResizeObserver | undefined
onMounted(() => {
  window.addEventListener('keydown', onGlobalKey)
  ro = new ResizeObserver(() => { tight.value = !!body.value && body.value.offsetWidth <= 560 })
  if (body.value) ro.observe(body.value)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  timers.forEach(clearTimeout)
  window.removeEventListener('keydown', onGlobalKey)
})
const wait = (ms: number) => new Promise(r => timers.push(setTimeout(r, ms)))
async function install(s: Skill) {
  if (installing.value[s.id]) return
  installing.value = { ...installing.value, [s.id]: 'ring' }
  live.value = `${L.value.installing} ${s.name}`
  await Promise.allSettled([wait(MIN_INSTALL), Promise.resolve(props.onInstall?.(s.id))])
  installing.value = { ...installing.value, [s.id]: 'done' }
  await wait(800)
  const { [s.id]: _, ...rest } = installing.value
  installing.value = rest
  update(s.id, { installed: true, enabled: true, uses: 0 })
  landed.value = s.id
  live.value = `${s.name}: ${L.value.done}`
  await nextTick()
  els.get(s.id)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}

// Roving focus through Installed, then Discover
const focusId = ref<string | null>(null)
const tabStop = computed(() => (ordered.value.some(s => s.id === focusId.value) ? focusId.value : (ordered.value.find(s => s.id === selectedId.value) ?? ordered.value[0])?.id))
const els = new Map<string, HTMLElement>()
function setEl(id: string, el: unknown) {
  if (el instanceof HTMLElement) els.set(id, el)
  else els.delete(id)
}
const body = useTemplateRef<HTMLElement>('body')
function columns() {
  const grid = body.value?.querySelector('ul')
  return grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 1
}
function onKey(e: KeyboardEvent, id: string) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const i = ordered.value.findIndex(s => s.id === id)
  const cols = columns()
  const step: Record<string, number> = { j: 1, k: -1, ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }
  if (!(e.key in step)) return
  e.preventDefault()
  const next = ordered.value[Math.max(0, Math.min(ordered.value.length - 1, i + step[e.key]!))]
  if (!next) return
  focusId.value = next.id
  els.get(next.id)?.focus()
}

// Search: / focuses, Esc clears, ↓ steps into the results
const search = useTemplateRef<HTMLInputElement>('search')
function onGlobalKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null
  if (e.key !== '/' || e.metaKey || e.ctrlKey || t?.closest('input, textarea, [contenteditable], [role="dialog"]')) return
  e.preventDefault()
  search.value?.focus()
}
function onSearchKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && query.value) {
    e.stopPropagation()
    query.value = ''
  }
  else if (e.key === 'ArrowDown' && ordered.value[0]) {
    e.preventDefault()
    focusId.value = ordered.value[0].id
    els.get(ordered.value[0].id)?.focus()
  }
}
const chips = useTemplateRef<HTMLElement>('chips')
function onChipKey(e: KeyboardEvent) {
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
  if (!d) return
  e.preventDefault()
  const all = categories.value
  category.value = all[(all.indexOf(category.value) + d + all.length) % all.length]!
  nextTick(() => chips.value?.querySelector<HTMLElement>('[tabindex="0"]')?.focus())
}

const creating = ref(false)
function create(s: Skill) {
  list.value = [...list.value, s]
  category.value = 'All'
  landed.value = s.id
  select(s)
  emit('create', s)
  nextTick(() => els.get(s.id)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
}
function browse() {
  category.value = 'All'
  query.value = ''
  nextTick(() => {
    const first = discover.value[0]
    if (!first) return
    focusId.value = first.id
    els.get(first.id)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    els.get(first.id)?.focus({ preventScroll: true })
  })
}

const chartMax = computed(() => Math.max(10, ...(current.value?.daily ?? [])))
function cardLabel(s: Skill) {
  const parts = [`${s.name}: ${s.description}`, sourceLabel(s)]
  if (s.installed) parts.push(s.enabled ? `ran ${s.uses ?? 0} times this week` : 'off')
  else if (s.installs) parts.push(`${compact(s.installs)} use it`)
  return parts.join('. ')
}
</script>

<template>
  <AppShell
    :active="active"
    :nav="NAV"
    :groups="GROUPS"
    :side-cards="false"
    :work-area="wa"
    panel-title="Skill"
    :panel-width="{ default: 380, min: 300, max: 540 }"
    :header="true"
    @navigate="emit('navigate', $event)"
  >
    <template #header-title>
      <h1 class="text-(--as-ink)">
        {{ L.skills }}
      </h1>
    </template>
    <template #header-actions>
      <label class="agk-search mr-2.5 flex h-7 w-[220px] items-center gap-1.5 rounded-md bg-(--as-chip) px-2 text-(--as-faint)" :class="tight && 'agk-search--tight'">
        <UIcon name="i-hugeicons-search-01" class="size-3.5 shrink-0" />
        <input
          ref="search"
          v-model="query"
          type="search"
          class="h-7 min-w-0 flex-1 bg-transparent text-(--as-ink) outline-none placeholder:text-(--as-faint)"
          :placeholder="L.search"
          :aria-label="L.search"
          aria-keyshortcuts="/"
          aria-controls="agk-list"
          dir="auto"
          @keydown="onSearchKey"
        >
      </label>
      <button type="button" class="agk-ring agk-new as-card flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-2 font-medium text-(--as-ink)" :class="tight && 'agk-new--tight'" :aria-label="L.newSkill" aria-haspopup="dialog" @click="creating = true">
        <UIcon name="i-hugeicons-plus-sign" class="size-3.5" /><span class="agk-new__label">{{ L.newSkill }}</span>
      </button>
    </template>

    <div class="agk">
      <div id="agk-list" ref="body" :class="tight && 'agk-tight'" class="mx-auto grid max-w-[752px] gap-7 px-4 pt-5 pb-10">
        <div ref="chips" class="-mx-4 -mt-1 -mb-3.5 flex gap-1 overflow-x-auto px-4 py-1 [scrollbar-width:none]" role="tablist" aria-label="Categories">
          <button
            v-for="c in categories"
            :key="c"
            type="button"
            role="tab"
            class="agk-ring agk-chip h-7 shrink-0 rounded-md px-2"
            :class="category === c ? 'bg-(--as-chip) text-(--as-ink)' : 'text-(--as-muted) hover:text-(--as-ink)'"
            :aria-selected="category === c"
            :tabindex="category === c ? 0 : -1"
            @click="category = c"
            @keydown="onChipKey"
          >
            {{ c }}
          </button>
        </div>

        <section :aria-label="L.installed">
          <h2 class="mb-2.5 flex items-center gap-2 leading-5 font-medium text-(--as-ink)">
            {{ L.installed }}<span :key="installedCount" class="agk-tick text-xs font-normal text-(--as-faint) tabular-nums">{{ installedCount }}</span>
          </h2>
          <p v-if="!installed.length" class="py-6 text-(--as-muted)">
            {{ query || category !== 'All' ? 'No installed skills match.' : 'No skills installed yet.' }}
          </p>
          <ul v-else class="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2.5">
            <li v-for="s in installed" :key="s.id" class="agk-card relative flex rounded-[10px]" :class="landed === s.id && 'agk-landed'" :data-off="!s.enabled || undefined">
              <button
                :ref="el => setEl(s.id, el)"
                type="button"
                class="agk-ring grid w-full content-start gap-1.5 rounded-[10px] px-3.5 py-3 text-left"
                :aria-label="cardLabel(s)"
                :aria-current="selectedId === s.id || undefined"
                :tabindex="tabStop === s.id ? 0 : -1"
                @click="select(s)"
                @focus="focusId = s.id"
                @keydown="onKey($event, s.id)"
              >
                <span class="flex h-6 min-w-0 items-center gap-2 pr-9">
                  <span class="agk-mark grid size-5 shrink-0 place-items-center rounded-[5px]" :data-tone="s.tone ?? 'blue'" aria-hidden="true"><UIcon :name="s.icon ?? TONE_ICON[s.category] ?? 'i-hugeicons-ai-magic'" class="size-3" /></span>
                  <span class="agk-name truncate leading-5 font-medium text-(--as-ink)" dir="auto">{{ s.name }}</span>
                </span>
                <span class="agk-desc line-clamp-2 text-[12.5px]/[18px] text-(--as-muted)" dir="auto">{{ s.description }}</span>
                <span class="mt-1 flex items-center gap-2">
                  <span class="h-[18px] truncate rounded-[5px] bg-(--as-chip) px-1.5 text-[11.5px]/[18px] text-(--as-muted)" dir="auto">{{ sourceLabel(s) }}</span>
                </span>
              </button>
              <span class="absolute top-3 right-3 flex h-6 items-center">
                <button
                  type="button"
                  role="switch"
                  class="agk-switch agk-ring relative h-4 w-[26px] rounded-[9px]"
                  :aria-checked="!!s.enabled"
                  :aria-label="s.name"
                  @click="toggle(s)"
                >
                  <span class="agk-knob absolute top-0.5 left-0.5 size-3 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.2)]" aria-hidden="true" />
                </button>
              </span>
            </li>
          </ul>
        </section>

        <section :aria-label="L.discover">
          <h2 class="flex items-center gap-2 leading-5 font-medium text-(--as-ink)">
            {{ L.discover }}<span class="agk-tick text-xs font-normal text-(--as-faint) tabular-nums">{{ list.filter(s => !s.installed).length }}</span>
          </h2>
          <p class="mb-2.5 text-[12.5px]/[18px] text-(--as-muted)">
            {{ L.discoverSub }}
          </p>
          <p v-if="!discover.length" class="py-6 text-(--as-muted)">
            {{ query || category !== 'All' ? 'Nothing to discover matches.' : 'You have every skill there is.' }}
          </p>
          <ul v-else class="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2.5">
            <li v-for="s in discover" :key="s.id" class="agk-card relative flex rounded-[10px]" :class="installing[s.id] === 'done' && 'agk-leaving'">
              <button
                :ref="el => setEl(s.id, el)"
                type="button"
                class="agk-ring grid w-full content-start gap-1.5 rounded-[10px] px-3.5 py-3 text-left"
                :aria-label="cardLabel(s)"
                :aria-current="selectedId === s.id || undefined"
                :tabindex="tabStop === s.id ? 0 : -1"
                @click="select(s)"
                @focus="focusId = s.id"
                @keydown="onKey($event, s.id)"
              >
                <span class="flex h-6 min-w-0 items-center gap-2 pr-9">
                  <span class="agk-mark grid size-5 shrink-0 place-items-center rounded-[5px]" :data-tone="s.tone ?? 'blue'" aria-hidden="true"><UIcon :name="s.icon ?? TONE_ICON[s.category] ?? 'i-hugeicons-ai-magic'" class="size-3" /></span>
                  <span class="truncate leading-5 font-medium text-(--as-ink)" dir="auto">{{ s.name }}</span>
                </span>
                <span class="line-clamp-2 text-[12.5px]/[18px] text-(--as-muted)" dir="auto">{{ s.description }}</span>
                <span class="mt-1 flex items-center justify-between gap-2">
                  <span class="h-[18px] truncate rounded-[5px] bg-(--as-chip) px-1.5 text-[11.5px]/[18px] text-(--as-muted)" dir="auto">{{ sourceLabel(s) }}</span>
                  <span v-if="s.installs" class="shrink-0 text-xs text-(--as-faint) tabular-nums">{{ compact(s.installs) }} use it</span>
                </span>
              </button>
              <button
                type="button"
                class="agk-install agk-ring absolute top-3 right-3 grid size-6 place-items-center rounded-md text-(--as-ink)"
                :data-state="installing[s.id] ?? 'idle'"
                :aria-label="installing[s.id] === 'ring' ? `${L.installing} ${s.name}` : `${L.install} ${s.name}`"
                :title="`${L.install} ${s.name}`"
                :disabled="!!installing[s.id]"
                @click="install(s)"
              >
                <svg v-if="installing[s.id] === 'ring'" class="size-4 -rotate-90" viewBox="0 0 16 16" aria-hidden="true">
                  <circle cx="8" cy="8" r="6" fill="none" stroke="var(--as-line-strong)" stroke-width="2" />
                  <circle class="agk-ring-fill" cx="8" cy="8" r="6" fill="none" stroke="var(--as-accent)" stroke-width="2" stroke-linecap="round" pathLength="1" />
                </svg>
                <UIcon v-else-if="installing[s.id] === 'done'" name="i-hugeicons-tick-02" class="agk-pop size-3.5 text-(--as-accent)" />
                <UIcon v-else name="i-hugeicons-plus-sign" class="size-3.5" />
              </button>
            </li>
          </ul>
        </section>
      </div>
      <span class="sr-only" aria-live="polite">{{ live }}</span>
    </div>

    <template #tab-skill>
      <div v-if="!current" class="grid flex-1 place-items-center text-(--as-muted)">
        No skill open
      </div>
      <div v-else :key="current.id" class="agk flex flex-col gap-7 px-2 pt-2 pb-6" :aria-label="current.name">
        <div class="flex items-center gap-3">
          <span class="agk-mark grid size-10 shrink-0 place-items-center rounded-[10px]" :data-tone="current.tone ?? 'blue'" aria-hidden="true"><UIcon :name="current.icon ?? 'i-hugeicons-ai-magic'" class="size-5" /></span>
          <span class="grid min-w-0">
            <h2 class="truncate text-[15px]/[22px] font-medium text-(--as-ink)" dir="auto">{{ current.name }}</h2>
            <span class="truncate text-xs/4 text-(--as-muted) tabular-nums">{{ sourceLabel(current) }}{{ current.version ? ` · v${current.version}` : '' }}</span>
          </span>
        </div>
        <p class="-mt-3.5 leading-5" dir="auto">
          {{ current.description }}
        </p>
        <div class="-mt-3 flex items-center gap-2">
          <template v-if="current.installed">
            <button type="button" class="agk-ring as-card flex h-7 items-center gap-1.5 rounded-md px-2.5 font-medium text-(--as-ink)" @click="toggle(current)">
              <span class="size-[7px] rounded-full" :class="current.enabled ? 'bg-(--as-accent)' : 'bg-(--as-faint)'" aria-hidden="true" />
              {{ current.enabled ? 'Turn off' : 'Turn on' }}
            </button>
            <button v-if="current.source !== 'builtin'" type="button" class="agk-ring flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-2 font-medium text-(--as-text) hover:bg-(--as-chip)" @click="remove(current)">
              <UIcon name="i-hugeicons-delete-02" class="size-3.5" />Remove
            </button>
          </template>
          <button v-else type="button" class="agk-ring agk-primary flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-2 font-medium" :disabled="!!installing[current.id]" @click="install(current)">
            <UIcon name="i-hugeicons-plus-sign" class="size-3.5" />{{ installing[current.id] ? L.installing : L.install }}
          </button>
        </div>

        <section v-if="current.installed && current.daily?.length" class="grid gap-2.5" aria-label="Runs">
          <h3 class="flex items-baseline justify-between text-xs/4 font-medium text-(--as-muted)">
            Runs<span class="font-normal text-(--as-faint) tabular-nums">{{ current.uses ?? 0 }}× this week</span>
          </h3>
          <div class="mt-2 grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-1.5" aria-hidden="true">
            <div class="-my-1.5 flex flex-col justify-between text-[11px]/3 text-(--as-faint) tabular-nums">
              <span>{{ chartMax }}</span><span>{{ chartMax / 2 }}</span><span>0</span>
            </div>
            <div class="agk-plot relative h-[72px]">
              <div class="absolute inset-0 flex items-end justify-between px-1">
                <span
                  v-for="(v, i) in current.daily"
                  :key="i"
                  class="agk-bar w-[9px] rounded-[3px_3px_1px_1px]"
                  :data-tone="current.tone ?? 'blue'"
                  :data-now="i >= current.daily.length - 7 || undefined"
                  :data-off="(current.installed && !current.enabled) || undefined"
                  :style="{ height: `${Math.max(2, (v / chartMax) * 72)}px`, animationDelay: `${i * 24}ms` }"
                />
              </div>
            </div>
            <span />
            <div class="flex justify-between px-0.5 text-[11px] text-(--as-faint)">
              <span>2 weeks ago</span><span>Today</span>
            </div>
          </div>
        </section>

        <section v-if="current.triggers?.length" class="grid gap-2.5" :aria-label="L.runsWhen">
          <h3 class="text-xs/4 font-medium text-(--as-muted)">
            {{ L.runsWhen }}
          </h3>
          <ul class="agk-well grid gap-2 rounded-[10px] px-3.5 py-3 text-(--as-ink)">
            <li v-for="t in current.triggers" :key="t" class="leading-5" dir="auto">
              “{{ t }}”
            </li>
          </ul>
        </section>

        <section v-if="current.steps?.length" class="grid gap-2.5" :aria-label="L.steps">
          <h3 class="text-xs/4 font-medium text-(--as-muted)">
            {{ L.steps }}
          </h3>
          <ol class="agk-well grid gap-2 rounded-[10px] px-3.5 py-3 text-(--as-ink)">
            <li v-for="(st, i) in current.steps" :key="st" class="flex items-start gap-2.5 leading-5">
              <span class="agk-n mt-px grid size-[18px] shrink-0 place-items-center rounded-full text-[11px] font-medium text-(--as-muted) tabular-nums" aria-hidden="true">{{ i + 1 }}</span>
              <span dir="auto">{{ st }}</span>
            </li>
          </ol>
        </section>

        <section v-if="current.needs?.length" class="grid gap-2.5" :aria-label="L.needs">
          <h3 class="text-xs/4 font-medium text-(--as-muted)">
            {{ L.needs }}
          </h3>
          <div class="flex items-start justify-between gap-2">
            <span class="flex flex-wrap gap-1.5">
              <span v-for="n in current.needs" :key="n" class="agk-need flex h-6 items-center gap-1.5 rounded-md pr-2 pl-1.5 text-[12.5px] text-(--as-ink)" dir="auto">
                <UIcon name="i-hugeicons-shield-01" class="size-3.5 text-(--as-muted)" />{{ n }}
              </span>
            </span>
            <button type="button" class="agk-ring flex h-6 shrink-0 items-center gap-0.5 rounded-md px-1.5 text-xs text-(--as-muted) hover:text-(--as-ink)" @click="emit('navigate', 'Permissions')">
              Permissions<UIcon name="i-hugeicons-arrow-right-01" class="size-3" />
            </button>
          </div>
        </section>

        <section v-if="current.usedIn?.length" class="grid gap-2.5" :aria-label="L.ranLately">
          <h3 class="text-xs/4 font-medium text-(--as-muted)">
            {{ L.ranLately }}
          </h3>
          <ul class="grid gap-2">
            <li v-for="u in current.usedIn" :key="u.task" class="flex items-center justify-between gap-3 leading-5">
              <span class="truncate text-(--as-ink)" dir="auto">{{ u.task }}</span>
              <span class="shrink-0 text-xs text-(--as-faint)">{{ u.at }}</span>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </AppShell>

  <NewSkillModal v-model:open="creating" @create="create" @browse="browse" />
</template>

<style>
.agk {
  --agk-ring: rgba(0, 0, 0, 0.08);
  --agk-well: #f6f6f6;
  --agk-off: #dadada;
  --agk-card-hover: #fbfbfb;
  --agk-ring-hover: rgba(0, 0, 0, 0.05);
  --agk-done: #e0f2ff;
  --agk-glow: rgba(1, 144, 254, 0.18);
  --agk-on: #0190fe;
}
:where(.dark, [data-theme="dark"]) .agk {
  --agk-ring: rgba(255, 255, 255, 0.09);
  --agk-well: #222225;
  --agk-off: #3c3c3f;
  --agk-card-hover: #1f1f22;
  --agk-ring-hover: rgba(255, 255, 255, 0.06);
  --agk-done: #212d39;
  --agk-glow: rgba(79, 176, 254, 0.2);
  --agk-on: #4fb0fe;
}
.agk [data-tone="blue"] { --agk-tone: #0190fe; }
.agk [data-tone="pink"] { --agk-tone: #ee3e9e; }
.agk [data-tone="orange"] { --agk-tone: #f28a2e; }
.agk [data-tone="teal"] { --agk-tone: #13b3a0; }
.agk [data-tone="green"] { --agk-tone: #34a865; }
.agk [data-tone="purple"] { --agk-tone: #a651f0; }
.agk [data-tone="amber"] { --agk-tone: #d9a300; }
.agk [data-tone="indigo"] { --agk-tone: #5b5bd6; }
:where(.dark, [data-theme="dark"]) .agk [data-tone="blue"] { --agk-tone: #4fb0fe; }
:where(.dark, [data-theme="dark"]) .agk [data-tone="pink"] { --agk-tone: #f06db5; }
:where(.dark, [data-theme="dark"]) .agk [data-tone="orange"] { --agk-tone: #f2a15c; }
:where(.dark, [data-theme="dark"]) .agk [data-tone="teal"] { --agk-tone: #4fc3b4; }
:where(.dark, [data-theme="dark"]) .agk [data-tone="green"] { --agk-tone: #7dcf9f; }
:where(.dark, [data-theme="dark"]) .agk [data-tone="purple"] { --agk-tone: #c08af5; }
:where(.dark, [data-theme="dark"]) .agk [data-tone="amber"] { --agk-tone: #e6c24d; }
:where(.dark, [data-theme="dark"]) .agk [data-tone="indigo"] { --agk-tone: #9d9dff; }
.agk-mark { color: var(--agk-tone); background: color-mix(in oklab, var(--agk-tone) 14%, var(--as-card)); }
.agk-card { background: var(--as-card); box-shadow: inset 0 0 0 0.5px var(--agk-ring); transition: background-color 0.16s, box-shadow 0.16s; }
.agk-card:hover { background: var(--agk-card-hover); box-shadow: inset 0 0 0 0.5px var(--agk-ring-hover), 0 1px 2px rgba(0, 0, 0, 0.04), 0 3px 8px -4px rgba(0, 0, 0, 0.08); }
.agk-card:has([aria-current]) { box-shadow: inset 0 0 0 0.5px var(--as-line-strong); }
.agk-mark { transition: filter 0.2s, opacity 0.2s; }
.agk-card[data-off] .agk-mark { opacity: 0.55; filter: grayscale(1); }
.agk-name, .agk-desc { transition: color 0.2s; }
.agk-card[data-off] :is(.agk-name, .agk-desc) { color: var(--as-faint); }
.agk-switch { background: var(--agk-off); transition: background-color 0.2s; }
.agk-switch[aria-checked="true"] { background: var(--agk-on); }
.agk-chip { transition: background-color 0.14s, color 0.14s; }
.agk-knob { transition: transform 0.24s cubic-bezier(0.23, 1, 0.32, 1); }
.agk-switch[aria-checked="true"] .agk-knob { transform: translateX(10px); }
.agk-install { background: var(--as-card); box-shadow: inset 0 0 0 0.5px var(--as-line-strong); transition: background-color 0.14s, box-shadow 0.14s, color 0.14s; }
.agk-install[data-state="ring"] { color: var(--agk-on); }
.agk-install[data-state="done"] { background: var(--agk-done); box-shadow: none; color: var(--agk-on); }
.agk-install:not(:disabled):hover { background: var(--as-chip); }
.agk-ring-fill { stroke-dasharray: 1; stroke-dashoffset: 1; animation: agk-fill 1.4s cubic-bezier(0.4, 0, 0.2, 1) forwards; }
.agk-pop { animation: agk-pop 0.36s cubic-bezier(0.23, 1, 0.32, 1); }
.agk-leaving { animation: agk-leave 0.9s ease 0.4s both; }
.agk-landed { animation: agk-land 0.56s cubic-bezier(0.23, 1, 0.32, 1) backwards, agk-glow 1.2s ease; }
.agk-landed::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(105deg, transparent 35%, color-mix(in srgb, var(--agk-on) 13%, transparent) 50%, transparent 65%) 0 0 / 250% 100% no-repeat;
  animation: agk-wave 0.9s cubic-bezier(0.4, 0, 0.2, 1) 0.22s both;
}
.agk-bar { transition: background-color 0.2s; }
.agk-bar[data-off] { background: var(--agk-off); }
.agk-tick { animation: agk-tick 0.42s cubic-bezier(0.23, 1, 0.32, 1); }
.agk-well { background: var(--agk-well); }
.agk-n { background: var(--as-card); box-shadow: 0 0 0 0.5px var(--agk-ring); }
.agk-need { box-shadow: inset 0 0 0 0.5px var(--agk-ring); }
.agk-plot { background: repeating-linear-gradient(90deg, var(--as-line-strong) 0 2px, transparent 2px 5px) 0 0 / 100% 1px no-repeat, repeating-linear-gradient(90deg, var(--as-line-strong) 0 2px, transparent 2px 5px) 0 50% / 100% 1px no-repeat, linear-gradient(var(--as-line-strong), var(--as-line-strong)) 0 100% / 100% 1px no-repeat; }
.agk-bar { background: color-mix(in oklab, var(--agk-tone) 30%, var(--as-card)); transform-origin: bottom; animation: agk-grow 0.52s cubic-bezier(0.23, 1, 0.32, 1) both; }
.agk-bar[data-now] { background: color-mix(in oklab, var(--agk-tone) 75%, var(--as-card)); }
.agk-primary { background: var(--as-ink); color: var(--as-card); }
.agk-ring:focus { outline: none; }
.agk-ring:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }
.agk-search:focus-within { box-shadow: inset 0 0 0 0.5px var(--as-line-strong); }
@media (pointer: coarse) {
  .agk button { min-height: 36px; }
  .agk-switch { width: 40px; height: 24px; }
}
@keyframes agk-fill { to { stroke-dashoffset: 0; } }
@keyframes agk-pop { from { transform: scale(0.4); opacity: 0; } }
@keyframes agk-leave { to { opacity: 0.45; } }
@keyframes agk-land { from { opacity: 0; filter: blur(4px); transform: translateY(10px) scale(0.97); } }
@keyframes agk-glow { 0%, 40% { box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--agk-on) 35%, transparent), 0 4px 14px -6px color-mix(in srgb, var(--agk-on) 22%, transparent); } }
@keyframes agk-wave { from { background-position: 120% 0; } 85% { opacity: 1; } to { background-position: -20% 0; opacity: 0; } }
@keyframes agk-tick { from { transform: translateY(3px); opacity: 0.3; } }
@keyframes agk-grow { from { transform: scaleY(0); } }
@media (prefers-reduced-motion: reduce) {
  .agk-ring-fill { animation: none; stroke-dashoffset: 0; }
  .agk-pop, .agk-landed, .agk-landed::after, .agk-leaving, .agk-tick, .agk-bar { animation: none !important; }
  .agk-card, .agk-knob, .agk-switch { transition: none; }
}
.agk-search--tight { width: 28px; margin-right: 6px; padding: 0 7px; cursor: text; }
.agk-search--tight input { width: 0; flex: none; }
.agk-search--tight:focus-within { width: 180px; }
.agk-new--tight { width: 28px; padding: 0; justify-content: center; }
.agk-new--tight .agk-new__label { display: none; }
.agk-tight { padding: 12px 12px 32px; }
.agk-tight > [role="tablist"] { margin-inline: -12px; padding-inline: 12px; }
</style>
