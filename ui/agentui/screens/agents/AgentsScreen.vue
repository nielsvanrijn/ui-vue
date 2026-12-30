<script lang="ts">
import type { ShellGroup, ShellNavItem } from '../app-shell/shell'

const NAV: ShellNavItem[] = [
  { label: 'Thread', icon: 'i-hugeicons-bubble-chat' },
  { label: 'Inbox', icon: 'i-hugeicons-inbox', count: 2 },
  { label: 'Agents', icon: 'i-hugeicons-user-multiple' },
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
const SCOPES = [
  { id: 'all', label: 'All agents' },
  { id: 'working', label: 'Working' },
  { id: 'idle', label: 'Idle' },
  { id: 'paused', label: 'Paused' },
] as const
const STATUS_LABEL = { working: 'Working', idle: 'Idle', paused: 'Paused' } as const
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import AppShell from '../app-shell/AppShell.vue'
import ShellToast from '../app-shell/ShellToast.vue'
import { useWorkArea, type WorkAreaTab } from '../app-shell/shell'
import PixelMark from '../../agents/_shared/PixelMark.vue'
import { filledPattern, indexPattern } from '../../agents/_shared/pixel-patterns'
import { colorFor } from '../../agents/agent-roadmap/roadmap'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import NewAgentModal from './NewAgentModal.vue'
import { euro, modelIcon, monoLogo, type Agent, type NewAgent } from './agents'

// The agent's mark: its own mark or one from the id
function markOf(a: { id: string, mark?: number[] }) {
  return a.mark ? indexPattern(a.mark) : filledPattern(a.id)
}

const props = withDefaults(defineProps<{
  agents: Agent[]
  defaultView?: 'grid' | 'list'
  /** Id of the agent open on the right at the start */
  defaultOpen?: string | null
  loading?: boolean
  empty?: boolean
  /** Called with Message; without it Message navigates to "Thread" */
  onMessage?: (agent: Agent) => void
  /** Label of the open sidebar item */
  active?: string
}>(), { defaultView: 'grid', defaultOpen: 'builder', active: 'Agents' })

const emit = defineEmits<{
  pause: [agent: Agent, paused: boolean]
  create: [agent: NewAgent]
  navigate: [label: string]
}>()

// Local copy so Pause and New agent show at once; a new agents prop replaces it
const list = ref<Agent[]>([...props.agents])
watch(() => props.agents, (v) => { list.value = [...v] })
const shown = computed(() => (props.empty ? [] : list.value))

const view = ref(props.defaultView)
const scope = ref<typeof SCOPES[number]['id']>('all')
const count = (id: string) => (id === 'all' ? shown.value.length : shown.value.filter(a => a.status === id).length)
const visible = computed(() => (scope.value === 'all' ? shown.value : shown.value.filter(a => a.status === scope.value)))
const summary = computed(() => `${count('working')} working, ${count('idle')} idle, ${count('paused')} paused`)

const openId = ref<string | null>(props.defaultOpen)
const current = computed(() => shown.value.find(a => a.id === openId.value) ?? null)
const tab = { id: 'agent', title: 'Agent', icon: 'i-hugeicons-user' } satisfies WorkAreaTab
const wa = useWorkArea({ tabs: [tab], newTab: false }, !!props.defaultOpen)
watch(current, (a) => {
  tab.title = a?.name ?? 'Agent'
  for (const t of wa.tabs.value) if (t.id === 'agent') t.title = tab.title
}, { immediate: true })

function open(a: Agent) {
  openId.value = a.id
  wa.show('agent')
}

// Roving focus over the cards or rows
const focusId = ref<string | null>(null)
const tabStop = computed(() => (visible.value.some(a => a.id === focusId.value) ? focusId.value : (visible.value.find(a => a.id === openId.value) ?? visible.value[0])?.id))
const els = new Map<string, HTMLElement>()
function setEl(id: string, el: unknown) {
  if (el instanceof HTMLElement) els.set(id, el)
  else els.delete(id)
}
function onKey(e: KeyboardEvent, i: number) {
  const cols = view.value === 'grid' ? 2 : 1
  const step: Record<string, number> = { j: 1, k: -1, ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }
  let next: number | undefined
  if (e.key in step) next = i + step[e.key]!
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = visible.value.length - 1
  if (next == null || e.metaKey || e.ctrlKey || e.altKey) return
  e.preventDefault()
  const a = visible.value[Math.max(0, Math.min(visible.value.length - 1, next))]
  if (!a) return
  focusId.value = a.id
  els.get(a.id)?.focus()
}
function onArrows(e: KeyboardEvent, ids: readonly string[], current: string, set: (id: string) => void, root: HTMLElement | null) {
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
  if (!d) return
  e.preventDefault()
  const next = ids[(ids.indexOf(current) + d + ids.length) % ids.length]!
  set(next)
  nextTick(() => root?.querySelector<HTMLElement>('[tabindex="0"]')?.focus())
}
const scopesEl = ref<HTMLElement | null>(null)
const viewsEl = ref<HTMLElement | null>(null)

function togglePause(a: Agent) {
  const paused = a.status !== 'paused'
  list.value = list.value.map(x => (x.id === a.id ? { ...x, status: paused ? 'paused' : 'idle', doing: undefined, lastRun: x.lastRun ?? 'just now' } : x))
  emit('pause', a, paused)
}
function message(a: Agent) {
  if (props.onMessage) props.onMessage(a)
  else emit('navigate', 'Thread')
}

// New agent
const creating = ref(false)
const landed = ref<string | null>(null)
function create(n: NewAgent) {
  const id = `${n.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`
  const agent: Agent = { id, name: n.name, role: n.role, color: n.color, model: n.model, status: 'idle', runs: 0, cost: 0, instructions: `You are ${n.name}. ${n.role.replace(/\.$/, '')}.`, skills: [], apps: [], recent: [] }
  list.value = [...list.value, agent]
  scope.value = 'all'
  landed.value = id
  open(agent)
  emit('create', n)
  showToast(`${n.name} joined the team`)
  setTimeout(() => (landed.value = landed.value === id ? null : landed.value), 1400)
  nextTick(() => els.get(id)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
}

// Working agents move through their steps, one agent per tick
const STEP_MS = 2600
let stepTimer: ReturnType<typeof setInterval> | undefined
let turn = 0
const onScreen = useOnScreen(scopesEl)
function nextStep() {
  if (!onScreen.value) return
  const live = list.value.filter(a => a.status === 'working' && (a.steps?.length ?? 0) > 1)
  const a = live[turn++ % Math.max(1, live.length)]
  if (!a) return
  const steps = a.steps!
  const doing = steps[(steps.indexOf(a.doing ?? '') + 1) % steps.length]
  list.value = list.value.map(x => (x.id === a.id ? { ...x, doing } : x))
}

// Cards rise in on the first render only, not when the view or scope changes
const intro = ref(true)
let introTimer: ReturnType<typeof setTimeout> | undefined

// The selected tab and view sit on a fill that slides between them
const mounted = ref(false)
const scopeFill = ref({ x: 0, w: 0 })
const viewFill = ref({ x: 0, w: 0 })
function measureFills() {
  const at = (root: HTMLElement | null) => {
    const b = root?.querySelector<HTMLElement>('[aria-selected="true"], [aria-checked="true"]')
    return b ? { x: b.offsetLeft, w: b.offsetWidth } : { x: 0, w: 0 }
  }
  scopeFill.value = at(scopesEl.value)
  viewFill.value = at(viewsEl.value)
}
watch([scope, view, () => count('all')], () => nextTick(measureFills))

const toast = ref('')
let toastTimer: ReturnType<typeof setTimeout> | undefined
function showToast(text: string) {
  toast.value = ''
  clearTimeout(toastTimer)
  nextTick(() => {
    toast.value = text
    toastTimer = setTimeout(() => (toast.value = ''), 2200)
  })
}

onMounted(() => {
  mounted.value = true
  measureFills()
  document.fonts?.ready.then(measureFills)
  introTimer = setTimeout(() => (intro.value = false), 1200)
  stepTimer = setInterval(nextStep, STEP_MS)
})
onBeforeUnmount(() => {
  clearInterval(stepTimer)
  clearTimeout(introTimer)
  clearTimeout(toastTimer)
})

const showAll = ref(false)
watch(openId, () => (showAll.value = false))
const chartMax = computed(() => Math.max(10, ...(current.value?.daily ?? [])))
const label = (a: Agent) => `${a.name}, ${a.role}. ${a.status === 'working' ? a.doing ?? 'Working' : STATUS_LABEL[a.status]}`
</script>

<template>
  <AppShell
    :active="active"
    :nav="NAV"
    :groups="GROUPS"
    :side-cards="false"
    :work-area="wa"
    panel-title="Agent"
    :panel-width="{ default: 360, min: 300, max: 520 }"
    @navigate="emit('navigate', $event)"
  >
    <div class="agn flex h-full min-h-0 flex-col">
      <div class="agn-toolbar flex h-12 shrink-0 items-center justify-between gap-3 py-2.5 pr-3 pl-3.5">
        <span ref="scopesEl" class="agn-scopes relative -m-0.5 flex min-w-0 gap-1 overflow-x-auto p-0.5" role="tablist" aria-label="Agents">
          <span v-if="mounted" class="agn-fill rounded-lg" aria-hidden="true" :style="{ transform: `translateX(${scopeFill.x}px)`, width: `${scopeFill.w}px` }" />
          <button
            v-for="s in SCOPES"
            :key="s.id"
            type="button"
            role="tab"
            class="agn-ring agn-seg relative flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2.5"
            :class="[scope === s.id ? 'font-medium text-(--as-ink)' : 'text-(--as-muted) hover:text-(--as-ink)', scope === s.id && !mounted && 'bg-(--as-chip)']"
            :aria-selected="scope === s.id"
            :tabindex="scope === s.id ? 0 : -1"
            @click="scope = s.id"
            @keydown="onArrows($event, SCOPES.map(x => x.id), scope, id => (scope = id as typeof scope), scopesEl)"
          >
            {{ s.label }}<span class="text-xs font-normal text-(--as-faint) tabular-nums">{{ count(s.id) }}</span>
          </button>
        </span>
        <span class="agn-tools flex shrink-0 items-center gap-1">
          <span ref="viewsEl" class="relative mr-1 flex gap-0.5" role="radiogroup" aria-label="View">
            <span v-if="mounted" class="agn-fill rounded-[7px]" aria-hidden="true" :style="{ transform: `translateX(${viewFill.x}px)`, width: `${viewFill.w}px` }" />
            <UTooltip v-for="v in (['grid', 'list'] as const)" :key="v" :text="v === 'grid' ? 'Grid' : 'List'">
              <button
                type="button"
                role="radio"
                class="agn-ring agn-seg relative grid size-7 place-items-center rounded-[7px]"
                :class="[view === v ? 'text-(--as-ink)' : 'text-(--as-muted) hover:text-(--as-ink)', view === v && !mounted && 'bg-(--as-chip)']"
                :aria-checked="view === v"
                :aria-label="v === 'grid' ? 'Grid' : 'List'"
                :tabindex="view === v ? 0 : -1"
                @click="view = v"
                @keydown="onArrows($event, ['grid', 'list'], view, id => (view = id as typeof view), viewsEl)"
              >
                <UIcon :name="v === 'grid' ? 'i-hugeicons-grid-view' : 'i-hugeicons-left-to-right-list-bullet'" class="size-[15px]" />
              </button>
            </UTooltip>
          </span>
          <button type="button" class="agn-ring agn-primary agn-new flex h-7 items-center gap-1.5 rounded-lg pr-3 pl-2.5 font-medium" aria-label="New agent" aria-haspopup="dialog" @click="creating = true">
            <UIcon name="i-hugeicons-plus-sign" class="size-3.5" />
            <span class="agn-new__label">New agent</span>
          </button>
        </span>
      </div>

      <div class="agn-body min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-8">
        <!-- Loading -->
        <ul v-if="loading" class="agn-grid mx-auto grid max-w-[720px] grid-cols-2 gap-2.5" aria-busy="true" aria-label="Loading agents">
          <li v-for="i in 6" :key="i" class="agn-card grid gap-3 rounded-xl p-3.5">
            <span class="flex items-center gap-2.5"><Skeleton :width="22" :height="22" :radius="6" /><span class="grid gap-1.5"><Skeleton :width="90" :height="10" /><Skeleton :width="140" :height="8" /></span></span>
            <Skeleton :width="150" :height="10" />
            <span class="flex justify-between"><Skeleton :width="70" :height="10" /><Skeleton :width="80" :height="10" /></span>
          </li>
        </ul>

        <div v-else-if="!shown.length" class="grid h-full place-items-center pb-10">
          <EmptyState bare icon="i-hugeicons-user-multiple" title="No agents yet" text="Agents you add show up here, with what each one is doing right now." class="max-w-[360px]">
            <template #action>
              <UButton label="New agent" icon="i-hugeicons-plus-sign" color="neutral" size="sm" @click="creating = true" />
            </template>
          </EmptyState>
        </div>

        <p v-else-if="!visible.length" class="py-16 text-center text-(--as-muted)">
          No {{ scope }} agents
        </p>

        <!-- Grid -->
        <ul v-else-if="view === 'grid'" class="agn-grid mx-auto grid max-w-[720px] grid-cols-2 gap-2.5">
          <li
            v-for="(a, i) in visible"
            :key="a.id"
            class="agn-card relative rounded-xl"
            :class="landed === a.id ? 'agn-landed' : intro && 'agn-rise'"
            :data-status="a.status"
            :style="{ animationDelay: `${i * 35}ms` }"
          >
            <button
              :ref="el => setEl(a.id, el)"
              type="button"
              class="agn-ring grid w-full gap-3 rounded-xl p-3.5 text-left"
              :aria-label="label(a)"
              :aria-current="openId === a.id || undefined"
              :tabindex="tabStop === a.id ? 0 : -1"
              @click="open(a)"
              @focus="focusId = a.id"
              @keydown="onKey($event, i)"
            >
              <span class="flex min-w-0 items-center gap-2.5">
                <span class="agn-tile grid size-[22px] shrink-0 place-items-center rounded-md">
                  <PixelMark :color="a.color ?? colorFor(a.id)" :cells="markOf(a)" :size="16" :twinkle="a.status === 'working'" twinkle-all />
                </span>
                <span class="agn-dim grid min-w-0 flex-1">
                  <span class="truncate leading-5 font-medium text-(--as-ink)" dir="auto">{{ a.name }}</span>
                  <span class="truncate text-xs/4 text-(--as-muted)" dir="auto">{{ a.role }}</span>
                </span>
                <span class="agn-status mt-px flex h-5 shrink-0 items-center self-start rounded-md px-[7px] text-[11.5px] font-medium" :data-status="a.status">{{ STATUS_LABEL[a.status] }}</span>
              </span>
              <span class="agn-dim flex min-w-0 items-center gap-2 text-[12.5px]" :title="(a.apps ?? []).map(x => x.name).join(', ')">
                <span v-if="a.apps?.length" class="flex p-px" aria-hidden="true">
                  <span v-for="(app, j) in a.apps" :key="app.name" class="agn-app grid size-[18px] place-items-center rounded-[5px]" :class="j > 0 && '-ml-1'"><UIcon :name="app.icon" class="size-[11px]" :style="{ color: app.color }" /></span>
                </span>
                <span class="truncate text-(--as-muted)">{{ a.apps?.length ? `Access to ${a.apps.length} ${a.apps.length === 1 ? 'app' : 'apps'}` : 'No app access yet' }}</span>
              </span>
              <span class="flex items-center justify-between gap-2">
                <span class="flex h-[18px] min-w-0 items-center gap-[5px] rounded-[5px] bg-(--as-chip) pr-1.5 pl-[5px] text-[11.5px]/[18px] text-(--as-muted)">
                  <UIcon :name="modelIcon(a.model)" class="size-3 shrink-0 text-(--as-ink)" :class="monoLogo(modelIcon(a.model)) && 'agn-mono'" />
                  <span class="truncate">{{ a.model }}</span>
                </span>
                <span class="flex text-xs text-(--as-faint) tabular-nums">
                  <span class="px-2" :title="`${a.runs} runs this week`">{{ a.runs }} runs</span>
                  <span class="pl-2 shadow-[-0.5px_0_0_var(--as-line-strong)]" :title="`${euro(a.cost, true)} this week`">{{ euro(a.cost) }}</span>
                </span>
              </span>
            </button>
          </li>
        </ul>

        <!-- List -->
        <ul v-else class="agn-list mx-auto grid max-w-[720px] overflow-hidden rounded-xl">
          <li v-for="(a, i) in visible" :key="a.id" :class="landed === a.id ? 'agn-landed' : intro && 'agn-rise'" :data-status="a.status" :style="{ animationDelay: `${i * 35}ms` }">
            <button
              :ref="el => setEl(a.id, el)"
              type="button"
              class="agn-ring agn-row flex h-12 w-full items-center gap-3 px-3.5 text-left"
              :aria-label="label(a)"
              :aria-current="openId === a.id || undefined"
              :tabindex="tabStop === a.id ? 0 : -1"
              @click="open(a)"
              @focus="focusId = a.id"
              @keydown="onKey($event, i)"
            >
              <span class="agn-tile grid size-[22px] shrink-0 place-items-center rounded-md">
                <PixelMark :color="a.color ?? colorFor(a.id)" :cells="markOf(a)" :size="16" :twinkle="a.status === 'working'" twinkle-all />
              </span>
              <span class="agn-dim w-28 shrink-0 truncate font-medium text-(--as-ink)">{{ a.name }}</span>
              <span class="agn-dim agn-wide min-w-0 flex-1 truncate text-(--as-muted)">{{ a.status === 'working' ? a.doing : a.role }}</span>
              <span class="agn-wide flex w-32 shrink-0 items-center gap-1.5 text-xs text-(--as-muted)"><UIcon :name="modelIcon(a.model)" class="size-3 text-(--as-ink)" :class="monoLogo(modelIcon(a.model)) && 'agn-mono'" />{{ a.model }}</span>
              <span class="agn-nums w-14 shrink-0 text-right text-xs text-(--as-faint) tabular-nums">{{ a.runs }} runs</span>
              <span class="agn-nums w-9 shrink-0 text-right text-xs text-(--as-faint) tabular-nums">{{ euro(a.cost) }}</span>
              <span class="agn-status flex h-5 w-[60px] shrink-0 items-center justify-center rounded-md text-[11.5px] font-medium" :data-status="a.status">{{ STATUS_LABEL[a.status] }}</span>
            </button>
          </li>
        </ul>
      </div>
      <span class="sr-only" aria-live="polite">{{ loading ? '' : summary }}</span>
    </div>

    <template #overlay>
      <ShellToast v-if="toast">{{ toast }}</ShellToast>
    </template>

    <template #tab-agent>
      <div v-if="loading" class="grid gap-8 px-2 pt-2 pb-7" aria-busy="true">
        <span class="flex items-center gap-2.5"><Skeleton :width="22" :height="22" :radius="6" /><span class="grid gap-1.5"><Skeleton :width="80" :height="10" /><Skeleton :width="120" :height="8" /></span></span>
        <span class="grid gap-3"><Skeleton v-for="i in 3" :key="i" :width="`${90 - i * 12}%`" :height="10" /></span>
        <Skeleton width="100%" :height="80" :radius="8" />
        <span class="grid gap-3"><Skeleton v-for="i in 4" :key="i" :width="`${95 - i * 10}%`" :height="10" /></span>
      </div>
      <div v-else-if="!current" class="grid flex-1 place-items-center text-(--as-muted)">
        No agent open
      </div>
      <div v-else :key="current.id" class="agn flex flex-col gap-8 px-2 pt-2 pb-7" :aria-label="current.name">
        <div class="flex items-center gap-2.5">
          <span class="agn-tile grid size-[22px] shrink-0 place-items-center rounded-md">
            <PixelMark :color="current.color ?? colorFor(current.id)" :cells="markOf(current)" :size="16" :twinkle="current.status === 'working'" twinkle-all />
          </span>
          <span class="grid min-w-0 flex-1">
            <h2 class="truncate leading-5 font-medium text-(--as-ink)" dir="auto">{{ current.name }}</h2>
            <span class="truncate text-xs/4 text-(--as-muted)" dir="auto">{{ current.role }}</span>
          </span>
          <span class="flex shrink-0 gap-1.5">
            <button type="button" class="agn-ring agn-primary flex h-7 items-center gap-1.5 rounded-lg pr-3 pl-2.5 text-[12.5px] font-medium" @click="message(current)">
              <UIcon name="i-hugeicons-message-01" class="size-3.5" />Message
            </button>
            <UTooltip :text="current.status === 'paused' ? 'Resume' : 'Pause'">
              <button type="button" class="agn-ring as-card grid size-7 place-items-center rounded-lg text-(--as-ink)" :aria-label="current.status === 'paused' ? 'Resume' : 'Pause'" @click="togglePause(current)">
                <UIcon :name="current.status === 'paused' ? 'i-hugeicons-play' : 'i-hugeicons-pause'" class="size-3.5" />
              </button>
            </UTooltip>
          </span>
        </div>

        <dl class="grid grid-cols-[84px_1fr] items-center gap-y-1">
          <dt class="text-(--as-muted)">
            Status
          </dt>
          <dd class="flex h-6 min-w-0 items-center gap-2 text-(--as-ink)">
            <span class="agn-dot size-[7px] shrink-0 rounded-full" :data-status="current.status" aria-hidden="true" />
            <span class="truncate" dir="auto">{{ current.status === 'working' ? current.doing ?? 'Working' : `${STATUS_LABEL[current.status]}${current.lastRun ? ` · last run ${current.lastRun}` : ''}` }}</span>
          </dd>
          <dt class="text-(--as-muted)">
            Model
          </dt>
          <dd class="flex h-6 min-w-0 items-center gap-2 text-(--as-ink)">
            <UIcon :name="modelIcon(current.model)" class="size-3.5 shrink-0" :class="monoLogo(modelIcon(current.model)) && 'agn-mono'" />
            <span class="truncate">{{ current.model }}</span>
          </dd>
          <template v-if="current.owner">
            <dt class="text-(--as-muted)">
              Reports to
            </dt>
            <dd class="flex h-6 min-w-0 items-center gap-2 text-(--as-ink)">
              <span class="grid size-5 shrink-0 place-items-center rounded-full bg-(--as-chip) text-[9.5px] font-medium text-(--as-muted)" aria-hidden="true">{{ current.owner.split(' ').map(w => w[0]).join('').slice(0, 2) }}</span>
              <span class="truncate">{{ current.owner }}</span>
            </dd>
          </template>
        </dl>

        <section v-if="current.daily" class="grid gap-2.5" aria-label="Runs">
          <h3 class="flex items-center justify-between text-xs/4 font-medium text-(--as-muted)">
            Runs<span class="font-normal text-(--as-faint) tabular-nums">{{ current.runs }} this week · {{ euro(current.cost, true) }}</span>
          </h3>
          <div class="mt-2 grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-1.5" aria-hidden="true">
            <div class="-my-1.5 flex flex-col justify-between text-[11px]/3 text-(--as-faint) tabular-nums">
              <span>{{ chartMax }}</span><span>{{ chartMax / 2 }}</span><span>0</span>
            </div>
            <div class="agn-plot relative h-[72px]">
              <div class="absolute inset-0 flex items-end justify-between px-1">
                <span
                  v-for="(v, i) in current.daily ?? []"
                  :key="i"
                  class="agn-bar w-[9px] rounded-[3px_3px_1px_1px]"
                  :data-now="i >= (current.daily?.length ?? 0) - 7 || undefined"
                  :style="{ height: `${Math.max(v ? 4 : 2, (v / chartMax) * 72)}px`, animationDelay: `${i * 24}ms` }"
                />
              </div>
            </div>
            <span />
            <div class="flex justify-between px-0.5 text-[11px] text-(--as-faint)">
              <span>2 weeks ago</span><span>Today</span>
            </div>
          </div>
        </section>

        <section v-if="current.instructions" class="grid gap-2.5" aria-label="Instructions">
          <h3 class="text-xs/4 font-medium text-(--as-muted)">
            Instructions
          </h3>
          <div class="agn-well grid gap-1.5 rounded-[10px] px-3.5 py-3">
            <p class="leading-5" :class="!showAll && 'line-clamp-4'" dir="auto">
              {{ current.instructions }}
            </p>
            <button v-if="current.instructions.length > 160" type="button" class="agn-ring -mb-1 -ml-1.5 flex h-[22px] w-fit items-center rounded-md px-1.5 text-xs text-(--as-muted) hover:text-(--as-ink)" :aria-expanded="showAll" @click="showAll = !showAll">
              {{ showAll ? 'Show less' : 'Show all' }}
            </button>
          </div>
        </section>

        <section v-if="current.skills?.length || current.apps?.length" class="grid gap-2.5" aria-label="Skills and apps">
          <h3 class="flex items-center justify-between text-xs/4 font-medium text-(--as-muted)">
            Skills
            <button type="button" class="agn-ring -my-[3px] -mr-1.5 flex h-[22px] items-center gap-0.5 rounded-md px-1.5 font-normal hover:text-(--as-ink)" @click="emit('navigate', 'Skills')">
              Skills<UIcon name="i-hugeicons-arrow-right-01" class="size-3" />
            </button>
          </h3>
          <div class="flex flex-wrap gap-1.5">
            <span v-for="s in current.skills" :key="s" class="agn-tag flex items-center gap-1.5 rounded-lg py-[3px] pr-[9px] pl-[5px] text-[12.5px]/[18px]" dir="auto">
              <UIcon name="i-hugeicons-ai-magic" class="size-3.5 text-(--as-muted)" />{{ s }}
            </span>
            <span v-if="!current.skills?.length" class="text-xs text-(--as-faint)">No skills yet</span>
          </div>
          <h3 class="mt-3.5 flex items-center justify-between text-xs/4 font-medium text-(--as-muted)">
            Can use
            <button type="button" class="agn-ring -my-[3px] -mr-1.5 flex h-[22px] items-center gap-0.5 rounded-md px-1.5 font-normal hover:text-(--as-ink)" @click="emit('navigate', 'Permissions')">
              Permissions<UIcon name="i-hugeicons-arrow-right-01" class="size-3" />
            </button>
          </h3>
          <div class="flex flex-wrap gap-1.5">
            <span v-for="app in current.apps" :key="app.name" class="agn-tag flex items-center gap-1.5 rounded-lg py-[3px] pr-[9px] pl-[5px] text-[12.5px]/[18px]" dir="auto">
              <span class="agn-app grid size-[18px] place-items-center rounded-[5px]" aria-hidden="true"><UIcon :name="app.icon" class="size-[11px]" :style="{ color: app.color }" /></span>{{ app.name }}
            </span>
            <span v-if="!current.apps?.length" class="text-xs text-(--as-faint)">No apps yet</span>
          </div>
        </section>

        <section v-if="current.recent" class="grid gap-2.5" aria-label="Recent tasks">
          <h3 class="text-xs/4 font-medium text-(--as-muted)">
            Recent tasks
          </h3>
          <p v-if="!current.recent.length" class="text-(--as-faint)">
            Nothing yet – give it a first task in the Thread.
          </p>
          <ul v-else class="grid gap-2">
            <li v-for="r in current.recent" :key="r.title" class="flex items-center gap-2.5 leading-5">
              <span class="agn-state size-2 shrink-0 rounded-full" :data-state="r.state" aria-hidden="true" />
              <span class="min-w-0 flex-1 truncate" dir="auto">{{ r.title }}</span>
              <span class="shrink-0 text-xs text-(--as-faint)">{{ r.at }}</span>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </AppShell>

  <NewAgentModal v-model:open="creating" @create="create" />
</template>

<style>
.agn {
  --agn-badge-blue: #0070d6;
  --agn-badge-blue-bg: rgba(1, 144, 254, 0.1);
  --agn-badge-amber: #8a6a00;
  --agn-badge-amber-bg: #fbf2d6;
  --agn-bar: #d1ebff;
  --agn-bar-now: #4db1fe;
  --agn-well: #f6f6f6;
  --agn-ring: rgba(0, 0, 0, 0.08);
  --agn-green: #5fc88a;
  --agn-wave: rgba(1, 144, 254, 0.12);
  --agn-card-hover: #fbfbfb;
  --agn-ring-soft: rgba(0, 0, 0, 0.05);
}
:where(.dark, [data-theme="dark"]) .agn {
  --agn-badge-blue: #7cc3fe;
  --agn-badge-blue-bg: #212d39;
  --agn-badge-amber: #e6c24d;
  --agn-badge-amber-bg: #3b3626;
  --agn-bar: #163046;
  --agn-bar-now: #096dbb;
  --agn-well: #222225;
  --agn-ring: rgba(255, 255, 255, 0.09);
  --agn-wave: rgba(79, 176, 254, 0.13);
  --agn-card-hover: #1f1f22;
  --agn-ring-soft: rgba(255, 255, 255, 0.06);
}
.agn-card { background: var(--as-card); box-shadow: inset 0 0 0 0.5px var(--agn-ring); transition: box-shadow 0.16s, background-color 0.16s; }
.agn-card:hover { background: var(--agn-card-hover); box-shadow: inset 0 0 0 0.5px var(--agn-ring-soft), 0 1px 2px rgba(0, 0, 0, 0.04), 0 3px 8px -4px rgba(0, 0, 0, 0.08); }
.agn-fill { position: absolute; top: 2px; left: 0; height: 28px; background: var(--as-chip); transition: transform 0.38s cubic-bezier(0.32, 0.72, 0, 1), width 0.38s cubic-bezier(0.32, 0.72, 0, 1); }
.agn-seg { transition: color 0.2s; }
.agn-tile, .agn-app { background: var(--as-card); box-shadow: 0 0 0 0.5px var(--agn-ring), 0 1px 2px rgba(0, 0, 0, 0.06); color: var(--as-ink); }
.agn-tag { box-shadow: inset 0 0 0 0.5px var(--agn-ring); color: var(--as-text); }
.agn-well { background: var(--agn-well); }
.agn-list { background: var(--as-card); box-shadow: inset 0 0 0 0.5px var(--agn-ring); }
.agn-list li + li .agn-row { box-shadow: inset 0 0.5px 0 var(--as-line); }
.agn-row[aria-current] { background: var(--as-hover); }
:where(.dark, [data-theme="dark"]) .agn-mono { filter: invert(1); }
.agn-primary { background: var(--as-ink); color: var(--as-card); transition: opacity 0.14s; }
.agn-primary:hover:not(:disabled) { opacity: 0.88; }
.agn-ring:focus { outline: none; }
.agn-ring:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }
.agn-status { color: var(--as-muted); background: var(--as-chip); }
.agn-status[data-status="working"] { color: var(--agn-badge-blue); background: var(--agn-badge-blue-bg); }
.agn-status[data-status="paused"] { color: var(--agn-badge-amber); background: var(--agn-badge-amber-bg); }
[data-status="paused"] .agn-dim { opacity: 0.55; }
.agn-dot { position: relative; background: var(--as-faint); }
.agn-dot[data-status="working"] { background: var(--agn-green); }
.agn-dot[data-status="working"]::after { content: ""; position: absolute; inset: -4px; border-radius: 50%; background: var(--agn-green); opacity: 0.22; animation: agn-breathe 2s ease-in-out infinite; }
.agn-dot[data-status="paused"] { background: var(--agn-badge-amber); }
.agn-state[data-state="running"] { box-shadow: inset 0 0 0 1.5px #4fb0fe; }
.agn-state[data-state="done"] { background: var(--agn-green); }
.agn-state[data-state="failed"] { background: #f04438; }
.agn-plot { background: repeating-linear-gradient(90deg, var(--as-line-strong) 0 2px, transparent 2px 5px) 0 0 / 100% 1px no-repeat, repeating-linear-gradient(90deg, var(--as-line-strong) 0 2px, transparent 2px 5px) 0 50% / 100% 1px no-repeat, linear-gradient(var(--as-line-strong), var(--as-line-strong)) 0 100% / 100% 1px no-repeat; }
.agn-bar { background: var(--agn-bar); transform-origin: bottom; animation: agn-grow 0.52s cubic-bezier(0.23, 1, 0.32, 1) backwards; }
.agn-bar[data-now] { background: var(--agn-bar-now); }
.agn-rise { animation: agn-rise 0.42s cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.agn-landed { animation: agn-land 0.56s cubic-bezier(0.23, 1, 0.32, 1) backwards; animation-delay: 0s !important; }
.agn-landed::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(105deg, transparent 35%, var(--agn-wave) 50%, transparent 65%) no-repeat 120% 0 / 250% 100%;
  opacity: 0;
  animation: agn-wave 0.9s cubic-bezier(0.4, 0, 0.2, 1) 0.22s;
}
@media (max-width: 720px) { .agn-wide { display: none; } }
@media (max-width: 560px) { .agn-nums { display: none; } }
@media (pointer: coarse) { .agn button { min-height: 36px; } }
@keyframes agn-rise { from { opacity: 0; transform: translateY(8px); } }
@keyframes agn-land { from { opacity: 0; filter: blur(4px); transform: translateY(10px) scale(0.97); } }
@keyframes agn-wave { 0%, 85% { opacity: 1; } from { background-position: 120% 0; } to { background-position: -20% 0; opacity: 0; } }
@keyframes agn-grow { from { transform: scaleY(0); } }
@keyframes agn-breathe {
  0%, 100% { opacity: 0.22; transform: scale(0.7333); }
  50% { opacity: 0.08; transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  .agn-bar, .agn-rise, .agn-landed, .agn-landed::after { animation: none !important; }
  .agn-dot::after { display: none; }
  .agn-fill { transition: none; }
}
/* Narrow page: one column at 640px, a wrapped toolbar and an icon-only New agent at 560px */
.agn { container-type: inline-size; }
.as-root[data-narrow] .agn-toolbar { padding-left: 46px; padding-right: 52px; }
@container (max-width: 640px) {
  .agn-grid { grid-template-columns: minmax(0, 1fr); }
}
@container (max-width: 560px) {
  .agn-toolbar { height: auto; flex-wrap: wrap; row-gap: 8px; }
  .agn-scopes { order: 2; flex-basis: 100%; padding-right: 20px; }
  .as-root[data-narrow] .agn-scopes { flex-basis: calc(100% + 72px); margin-left: -32px; margin-right: -40px; }
  .agn-tools { margin-left: auto; }
  .agn-new { width: 28px; padding: 0; justify-content: center; }
  .agn-new__label { display: none; }
  .agn-body { padding: 4px 12px 24px; }
}
</style>
