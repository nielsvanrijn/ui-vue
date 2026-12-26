<script lang="ts">
export type AgentTaskStatus = 'running' | 'waiting' | 'done' | 'failed'
export type AgentInboxView = 'board' | 'list'

export interface AgentTask {
  id: string
  title: string
  /** One or two sentences – clamped to two lines until the card opens */
  description?: string
  /** The model or agent on it – "Opus 5.5" */
  agent: string
  status: AgentTaskStatus
  /** Epoch ms – running and waiting tasks tick from here */
  startedAt?: number
  /** Final time in ms for finished tasks */
  elapsed?: number
  tools?: number
  sources?: number
  /** Oldest first */
  steps?: { label: string, time?: string }[]
}

const COLUMNS = [
  { id: 'needs', label: 'Needs you', statuses: ['waiting', 'failed'] },
  { id: 'running', label: 'Running', statuses: ['running'] },
  { id: 'done', label: 'Done', statuses: ['done'] },
] as const

function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
  const h = Math.floor(s / 3600)
  return h < 24 ? `${h}h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}m` : `${Math.floor(h / 24)}d ${h % 24}h`
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface AgentInboxProps {
  tasks: AgentTask[]
  /** Approve on a waiting task – without it the task turns running inside the board */
  onApprove?: (task: AgentTask) => void
  /** Reject on a waiting task – without it the task turns failed */
  onReject?: (task: AgentTask) => void
  /** Retry on a failed task – without it the task runs again and its clock starts over */
  onRetry?: (task: AgentTask) => void
  /** Shows an Open button on running and done tasks */
  onOpen?: (task: AgentTask) => void
  /** Heading in the bar, after "Agents /" */
  title?: string
  /** A button in the bar next to the layout switch */
  action?: { label: string, icon?: string, onClick: () => void }
  /** Layout, for v-model:view */
  view?: AgentInboxView
  defaultView?: AgentInboxView
  /** Id of the unfolded task, for v-model:open */
  open?: string | null
  defaultOpen?: string | null
}

const props = withDefaults(defineProps<AgentInboxProps>(), {
  title: 'Agent inbox',
  view: undefined,
  defaultView: 'board',
  open: undefined,
  defaultOpen: null,
})
const emit = defineEmits<{
  'update:view': [view: AgentInboxView]
  'update:open': [id: string | null]
}>()

const uid = useId()
const viewState = ref<AgentInboxView>(props.defaultView)
// Below 620px a container query stacks the board and hides the layout switch; this only keeps List from showing there
const narrow = ref(false)
const currentView = computed<AgentInboxView>(() => (narrow.value ? 'board' : (props.view ?? viewState.value)))
function setView(v: AgentInboxView) {
  if (props.view === undefined) viewState.value = v
  emit('update:view', v)
}

// Without handlers the board runs the task itself
const local = ref<Record<string, Partial<AgentTask>>>({})
const now = ref(0)
const all = computed(() => props.tasks.map(t => ({ ...t, ...local.value[t.id] })))

function patch(t: AgentTask, p: Partial<AgentTask>) {
  local.value = { ...local.value, [t.id]: { ...local.value[t.id], ...p } }
}
function approve(t: AgentTask) {
  if (props.onApprove) props.onApprove(t)
  else patch(t, { status: 'running', startedAt: Date.now(), steps: [...(t.steps ?? []), { label: 'Approved by you – running', time: 'now' }] })
}
function reject(t: AgentTask) {
  if (props.onReject) props.onReject(t)
  else patch(t, { status: 'failed', elapsed: t.startedAt ? Date.now() - t.startedAt : undefined, steps: [...(t.steps ?? []), { label: 'Rejected', time: 'now' }] })
}
function retry(t: AgentTask) {
  if (props.onRetry) props.onRetry(t)
  else patch(t, { status: 'running', startedAt: Date.now(), elapsed: undefined, steps: [...(t.steps ?? []), { label: 'Retrying', time: 'now' }] })
}
// Local changes are dropped as soon as the parent's task says something new
watch(() => props.tasks, (next, prev) => {
  const changed = next.filter(t => prev?.find(p => p.id === t.id)?.status !== t.status).map(t => t.id)
  if (!changed.length) return
  const copy = { ...local.value }
  changed.forEach(id => delete copy[id])
  local.value = copy
})

