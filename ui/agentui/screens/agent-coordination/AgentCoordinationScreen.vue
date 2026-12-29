<script lang="ts">
import type { ShellGroup, ShellNavItem } from '../app-shell/shell'

const NAV: ShellNavItem[] = [
  { label: 'Thread', icon: 'i-hugeicons-message-01' },
  { label: 'Inbox', icon: 'i-hugeicons-inbox' },
  { label: 'Coordination', icon: 'i-hugeicons-layout-3-column' },
  { label: 'Tasks', icon: 'i-hugeicons-check-list' },
  { label: 'Memory', icon: 'i-hugeicons-brain-02' },
  { label: 'Skills', icon: 'i-hugeicons-sparkles' },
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
/** The column of tasks without an agent */
const NONE = ''
const MIN_COLUMN = 186
const STRIP = 44
const GAP = 8
const PADDING = 12
const STACK = 560
const SKELETON = [[63, 78], [48, 64], [71, 70], [54, 58], [58, 74]] as const
const SKELETON_COUNT = [3, 5, 4, 4, 3]
</script>

<script setup lang="ts">
import { computed, h, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { vAutosize } from '../../../autosize'
import { useOnScreen } from '../../../motion'
import AppShell from '../app-shell/AppShell.vue'
import ShellToast from '../app-shell/ShellToast.vue'
import { useWorkArea } from '../app-shell/shell'
import AgentMark from '../../agents/agent-board/AgentMark.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import DropdownMenu from '../../navigation/dropdown-menu/DropdownMenu.vue'
import type { DropdownMenuItem } from '../../navigation/dropdown-menu/menu'
import StageMark from './StageMark.vue'
import { useBoardMotion } from './motion'
import {
  DEFAULT_AGENTS, DEFAULT_LEAD, STAGE_WORD, ago, blockers, clock,
  type CoordinationAgent, type CoordinationTask,
} from './coordination'

const props = withDefaults(defineProps<{
  /** What the team works towards: the title of the board */
  goal?: string
  /** Every task of the goal; the column follows the agent. Pass a new array for every change */
  tasks?: CoordinationTask[]
  /** The team: a column each, in this order */
  agents?: CoordinationAgent[]
  /** The agent that splits the goal into tasks and hands them out */
  lead?: CoordinationAgent
  /** The task open on the right at the start */
  defaultOpen?: string | null
  /** Goals to pick from under the field for a new one */
  suggestions?: string[]
  /** Gray cards in place of the tasks */
  loading?: boolean
  /** No goal yet: the field for one in the middle */
  empty?: boolean
}>(), {
  goal: '',
  tasks: () => [],
  agents: () => DEFAULT_AGENTS,
  lead: () => DEFAULT_LEAD,
  defaultOpen: null,
  suggestions: () => ['Move the docs to the new site', 'Add single sign-on', 'Cut the sign-up flow to two steps'],
})

const emit = defineEmits<{
  /** You gave a new goal; the board shows that it is being planned until tasks changes */
  goal: [goal: string]
  /** A task was dropped on another agent or handed over on the right; undefined when it was put back to Unassigned */
  assign: [task: CoordinationTask, agent: string | undefined]
  /** Your answers to a task with needsYou */
  approve: [task: CoordinationTask]
  sendBack: [task: CoordinationTask]
  navigate: [label: string]
}>()

/* ---------- Tasks ---------- */

// Your own changes show at once; the next tasks from outside replace them
const patches = ref<Record<string, Partial<CoordinationTask>>>({})
const planning = ref<string>()
watch(() => props.tasks, () => {
  patches.value = {}
}, { flush: 'sync' })
const list = computed(() => (props.loading || planning.value !== undefined ? [] : props.tasks.map(t => ({ ...t, ...patches.value[t.id] }))))
const agentOf = (id?: string) => props.agents.find(a => a.id === id)
const columnOf = (t: CoordinationTask) => agentOf(t.agent)?.id ?? NONE
const waits = (t: CoordinationTask) => blockers(t, list.value)
const isWaiting = (t: CoordinationTask) => waits(t).length > 0

// Your OK first, then what is being worked on, what can start and what has to wait
function rank(t: CoordinationTask) {
  if (t.needsYou) return 0
  if (t.stage === 'building' || t.stage === 'review') return 1
  return isWaiting(t) ? 3 : 2
}
const columns = computed(() => [{ id: NONE, name: 'Unassigned', color: undefined as string | undefined }, ...props.agents].map((a) => {
  const mine = list.value.filter(t => columnOf(t) === a.id)
  const cards = mine.filter(t => t.stage !== 'done').map((t, i) => ({ t, i })).sort((x, y) => rank(x.t) - rank(y.t) || x.i - y.i).map(x => x.t)
  const busy = cards.some(t => t.stage === 'building' || t.stage === 'review')
  return {
    ...a,
    cards,
    done: mine.filter(t => t.stage === 'done').reverse(),
    busy,
    needs: cards.some(t => t.needsYou),
    status: busy ? 'Working' : cards.length ? 'Waiting' : 'Free',
  }
}))
const doneCount = computed(() => list.value.filter(t => t.stage === 'done').length)
const needCount = computed(() => list.value.filter(t => t.needsYou).length)
const summary = computed(() => {
  if (props.loading || asking.value) return ''
  if (planning.value !== undefined) return 'Planning the goal'
  return `${doneCount.value} of ${list.value.length} tasks done${needCount.value ? `, ${needCount.value} need${needCount.value === 1 ? 's' : ''} your OK` : ''}`
})

const now = ref(Date.now())
function line(t: CoordinationTask) {
  const by = waits(t)
  if (by.length) return `Waits for ${by[0]!.title}${by.length > 1 ? ` +${by.length - 1}` : ''}`
  if (t.note) return t.note
  if (t.needsYou) return 'Needs your OK'
  if (t.stage === 'building') return 'Working on it'
  if (t.stage === 'review') return 'In line for review'
  return columnOf(t) === NONE ? 'Ready to hand out' : 'Up next'
}
function time(t: CoordinationTask) {
  if (t.stage === 'done') return t.elapsed === undefined ? '' : clock(t.elapsed)
  if (t.stage === 'planned' || !t.startedAt) return ''
  return clock((now.value - t.startedAt) / 1000)
}
const maker = (t: CoordinationTask) => (t.stage === 'review' ? agentOf(t.by?.at(-1)) : undefined)
const cardLabel = (t: CoordinationTask) => `${t.title} – ${line(t)}, ${agentOf(t.agent)?.name ?? 'Unassigned'}`

/* ---------- The task on the right ---------- */

const openId = ref<string | null>(props.defaultOpen)
const current = computed(() => list.value.find(t => t.id === openId.value))
const wa = useWorkArea({ tabs: [{ id: 'task', title: 'Task', icon: 'i-hugeicons-task-01' }], newTab: false }, !!props.defaultOpen)
// Closing the tab starts over from the default one, so the title is set again whenever the tabs change
watch([() => current.value?.title, wa.tabs], () => {
  const title = current.value?.title ?? 'Task'
  if (wa.tabs.value.some(t => t.id === 'task' && t.title !== title)) wa.tabs.value = wa.tabs.value.map(t => (t.id === 'task' ? { ...t, title } : t))
}, { immediate: true })
function open(t: CoordinationTask) {
  openId.value = t.id
  wa.show('task')
}
const isOpen = (t: CoordinationTask) => wa.panelOpen.value && openId.value === t.id
const links = computed(() => {
  const t = current.value
  if (!t) return []
  return [
    { label: 'Waits for', tasks: waits(t) },
    { label: 'Comes after it', tasks: list.value.filter(o => o.waitsFor?.includes(t.id)) },
  ].filter(s => s.tasks.length)
})
const handOver = computed<DropdownMenuItem[]>(() => {
  const t = current.value
  if (!t) return []
  const items: DropdownMenuItem[] = props.agents.map(a => ({
    label: a.name,
    logo: () => h(AgentMark, { id: a.id, size: 12, color: a.color }),
    checked: t.agent === a.id,
    onSelect: () => assign(t, a.id),
  }))
  if (columnOf(t) !== NONE) items.push({ label: 'Unassigned', icon: 'i-hugeicons-inbox', divider: true, onSelect: () => assign(t, NONE) })
  return items
})

/* ---------- Your answers ---------- */

const toast = ref<{ id: number, text: string }>()
let toastTimer: ReturnType<typeof setTimeout> | undefined
function say(text: string) {
  toast.value = { id: (toast.value?.id ?? 0) + 1, text }
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = undefined), 2200)
}
function patch(t: CoordinationTask, change: Partial<CoordinationTask>) {
  patches.value = { ...patches.value, [t.id]: { ...patches.value[t.id], ...change } }
}
function assign(t: CoordinationTask, column: string) {
  if (columnOf(t) === column) return
  const to = agentOf(column)
  patch(t, { agent: to?.id, stage: 'planned', note: undefined, needsYou: false, startedAt: undefined })
  emit('assign', t, to?.id)
  say(to ? `${to.name} has “${t.title}” now` : `“${t.title}” is unassigned again`)
}
function decide(t: CoordinationTask, ok: boolean) {
  const back = t.by?.at(-1) ?? t.agent
  if (ok) {
    patch(t, { stage: 'done', agent: back, note: undefined, needsYou: false, elapsed: t.startedAt ? (Date.now() - t.startedAt) / 1000 : t.elapsed })
    emit('approve', t)
  }
  else {
    patch(t, { stage: 'planned', agent: back, note: undefined, needsYou: false, startedAt: undefined })
    emit('sendBack', t)
  }
  say(`${ok ? 'Approved' : 'Sent back'} “${t.title}”`)
  // The button that was pressed is gone with its card
  nextTick(() => {
    if (document.activeElement && document.activeElement !== document.body) return
    root.value?.querySelector<HTMLElement>('.acd-panel-title, .acd-card')?.focus()
  })
}