// A changed card shows its new state in place first, then glides to its column
const placed = ref<Record<string, AgentTaskStatus>>(Object.fromEntries(props.tasks.map(t => [t.id, t.status])))
const moveTimers = new Map<string, ReturnType<typeof setTimeout>>()
watch(all, (tasks) => {
  for (const t of tasks) {
    if (!(t.id in placed.value)) placed.value[t.id] = t.status
    else if (placed.value[t.id] !== t.status && !moveTimers.has(t.id)) {
      moveTimers.set(t.id, setTimeout(() => {
        moveTimers.delete(t.id)
        const latest = all.value.find(x => x.id === t.id)
        if (latest) placed.value = { ...placed.value, [t.id]: latest.status }
      }, 850))
    }
  }
}, { deep: true })

// Cards that just changed column go on top of their new column
const order = ref<Record<string, number>>({})
let seq = 0
watch(placed, (p, old) => {
  for (const id in p) if (old && old[id] && old[id] !== p[id]) order.value = { ...order.value, [id]: ++seq }
})

const columns = computed(() => COLUMNS.map(c => ({
  ...c,
  tasks: all.value
    .filter(t => (c.statuses as readonly string[]).includes(placed.value[t.id] ?? t.status))
    .map((t, i) => ({ t, k: order.value[t.id] ? -order.value[t.id]! : i }))
    .sort((a, b) => a.k - b.k)
    .map(x => x.t),
})))
const listTasks = computed(() => columns.value.flatMap(c => c.tasks))

const needCount = computed(() => all.value.filter(t => t.status === 'waiting' || t.status === 'failed').length)
const runCount = computed(() => all.value.filter(t => t.status === 'running').length)