/* ---------- A new goal ---------- */

const writing = ref(false)
const draft = ref('')
const nothing = computed(() => props.empty || (!props.loading && planning.value === undefined && !props.goal && !props.tasks.length))
const asking = computed(() => !props.loading && planning.value === undefined && (writing.value || nothing.value))
const title = computed(() => (asking.value ? 'New goal' : planning.value ?? props.goal))
const field = useTemplateRef<HTMLTextAreaElement>('field')
const newGoal = useTemplateRef<HTMLButtonElement>('newGoal')
function write() {
  writing.value = true
  nextTick(() => field.value?.focus())
}
function cancel() {
  if (nothing.value) return
  writing.value = false
  nextTick(() => newGoal.value?.focus())
}
function start(goal = draft.value) {
  goal = goal.trim()
  if (!goal) return
  planning.value = goal
  writing.value = false
  draft.value = ''
  openId.value = null
  wa.panelOpen.value = false
  // The new tasks land there
  prefer(NONE)
  emit('goal', goal)
  nextTick(() => newGoal.value?.focus())
}
function onFieldKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    start()
  }
  else if (e.key === 'Escape' && !nothing.value) {
    e.preventDefault()
    cancel()
  }
}

/* ---------- Columns that fold into strips ---------- */

const root = useTemplateRef<HTMLElement>('root')
const board = useTemplateRef<HTMLElement>('board')
const leadMark = useTemplateRef<HTMLElement>('leadMark')
const width = ref(1158)
const stacked = computed(() => width.value <= STACK)
// Most recent first: strips you opened and the columns of tasks you opened
const recent = ref<string[]>([])
const prefer = (id: string) => (recent.value = [id, ...recent.value.filter(x => x !== id)])
const unfolded = computed(() => {
  const ids = columns.value.map(c => c.id)
  if (stacked.value) return ids
  const n = ids.length
  const room = width.value - 2 * PADDING - (n - 1) * GAP - n * STRIP
  const fits = Math.min(n, Math.max(1, Math.floor(room / (MIN_COLUMN - STRIP))))
  if (fits === n) return ids
  return [...new Set([...recent.value, ...props.agents.map(a => a.id), NONE])].filter(id => ids.includes(id)).slice(0, fits)
})
const isFolded = (id: string) => !unfolded.value.includes(id)
watch(() => (current.value ? columnOf(current.value) : undefined), (id) => {
  if (id !== undefined) prefer(id)
}, { immediate: true })
function unfold(id: string) {
  prefer(id)
  nextTick(() => {
    const section = [...(board.value?.querySelectorAll<HTMLElement>('[data-col]') ?? [])].find(el => el.dataset.col === id)
    ;(section?.querySelector<HTMLElement>('.acd-card') ?? section)?.focus()
  })
}
const openDone = ref<string[]>([])
function toggleDone(id: string) {
  openDone.value = openDone.value.includes(id) ? openDone.value.filter(x => x !== id) : [...openDone.value, id]
}

/* ---------- Drag and drop ---------- */

const dragged = ref<string>()
const over = ref<string>()
function onDragStart(e: DragEvent, t: CoordinationTask) {
  dragged.value = t.id
  if (!e.dataTransfer) return
  e.dataTransfer.setData('text/plain', t.title)
  e.dataTransfer.effectAllowed = 'move'
}
const draggedTask = computed(() => list.value.find(t => t.id === dragged.value))
function onDragOver(e: DragEvent, column: string) {
  if (!draggedTask.value) return
  if (columnOf(draggedTask.value) === column) {
    over.value = undefined
    return
  }
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  over.value = column
}
function onDragLeave(e: DragEvent, column: string) {
  if (over.value === column && !(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) over.value = undefined
}
function onDrop(e: DragEvent, column: string) {
  const t = draggedTask.value
  endDrag()
  if (!t) return
  e.preventDefault()
  assign(t, column)
}
function endDrag() {
  dragged.value = undefined
  over.value = undefined
}

/* ---------- Keyboard ---------- */

function onKey(e: KeyboardEvent) {
  const k = e.key.toLowerCase()
  if ((k !== 'j' && k !== 'k') || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, [contenteditable="true"], [role="menu"]')) return
  const cards = [...(board.value?.querySelectorAll<HTMLElement>('.acd-card') ?? [])]
  if (!cards.length) return
  e.preventDefault()
  const at = cards.indexOf(document.activeElement as HTMLElement)
  cards[at < 0 ? 0 : Math.min(cards.length - 1, Math.max(0, at + (k === 'j' ? 1 : -1)))]?.focus()
}

/* ---------- Motion ---------- */

const motion = useBoardMotion(() => board.value, () => leadMark.value)
let deal = false
watch(() => props.tasks, () => {
  if (planning.value === undefined) return
  planning.value = undefined
  deal = true
}, { flush: 'sync' })
watch([list, unfolded], () => motion.snap(), { flush: 'pre' })
watch([list, unfolded], () => {
  motion.play((id) => {
    const t = list.value.find(x => x.id === id)
    return t && { column: columnOf(t), done: t.stage === 'done' }
  }, deal)
  deal = false
}, { flush: 'post' })

const onScreen = useOnScreen(root)
let tick: ReturnType<typeof setInterval> | undefined
let observer: ResizeObserver | undefined
onMounted(() => {
  tick = setInterval(() => {
    if (onScreen.value) now.value = Date.now()
  }, 1000)
  observer = new ResizeObserver(([entry]) => {
    if (entry?.contentRect.width) width.value = entry.contentRect.width
  })
  if (root.value) observer.observe(root.value)
})
onBeforeUnmount(() => {
  clearInterval(tick)
  clearTimeout(toastTimer)
  observer?.disconnect()
  motion.stop()
})
</script>

<template>
  <div class="acd-root as-vars relative h-full w-full" @keydown="onKey">
    <AppShell
      active="Coordination"
      :nav="NAV"
      :groups="GROUPS"
      :side-cards="false"
      :work-area="wa"
      panel-title="Task"
      :panel-width="{ default: 340 }"
      @navigate="emit('navigate', $event)"
    >
      <div ref="root" class="flex h-full min-h-0 flex-col" :data-stacked="stacked || undefined">
        <header class="acd-bar flex h-12 shrink-0 items-center gap-2 py-2.5 ps-[calc(18px+var(--as-lead,0px))]" :data-panel="wa.panelOpen.value || undefined">
          <span ref="leadMark" class="grid size-4 shrink-0 place-items-center" :title="lead.name"><AgentMark :id="lead.id" :size="12" :color="lead.color ?? 'var(--acd-lead)'" :working="planning !== undefined" /></span>
          <Skeleton v-if="loading" :width="190" :height="11" />
          <template v-else>
            <h1 class="m-0 min-w-0 truncate text-sm/5 font-medium text-(--as-ink)" :title="title">
              {{ title }}
            </h1>
            <span v-if="planning !== undefined" class="acd-swap ms-1.5 shrink-0 text-[12.5px] text-(--as-muted)">Planning…</span>
            <span v-else-if="!asking" class="ms-1.5 flex shrink-0 items-center gap-1.5 text-[12.5px] text-(--as-muted) tabular-nums">
              <StageMark :progress="list.length ? doneCount / list.length : 0" />{{ doneCount }}/{{ list.length }} done
            </span>
            <button v-if="!asking" ref="newGoal" type="button" class="acd-solid ms-auto flex h-7 shrink-0 items-center gap-1.5 rounded-lg font-medium" :class="stacked ? 'w-7 justify-center' : 'ps-2.5 pe-3'" :aria-label="stacked ? 'New goal' : undefined" @click="write">
              <UIcon name="i-hugeicons-plus-sign" class="size-3.5" />
              <span v-if="!stacked">New goal</span>
            </button>
            <button v-else-if="!nothing" type="button" class="acd-quiet ms-auto h-7 shrink-0 rounded-lg px-3 text-(--as-muted)" @click="cancel">
              Cancel
            </button>
          </template>
        </header>
        <span class="sr-only" role="status" aria-live="polite">{{ summary }}</span>

        <!-- The field for a goal -->
        <div v-if="asking" class="acd-in flex min-h-0 flex-1 flex-col items-center justify-center overflow-auto px-6 pt-4 pb-24">
          <h2 class="m-0 text-center text-xl/7 font-medium tracking-[-0.2px] text-(--as-ink)">
            What should the team get done?
          </h2>
          <p class="mt-1 mb-5 text-center text-[13px]/5 text-(--as-muted)">
            The lead agent splits it into tasks and hands them out.
          </p>
          <div class="acd-field relative w-full max-w-[520px] shrink-0 rounded-[14px]">
            <textarea ref="field" v-model="draft" v-autosize rows="2" class="acd-textarea block w-full resize-none rounded-[14px] bg-transparent py-3.5 ps-4 pe-14 text-sm/[22px] text-(--as-ink) outline-none" placeholder="Describe one goal" aria-label="Goal" @keydown="onFieldKey" />
            <button type="button" class="acd-send absolute end-2.5 bottom-2.5 grid size-[30px] place-items-center rounded-full" aria-label="Start" :disabled="!draft.trim()" @click="start()">
              <UIcon name="i-hugeicons-arrow-up-02" class="size-4" />
            </button>
          </div>
          <div v-if="suggestions.length" class="mt-3.5 flex flex-wrap justify-center gap-1.5">
            <button v-for="s in suggestions" :key="s" type="button" class="acd-hint min-h-7 rounded-lg px-2.5 text-[12.5px]" @click="start(s)">
              {{ s }}
            </button>
          </div>
        </div>

        <!-- The board -->
        <div v-else class="acd-scroll min-h-0 flex-1 overflow-auto px-3 pt-1" :aria-busy="loading || planning !== undefined || undefined">
          <div ref="board" class="acd-board relative flex min-h-full min-w-full gap-2" :class="stacked && 'flex-col pb-14'">
            <section
              v-for="(c, ci) in columns"
              :key="c.id"
              class="acd-col rounded-[14px] px-1 pt-1"
              :class="stacked ? 'pb-2' : 'pb-14'"
              :aria-label="c.name"
              tabindex="-1"
              :data-col="c.id"
              :data-folded="isFolded(c.id) || undefined"
              :data-over="over === c.id || undefined"
              @dragover="onDragOver($event, c.id)"
              @dragleave="onDragLeave($event, c.id)"
              @drop="onDrop($event, c.id)"
            >
              <button v-if="isFolded(c.id)" type="button" class="acd-strip acd-swap flex h-full w-9 flex-col items-center gap-2 rounded-[10px]" :data-strip="c.id" aria-expanded="false" :aria-label="`${c.name}, ${c.cards.length} task${c.cards.length === 1 ? '' : 's'}${c.needs ? ', needs your OK' : ''}`" @click="unfold(c.id)">
                <span class="-mb-1 grid size-9 shrink-0 place-items-center">
                  <UIcon v-if="c.id === NONE" name="i-hugeicons-inbox" class="size-[15px]" />
                  <AgentMark v-else :id="c.id" :size="12" :color="c.color" :working="c.busy" />
                </span>
                <span v-if="!loading" class="acd-count" :data-needs="c.needs || undefined">{{ c.cards.length }}</span>
                <span class="text-[13px]/5 font-medium [writing-mode:vertical-rl]">{{ c.name }}</span>
              </button>

              <template v-else>
                <header class="flex h-9 items-center gap-2 ps-2.5 pe-1.5">
                  <UIcon v-if="c.id === NONE" name="i-hugeicons-inbox" class="size-[15px] shrink-0 text-(--as-muted)" />
                  <span v-else class="grid size-4 shrink-0 place-items-center"><AgentMark :id="c.id" :size="12" :color="c.color" :working="c.busy" /></span>
                  <span class="truncate text-[13px] font-medium text-(--as-ink)">{{ c.name }}</span>
                  <template v-if="!loading">
                    <span v-if="c.id !== NONE" class="truncate text-xs/[18.571px] text-(--as-faint)">{{ c.status }}</span>
                    <span class="acd-count ms-auto">{{ c.cards.length }}</span>
                  </template>
                </header>

                <ul v-if="loading || (planning !== undefined && c.id === NONE)" class="m-0 flex list-none flex-col gap-1.5 p-0" aria-hidden="true">
                  <li v-for="i in (loading ? SKELETON_COUNT[ci % SKELETON_COUNT.length] : 4)" :key="i" class="acd-item flex h-[94px] flex-col rounded-[10px] px-3.5 pt-4">
                    <Skeleton :width="`${SKELETON[(i - 1) % 5]![0]}%`" :height="10" />
                    <Skeleton :width="`${SKELETON[(i - 1) % 5]![1]}%`" :height="9" class="mt-3" />
                    <Skeleton :width="74" :height="9" class="mt-[21px]" />
                  </li>
                </ul>

                <ul v-else-if="c.cards.length" class="m-0 flex list-none flex-col gap-1.5 p-0">
                  <li
                    v-for="t in c.cards"
                    :key="t.id"
                    class="acd-item relative rounded-[10px]"
                    :data-task="t.id"
                    :data-column="c.id"
                    :data-waiting="isWaiting(t) || undefined"
                    :data-open="isOpen(t) || undefined"
                    :data-dragged="dragged === t.id || undefined"
                    draggable="true"
                    @dragstart="onDragStart($event, t)"
                    @dragend="endDrag"
                  >
                    <button type="button" class="acd-card flex w-full flex-col gap-0.5 rounded-[10px] px-3.5 pt-[11px] pb-2.5 text-start" :aria-label="cardLabel(t)" :aria-current="isOpen(t) || undefined" @click="open(t)">
                      <b class="acd-title w-full truncate text-[13px]/5 font-medium">{{ t.title }}</b>
                      <span :key="line(t)" class="acd-line acd-swap w-full truncate text-[12.5px]/[19px]">{{ line(t) }}</span>
                      <span class="mt-1.5 flex h-6 w-full items-center gap-[7px]">
                        <StageMark :stage="t.stage" />
                        <span class="acd-word text-[12.5px]">{{ STAGE_WORD[t.stage] }}</span>
                        <span v-if="!t.needsYou" class="ms-auto flex items-center gap-1 text-xs/[18.571px] text-(--as-faint) tabular-nums">
                          <span v-if="maker(t)" class="grid size-4 place-items-center opacity-35"><AgentMark :id="maker(t)!.id" :size="12" :color="maker(t)!.color" /></span>
                          {{ time(t) }}
                        </span>
                      </span>
                    </button>
                    <button v-if="t.needsYou" type="button" class="acd-solid absolute end-2.5 bottom-2.5 h-6 rounded-md px-[9px] text-xs font-medium" :aria-label="`Approve ${t.title}`" @click="decide(t, true)">
                      Approve
                    </button>
                  </li>
                </ul>
                <p v-else-if="!c.done.length" class="m-0 px-2.5 pt-0.5 text-[12.5px]/[19px] text-(--as-faint)">
                  Nothing to do
                </p>

                <div v-if="c.done.length" class="mt-1">
                  <button type="button" class="acd-quiet flex h-[30px] w-full items-center gap-2 rounded-[10px] ps-[11px] pe-2 text-[12.5px] text-(--as-muted)" :data-done="c.id" :aria-expanded="openDone.includes(c.id)" @click="toggleDone(c.id)">
                    <StageMark stage="done" />
                    <span :key="c.done.length" class="acd-swap tabular-nums">{{ c.done.length }} done</span>
                    <UIcon name="i-hugeicons-arrow-down-01" class="acd-chevron ms-auto size-[13px] text-(--as-faint)" />
                  </button>
                  <ul v-if="openDone.includes(c.id)" class="acd-in acd-in-fast m-0 list-none p-0">
                    <li v-for="t in c.done" :key="t.id">
                      <button type="button" class="acd-quiet flex h-[30px] w-full items-center gap-2 rounded-[10px] ps-8 pe-2 text-[12.5px] text-(--as-muted)" :aria-current="isOpen(t) || undefined" :aria-label="cardLabel(t)" @click="open(t)">
                        <span class="truncate">{{ t.title }}</span>
                        <span class="ms-auto shrink-0 text-xs text-(--as-faint) tabular-nums">{{ time(t) }}</span>
                      </button>
                    </li>
                  </ul>
                </div>
              </template>
            </section>
          </div>
        </div>
      </div>

      <template #tab-task>
        <div v-if="!current" class="grid flex-1 place-items-center">
          <EmptyState bare title="Nothing open" text="Pick a task to see who had it, what it waits for and what comes after it." class="max-w-[270px]" />
        </div>
        <div v-else class="grid content-start gap-6 px-2 pt-2 pb-6 text-[13px]">
          <div class="grid gap-2">
            <h2 class="acd-panel-title m-0 text-[15px]/[22px] font-medium text-(--as-ink)" tabindex="-1">
              {{ current.title }}
            </h2>
            <p v-if="current.description" class="m-0 text-[13px]/5 text-(--as-text)">
              {{ current.description }}
            </p>
            <div v-if="current.needsYou" class="mt-1.5 flex gap-2">
              <button type="button" class="acd-solid h-7 rounded-lg px-3 font-medium" @click="decide(current, true)">
                Approve
              </button>
              <button type="button" class="acd-second h-7 rounded-lg px-3 font-medium" @click="decide(current, false)">
                Send back
              </button>
            </div>
          </div>

          <dl class="m-0 grid grid-cols-[76px_1fr] items-center gap-y-0.5 text-(--as-ink)">
            <dt>Stage</dt>
            <dd>
              <StageMark :stage="current.stage" />{{ STAGE_WORD[current.stage] }}
            </dd>
            <dt>Agent</dt>
            <dd>
              <template v-if="current.stage === 'done'">
                <span v-if="agentOf(current.agent)" class="grid size-4 place-items-center"><AgentMark :id="current.agent!" :size="12" :color="agentOf(current.agent)!.color" /></span>{{ agentOf(current.agent)?.name ?? 'Unassigned' }}
              </template>
              <DropdownMenu v-else :items="handOver" title="Hand over to" :width="167" click-focus="item">
                <template #trigger="{ open: menuOpen, triggerProps }">
                  <button type="button" class="acd-quiet -ms-2 flex h-7 items-center gap-2 rounded-[7px] px-2 text-(--as-ink)" :data-open="menuOpen || undefined" :aria-label="`Agent: ${agentOf(current.agent)?.name ?? 'Unassigned'} – hand over`" v-bind="triggerProps">
                    <span v-if="agentOf(current.agent)" class="grid size-4 place-items-center"><AgentMark :id="current.agent!" :size="12" :color="agentOf(current.agent)!.color" :working="current.stage !== 'planned'" /></span>
                    <UIcon v-else name="i-hugeicons-inbox" class="size-[15px] text-(--as-muted)" />
                    {{ agentOf(current.agent)?.name ?? 'Unassigned' }}
                    <UIcon name="i-hugeicons-arrow-down-01" class="size-[13px] text-(--as-faint)" />
                  </button>
                </template>
              </DropdownMenu>
            </dd>
            <template v-if="time(current)">
              <dt>{{ current.stage === 'done' ? 'Took' : 'For' }}</dt>
              <dd class="tabular-nums">
                {{ time(current) }}
              </dd>
            </template>
          </dl>

          <section v-for="s in links" :key="s.label" class="grid gap-2">
            <h3 class="acd-h3">
              {{ s.label }}
            </h3>
            <ul class="-mx-2 my-0 grid list-none gap-0.5 p-0">
              <li v-for="t in s.tasks" :key="t.id">
                <button type="button" class="acd-quiet flex h-8 w-full items-center gap-2 rounded-lg px-2 text-start text-(--as-ink)" :aria-label="cardLabel(t)" @click="open(t)">
                  <StageMark :stage="t.stage" />
                  <span class="min-w-0 flex-1 truncate">{{ t.title }}</span>
                  <span v-if="agentOf(t.agent)" class="grid size-4 place-items-center"><AgentMark :id="t.agent!" :size="12" :color="agentOf(t.agent)!.color" /></span>
                </button>
              </li>
            </ul>
          </section>

          <section class="grid gap-2">
            <h3 class="acd-h3">
              What happened
            </h3>
            <ol v-if="current.steps?.length" class="m-0 grid list-none gap-2.5 p-0">
              <li v-for="(s, i) in current.steps" :key="i" class="flex items-start gap-2">
                <span class="mt-0.5 grid size-4 shrink-0 place-items-center">
                  <AgentMark v-if="agentOf(s.agent) || s.agent === lead.id" :id="s.agent!" :size="12" :color="agentOf(s.agent)?.color ?? lead.color ?? 'var(--acd-lead)'" />
                  <UIcon v-else name="i-hugeicons-user" class="size-3.5 text-(--as-muted)" />
                </span>
                <span class="min-w-0 flex-1 text-[13px]/5 text-(--as-text)">{{ s.label }}</span>
                <time v-if="s.at" class="shrink-0 text-xs/5 text-(--as-faint) tabular-nums" :datetime="new Date(s.at).toISOString()">{{ ago(now - s.at) }}</time>
              </li>
            </ol>
            <p v-else class="m-0 text-[13px]/5 text-(--as-faint)">
              Nothing yet – it hasn't started
            </p>
          </section>
        </div>
      </template>

      <template #overlay>
        <ShellToast v-if="toast" :key="toast.id">{{ toast.text }}</ShellToast>
      </template>
    </AppShell>
  </div>
</template>

<style>
@property --acd-fill {
  syntax: "<color>";
  inherits: false;
  initial-value: transparent;
}
.acd-root {
  --acd-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  --acd-lead: rgba(0, 96, 226, 0.78);
  --acd-column: rgba(0, 0, 0, 0.02);
  --acd-wait: #f9f9f9;
  --acd-lift: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 2px 6px -1px rgba(0, 0, 0, 0.08), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
:where(.dark, [data-theme="dark"]) .acd-root {
  --acd-lead: #4d8dff;
  --acd-column: rgba(255, 255, 255, 0.03);
  --acd-wait: #171719;
  --acd-lift: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 6px 0 rgba(0, 0, 0, 0.4);
}
/* Room for the shell's button that opens the work area */
.acd-bar { padding-inline-end: 52px; }
.as-root:not([data-narrow]) .acd-bar[data-panel] { padding-inline-end: 12px; }
.acd-scroll {
  mask-image: linear-gradient(#000 calc(100% - 48px), transparent);
}
.acd-col {
  --acd-fill: var(--acd-column);
  flex: 1 1 0;
  min-width: 186px;
  background: linear-gradient(var(--acd-fill) 55%, transparent);
  outline: none;
  transition: --acd-fill 160ms, flex 320ms var(--acd-ease), min-width 320ms var(--acd-ease);
}
.acd-col[data-folded] { flex: 0 0 44px; min-width: 44px; }
.acd-col[data-over] { --acd-fill: color-mix(in srgb, var(--as-file-doc) 12%, transparent); }
[data-stacked] .acd-col { flex: none; min-width: 0; background: var(--acd-fill); }
.acd-count {
  flex-shrink: 0;
  min-width: 20px;
  padding: 0 5px;
  border-radius: 6px;
  background: var(--as-chip);
  color: var(--as-muted);
  font-size: 11.5px;
  line-height: 18px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.acd-count[data-needs] { background: var(--as-ink); color: var(--as-card); }
.acd-strip { color: var(--as-muted); transition: color 140ms; }
.acd-strip:hover { color: var(--as-ink); }

.acd-item {
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  transition: box-shadow 160ms, opacity 220ms, background-color 500ms;
}
.acd-item[data-task]:is(:hover, [data-open]) { box-shadow: var(--acd-lift); }
.acd-item[data-dragged] { opacity: 0.45; }
.acd-title { color: var(--as-ink); transition: color 500ms; }
.acd-line { color: var(--as-muted); }
.acd-word { color: var(--as-text); }
.acd-item[data-waiting] { background: var(--acd-wait); box-shadow: 0 0 0 0.5px var(--as-line-strong); }
.acd-item[data-waiting] .acd-title { color: var(--as-muted); }
.acd-item[data-waiting] :is(.acd-line, .acd-word) { color: var(--as-faint); }
.acd-ghost {
  position: absolute !important;
  top: 0;
  left: 0;
  z-index: 4;
  margin: 0;
  list-style: none;
  pointer-events: none;
  transform-origin: 0 0;
}

.acd-solid { background: var(--as-ink); color: #fff; transition: opacity 140ms; }
:where(.dark, [data-theme="dark"]) .acd-solid { color: #1b1b1e; }
.acd-solid:hover { opacity: 0.88; }
.acd-second { background: var(--as-card); color: var(--as-ink); box-shadow: var(--as-shadow-card); transition: box-shadow 140ms; }
.acd-second:hover { box-shadow: var(--acd-lift); }
.acd-quiet { transition: background-color 140ms, color 140ms; }
.acd-quiet:is(:hover, [data-open], [aria-current]) { background: var(--as-hover); color: var(--as-ink); }
.acd-chevron { transition: rotate 220ms; }
[aria-expanded="true"] > .acd-chevron { rotate: 180deg; }

.acd-field { background: var(--as-card); box-shadow: var(--as-shadow-card), 0 0 0 0.5px var(--as-line-strong); transition: box-shadow 160ms; }
.acd-field:focus-within { box-shadow: var(--acd-lift), 0 0 0 1px var(--as-line-strong); }
.acd-textarea { min-height: 72px; max-height: 180px; field-sizing: content; }
.acd-textarea::placeholder { color: var(--as-faint); }
.acd-send { background: var(--as-ink); color: var(--as-card); transition: opacity 160ms; }
.acd-send:disabled { opacity: 0.25; }
.acd-hint { background: var(--acd-column); color: var(--as-muted); transition: background-color 140ms, color 140ms; }
.acd-hint:hover { background: var(--as-chip); color: var(--as-ink); }

.acd-root dt { color: var(--as-muted); }
.acd-root dd { display: flex; align-items: center; gap: 8px; min-height: 28px; margin: 0; }
.acd-h3 { margin: 0; color: var(--as-muted); font-size: 12px; font-weight: 500; line-height: 16px; }
.acd-panel-title { outline: none !important; }

/* Only an agent's own squares twinkle here */
.acd-root .abd-mark[data-working] i:not([data-on]) { opacity: 0; animation: none; }

.acd-swap { animation: acd-swap 420ms both; }
.acd-in { animation: acd-in 320ms var(--acd-ease) both; }
.acd-in-fast { animation-duration: 240ms; }
@keyframes acd-swap { from { opacity: 0; filter: blur(3px); } }
@keyframes acd-in { from { opacity: 0; transform: translateY(8px); } }
@media (prefers-reduced-motion: reduce) {
  .acd-swap, .acd-in { animation: none; }
  .acd-col, .acd-item, .acd-title, .acd-chevron { transition: none; }
}
</style>