const openState = ref<string | null>(props.defaultOpen)
const openId = computed(() => (props.open === undefined ? openState.value : props.open))
function setOpen(id: string | null) {
  if (props.open === undefined) openState.value = id
  emit('update:open', id)
}
function toggle(id: string) {
  setOpen(openId.value === id ? null : id)
}
const root = ref<HTMLElement>()
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !openId.value) return
  const id = openId.value
  setOpen(null)
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-card="${id}"] [data-trigger]`)?.focus())
}

// FLIP: remember where every card was before a re-render, then glide from there
function rects() {
  const out = new Map<string, DOMRect>()
  root.value?.querySelectorAll<HTMLElement>('[data-card]').forEach(el => out.set(el.dataset.card!, el.getBoundingClientRect()))
  return out
}
const reduced = ref(false)
watch([placed, currentView], async () => {
  if (!root.value || reduced.value) return
  const before = rects()
  await nextTick()
  root.value?.querySelectorAll<HTMLElement>('[data-card]').forEach((el) => {
    const was = before.get(el.dataset.card!)
    if (!was) return
    const r = el.getBoundingClientRect()
    const dx = was.left - r.left
    const dy = was.top - r.top
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(0.32, 0.72, 0.24, 1)' })
  })
}, { flush: 'pre' })

let tick: ReturnType<typeof setInterval> | undefined
let ro: ResizeObserver | undefined
onMounted(() => {
  now.value = Date.now()
  tick = setInterval(() => (now.value = Date.now()), 250)
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (root.value && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(([e]) => {
      narrow.value = (e?.contentRect.width ?? 999) < 620
    })
    ro.observe(root.value)
  }
})
onBeforeUnmount(() => {
  clearInterval(tick)
  ro?.disconnect()
  moveTimers.forEach(clearTimeout)
})

function time(t: AgentTask) {
  if (t.status === 'failed') return 'Failed'
  if ((t.status === 'running' || t.status === 'waiting') && t.startedAt != null) return now.value ? clock(now.value - t.startedAt) : ''
  return t.elapsed != null ? clock(t.elapsed) : ''
}
// Stacked columns (620px down to 360px) have room to say what the clock means
function boardPrefix(t: AgentTask) {
  if (!time(t)) return ''
  return t.status === 'running' ? 'Running · ' : t.status === 'done' ? 'Done in ' : ''
}
</script>

<template>
  <section ref="root" class="ainb @container w-full min-w-0 text-[13px] leading-5" @keydown="onKey">
    <span class="sr-only" role="status" aria-live="polite">{{ needCount }} {{ needCount === 1 ? 'needs' : 'need' }} you, {{ runCount }} running</span>

    <header class="mb-3 flex h-8 items-center gap-3 px-0.5">
      <h3 class="m-0 flex min-w-0 items-center gap-2.5 text-[14px] leading-5 font-normal">
        <span class="ainb-dim">Agents</span>
        <span class="ainb-faint font-medium" aria-hidden="true">/</span>
        <span class="ainb-fg truncate font-medium">{{ title }}</span>
      </h3>
      <div class="ms-auto flex items-center gap-2">
        <UButton v-if="action" :label="action.label" :icon="action.icon ?? 'i-lucide-plus'" color="neutral" variant="outline" size="sm" @click="action.onClick()" />
        <div role="radiogroup" aria-label="Layout" class="ainb-col flex items-center @max-[620px]:hidden gap-0.5 rounded-[10px] p-[3px]">
          <button
            v-for="v in (['board', 'list'] as const)"
            :key="v"
            type="button"
            role="radio"
            :aria-checked="currentView === v"
            class="ainb-seg inline-flex h-[26px] cursor-pointer items-center gap-1.5 rounded-[7px] px-2.5 text-[12.5px] leading-5 font-medium focus-visible:outline-2 focus-visible:outline-primary"
            :data-on="currentView === v || undefined"
            @click="setView(v)"
          >
            <svg v-if="v === 'board'" class="size-[13px]" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><rect x="1.8" y="2.2" width="3.2" height="9.6" rx="1" /><rect x="8.9" y="2.2" width="3.2" height="6.4" rx="1" /></svg>
            <svg v-else class="size-[13px]" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" aria-hidden="true"><path d="M2.2 3.6h9.6M2.2 7h9.6M2.2 10.4h9.6" /></svg>
            {{ v === 'board' ? 'Board' : 'List' }}
          </button>
        </div>
      </div>
    </header>

    <div v-if="currentView === 'board'" class="grid grid-cols-3 items-start gap-2 @max-[620px]:grid-cols-[minmax(0,1fr)]">
      <section
        v-for="col in columns"
        :key="col.id"
        :aria-labelledby="`${uid}-${col.id}`"
        class="ainb-col rounded-[14px] p-1"
      >
        <header class="grid h-[34px] grid-cols-[20px_1fr_auto] items-center ps-2.5 pe-2 @max-[620px]:grid-cols-[20px_auto_1fr] @max-[620px]:gap-x-1">
          <svg class="ainb-info size-3.5 opacity-70" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><path d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z" /><circle cx="11.6" cy="11.4" r="1.1" opacity="0.55" /></svg>
          <h4 :id="`${uid}-${col.id}`" class="ainb-dim m-0 truncate text-[11px] leading-5 font-medium tracking-[0.08em] text-center uppercase @max-[620px]:text-left">
            {{ col.label }}
          </h4>
          <span class="ainb-badge ainb-muted grid h-[18px] min-w-5 place-items-center rounded-md px-[5px] text-[11px] leading-5 font-medium tabular-nums @max-[620px]:justify-self-start">{{ col.tasks.length }}</span>
        </header>
        <ul class="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-1.5 p-0">
          <li
            v-for="t in col.tasks"
            :key="t.id"
            :data-card="t.id"
            :data-status="t.status"
            :data-open="openId === t.id || undefined"
            class="ainb-card rounded-[10px]"
          >
            <button
              type="button"
              data-trigger
              class="grid w-full cursor-pointer gap-1.5 rounded-[10px] pt-3 pe-3.5 pb-3 ps-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              :aria-expanded="openId === t.id"
              :aria-controls="`${uid}-d-${t.id}`"
              @click="toggle(t.id)"
            >
              <span class="flex min-w-0 items-center gap-2.5">
                <span class="grid h-5 w-4 shrink-0 place-items-center" :class="`ainb-s-${t.status}`">
                  <svg class="ainb-tone size-3.5" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><path d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z" /><circle cx="11.6" cy="11.4" r="1.1" opacity="0.55" /></svg>
                </span>
                <span class="ainb-fg truncate text-[14px] leading-5 font-medium">{{ t.title }}</span>
              </span>
              <span v-if="t.description" class="ainb-muted text-[13px] leading-[19px]" :class="openId !== t.id && 'line-clamp-2'">{{ t.description }}</span>
              <span class="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 pt-1 text-[12.5px] leading-5 tabular-nums">
                <span :key="t.status" class="ainb-pop ainb-muted flex min-w-0 items-center gap-2" :class="[`ainb-s-${t.status}`, t.status === 'waiting' && 'basis-full @max-[620px]:basis-auto']">
                  <span class="ainb-tone grid size-3 shrink-0 place-items-center" aria-hidden="true">
                    <svg v-if="t.status === 'running'" class="ainb-ring size-3" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6">
                      <circle cx="6" cy="6" r="4.6" stroke-opacity="0.25" />
                      <path d="M6 1.4a4.6 4.6 0 0 1 4.6 4.6" stroke-linecap="round" />
                    </svg>
                    <svg v-else-if="t.status === 'failed'" class="size-3" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.8" fill="currentColor" /><path class="ainb-cut" d="M6 3.6v2.8M6 8.3v.1" stroke-width="1.5" stroke-linecap="round" /></svg>
                    <svg v-else-if="t.status === 'waiting'" class="size-3" viewBox="0 0 12 12" fill="currentColor"><path d="M6 1.6 11 10.2H1Z" /></svg>
                    <svg v-else class="size-3" viewBox="0 0 12 12" fill="currentColor"><circle cx="6" cy="6" r="3.4" /></svg>
                  </span>
                  <span class="min-w-0 truncate"><template v-if="t.status === 'waiting'">Waiting for you · </template><span v-else-if="boardPrefix(t)" class="hidden @min-[360px]:@max-[620px]:inline">{{ boardPrefix(t) }}</span>{{ time(t) }}</span>
                </span>
                <span class="ainb-dim flex shrink-0 items-center text-[12px] leading-5" :class="t.status === 'waiting' ? '@max-[620px]:ms-auto' : 'ms-auto'">
                  <span v-if="t.sources != null" class="inline-flex items-center gap-[5px] px-[9px]" :title="`${t.sources} sources`">
                    <svg class="size-3" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" aria-hidden="true"><circle cx="5.2" cy="5.2" r="3.3" /><path d="m7.7 7.7 2.6 2.6" /></svg>{{ t.sources }}
                  </span>
                  <span v-if="t.tools != null" class="ainb-sep inline-flex items-center gap-[5px] ps-[9px]" :title="`${t.tools} tool calls`">
                    <span class="grid size-3 place-items-center" aria-hidden="true"><UIcon name="i-lucide-wrench" class="size-[11px]" /></span>{{ t.tools }}
                  </span>
                </span>
              </span>
            </button>

            <div
              :id="`${uid}-d-${t.id}`"
              class="ainb-fold grid"
              :data-open="openId === t.id || undefined"
              :inert="openId !== t.id || undefined"
            >
              <div class="min-h-0 overflow-hidden">
                <div class="ainb-line ms-3 me-3.5 border-t pt-2.5 pb-3">
                  <div v-if="t.agent" class="ainb-dim text-[12px] leading-5">
                    {{ t.agent }}
                  </div>
                  <ol v-if="t.steps?.length" class="ainb-steps m-0 mt-1.5 grid list-none gap-[5px] p-0 ps-3">
                    <li v-for="(s, i) in t.steps.slice(-4)" :key="s.label" class="relative flex gap-2.5 text-[12.5px] leading-[18px]" :data-last="i === Math.min(t.steps.length, 4) - 1 || undefined">
                      <span class="ainb-muted min-w-0 flex-1">{{ s.label }}</span>
                      <time v-if="s.time" class="ainb-dim shrink-0">{{ s.time }}</time>
                    </li>
                  </ol>
                  <div class="mt-2.5 flex flex-wrap justify-end gap-1.5">
                    <template v-if="t.status === 'waiting'">
                      <button type="button" class="ainb-btn" @click="reject(t)">
                        Reject
                      </button>
                      <button type="button" class="ainb-btn" data-solid @click="approve(t)">
                        Approve
                      </button>
                    </template>
                    <button v-else-if="t.status === 'failed'" type="button" class="ainb-btn" data-solid @click="retry(t)">
                      Retry
                    </button>
                    <button v-else-if="onOpen" type="button" class="ainb-btn" @click="onOpen(t)">
                      Open
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </li>
        </ul>
        <p v-if="!col.tasks.length" class="ainb-dim m-0 py-4 text-center text-[12.5px]">
          Nothing here
        </p>
      </section>
    </div>

    <!-- List: one card per task in column order -->
    <ul v-else class="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-1.5 p-0">
      <li v-for="t in listTasks" :key="t.id" :data-card="t.id" :data-status="t.status" :data-open="openId === t.id || undefined" class="ainb-card rounded-[10px]">
        <button
          type="button"
          data-trigger
          class="flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          :aria-expanded="openId === t.id"
          :aria-controls="`${uid}-l-${t.id}`"
          @click="toggle(t.id)"
        >
          <span class="grid h-5 w-4 shrink-0 place-items-center" :class="`ainb-s-${t.status}`">
            <svg class="ainb-tone size-3.5" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><path d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z" /><circle cx="11.6" cy="11.4" r="1.1" opacity="0.55" /></svg>
          </span>
          <span class="min-w-0 flex-1">
            <span class="ainb-fg block truncate text-[14px] font-medium">{{ t.title }}</span>
            <span v-if="t.description" class="ainb-dim block truncate text-[12.5px]">{{ t.description }}</span>
          </span>
          <span class="ainb-muted inline-flex shrink-0 items-center gap-2 text-[12.5px] tabular-nums" :class="`ainb-s-${t.status}`">
            <svg v-if="t.status === 'running'" class="ainb-ring ainb-tone size-3" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
              <circle cx="6" cy="6" r="4.6" stroke-opacity="0.25" />
              <path d="M6 1.4a4.6 4.6 0 0 1 4.6 4.6" stroke-linecap="round" />
            </svg>
            <svg v-else-if="t.status === 'done'" class="ainb-tone size-3" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><circle cx="6" cy="6" r="3.4" /></svg>
            {{ t.status === 'waiting' ? 'Needs you' : time(t) }}
          </span>
        </button>
        <div
          :id="`${uid}-l-${t.id}`"
          class="ainb-fold grid"
          :data-open="openId === t.id || undefined"
          :inert="openId !== t.id || undefined"
        >
          <div class="min-h-0 overflow-hidden">
            <div class="ainb-line grid gap-2.5 border-t px-3 pt-2.5 pb-3 ps-9">
              <ol v-if="t.steps?.length" class="m-0 grid list-none gap-1.5 p-0">
                <li v-for="s in t.steps.slice(-4)" :key="s.label" class="flex items-baseline gap-2 text-[12.5px]">
                  <span class="ainb-muted min-w-0 flex-1">{{ s.label }}</span>
                  <time v-if="s.time" class="ainb-dim shrink-0">{{ s.time }}</time>
                </li>
              </ol>
              <div class="flex flex-wrap justify-end gap-1.5">
                <template v-if="t.status === 'waiting'">
                  <button type="button" class="ainb-btn" @click="reject(t)">
                    Reject
                  </button>
                  <button type="button" class="ainb-btn" data-solid @click="approve(t)">
                    Approve
                  </button>
                </template>
                <button v-else-if="t.status === 'failed'" type="button" class="ainb-btn" data-solid @click="retry(t)">
                  Retry
                </button>
                <button v-else-if="onOpen" type="button" class="ainb-btn" @click="onOpen(t)">
                  Open
                </button>
              </div>
            </div>
          </div>
        </div>
      </li>
    </ul>
  </section>
</template>

<style>
.ainb {
  --ainb-fg: #1c1c1f;
  --ainb-muted: #55555c;
  --ainb-dim: #8e8e96;
  --ainb-faint: #b4b4bb;
  --ainb-col: #f4f4f5;
  --ainb-card: #fff;
  --ainb-line: #e9e9ec;
  --ainb-line-open: #dcdce1;
  --ainb-badge: rgb(166 81 240 / 0.06);
  --ainb-lift: 0 4px 14px -6px rgb(166 81 240 / 0.12);
  --ainb-waiting: #e8b000;
  --ainb-failed: #f04438;
  --ainb-running: #4fb0fe;
  --ainb-done: #1e8a4f;
  color: var(--ainb-muted);
}
.dark .ainb {
  --ainb-fg: #ededed;
  --ainb-muted: #b6b6bd;
  --ainb-dim: #85858d;
  --ainb-faint: #5c5c63;
  --ainb-col: #161618;
  --ainb-card: #1e1e21;
  --ainb-line: #2c2c31;
  --ainb-line-open: #3a3a40;
  --ainb-badge: rgb(255 255 255 / 0.07);
  --ainb-lift: 0 6px 18px -8px rgb(0 0 0 / 0.6);
  --ainb-waiting: #e6c24d;
  --ainb-failed: #ff6b5f;
  --ainb-done: #5fc88a;
}
.ainb-fg { color: var(--ainb-fg); }
.ainb-muted { color: var(--ainb-muted); }
.ainb-dim { color: var(--ainb-dim); }
.ainb-faint { color: var(--ainb-faint); }
.ainb-col { background: var(--ainb-col); }
.ainb-badge { background: var(--ainb-badge); }
.ainb-line { border-color: var(--ainb-line); }
.ainb-info { color: var(--ainb-running); }
.ainb-s-waiting .ainb-tone { color: var(--ainb-waiting); }
.ainb-s-failed .ainb-tone { color: var(--ainb-failed); }
.ainb-s-running .ainb-tone { color: var(--ainb-running); }
.ainb-s-done .ainb-tone { color: var(--ainb-done); }
.ainb-cut { stroke: var(--ainb-card); }
.ainb-sep { border-inline-start: 1px solid var(--ainb-line); }

.ainb-seg {
  color: var(--ainb-dim);
  transition: background-color 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;
}
.ainb-seg:hover { color: var(--ainb-fg); }
.ainb-seg[data-on] {
  color: var(--ainb-fg);
  background: var(--ainb-card);
  box-shadow: 0 1px 2px rgb(166 81 240 / 0.08), 0 0 0 1px rgb(166 81 240 / 0.04);
}

.ainb-card {
  background: var(--ainb-card);
  box-shadow: 0 0 0 1px var(--ainb-line), 0 1px 2px rgb(166 81 240 / 0.04);
  transition: box-shadow 0.2s ease;
}
.ainb-card[data-open] {
  box-shadow: 0 0 0 1px var(--ainb-line-open), var(--ainb-lift);
}

.ainb-fold {
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows 0.46s cubic-bezier(0.32, 0.72, 0.24, 1), opacity 0.24s ease;
}
.ainb-fold[data-open] {
  grid-template-rows: 1fr;
  opacity: 1;
  transition: grid-template-rows 0.46s cubic-bezier(0.32, 0.72, 0.24, 1), opacity 0.32s ease 0.1s;
}

.ainb-steps li::before {
  content: "";
  position: absolute;
  inset-inline-start: -12px;
  top: 7px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--ainb-faint);
}
.ainb-steps li[data-last]::before { background: var(--ainb-fg); }
.ainb-steps li:not([data-last])::after {
  content: "";
  position: absolute;
  inset-inline-start: -10.5px;
  top: 15px;
  bottom: -8px;
  width: 1px;
  background: var(--ainb-line);
}

.ainb-btn {
  display: inline-flex;
  align-items: center;
  height: 28px;
  padding: 0 12px;
  border-radius: 8px;
  font-size: 12.5px;
  line-height: 20px;
  font-weight: 500;
  cursor: pointer;
  color: var(--ainb-fg);
  background: var(--ainb-card);
  box-shadow: inset 0 0 0 1px var(--ainb-line);
  transition: background-color 0.16s ease;
}
.ainb-btn:hover { background: var(--ainb-col); }
.ainb-btn[data-solid] {
  color: var(--ainb-card);
  background: var(--ainb-fg);
  box-shadow: none;
}
.ainb-btn[data-solid]:hover { opacity: 0.9; }
.ainb-btn:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}

.ainb-ring {
  animation: ainb-spin 0.9s linear infinite;
}
.ainb-pop {
  animation: ainb-pop 360ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards;
}
@keyframes ainb-spin {
  to { transform: rotate(360deg); }
}
@keyframes ainb-pop {
  from { opacity: 0; transform: scale(0.96); }
}
@media (prefers-reduced-motion: reduce) {
  .ainb *,
  .ainb *::after {
    animation: none !important;
    transition: none !important;
  }
}
</style>
