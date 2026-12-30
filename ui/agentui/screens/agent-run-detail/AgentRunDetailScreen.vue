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
const KIND_ICON = { llm: 'i-hugeicons-circle-dot-dashed', tool: 'i-hugeicons-wrench-01', agent: 'i-hugeicons-user' } as const
const LEGEND = [['llm', 'Thinking'], ['tool', 'Tool call'], ['agent', 'Sub-agent'], ['error', 'Failed']] as const
const SKELETON_ROWS = [[120, 0, 0.09], [90, 0.1, 0.06], [110, 0.22, 0.14], [140, 0.4, 0.3], [80, 0.74, 0.04], [100, 0.82, 0.12]] as const
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { glider } from '../../agents/_shared/glide'
import AppShell from '../app-shell/AppShell.vue'
import ShellToast from '../app-shell/ShellToast.vue'
import { useWorkArea, type ShellUser, type WorkAreaTab } from '../app-shell/shell'
import AgentMark from '../../agents/handoff-swimlanes/AgentMark.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import { KIND_LABEL, appOf, axisLabel, euro, hhmm, kTokens, niceAxis, secs, type ArdRun, type ArdStep } from './run-detail'

const props = withDefaults(defineProps<{
  run: ArdRun
  /** Seconds since the run started, while it is live; without it the run shows as finished */
  elapsed?: number
  /** The step open on the right at the start */
  defaultOpen?: string | null
  loading?: boolean
  /** A run without any steps yet */
  empty?: boolean
  workspace?: string
  user?: ShellUser
  /** Label of the open sidebar item */
  active?: string
}>(), { defaultOpen: 'write', active: 'Agents' })

const toast = ref<{ text: string, n: number } | null>(null)
function say(text: string) {
  toast.value = { text, n: (toast.value?.n ?? 0) + 1 }
}
function stopRun() {
  say('Stopping the run')
  emit('stop')
}
function rerunRun() {
  say('Run started again')
  emit('rerun')
}

const emit = defineEmits<{
  stop: []
  rerun: []
  navigate: [label: string]
}>()

// A run without steps yet counts as started
const live = computed(() => props.elapsed != null || !!props.empty)
const at = computed(() => props.elapsed ?? Infinity)
const steps = computed(() => (props.empty || props.loading ? [] : props.run.steps.filter(s => s.start <= at.value)))
const running = (s: ArdStep) => live.value && (s.duration == null || s.start + s.duration > at.value)
const took = (s: ArdStep) => (running(s) ? Math.max(0, at.value - s.start) : s.duration ?? 0)
// Tokens and cost land when a step finishes
const share = (s: ArdStep) => (running(s) ? 0 : 1)

const total = computed(() => {
  if (props.elapsed != null || props.empty) return props.elapsed ?? 0
  if (props.run.total != null) return props.run.total
  return Math.max(0, ...props.run.steps.map(s => s.start + (s.duration ?? 0)))
})
const stats = computed(() => {
  let cost = 0
  let tok = 0
  for (const s of steps.value) {
    const k = share(s)
    cost += (s.cost ?? 0) * k
    tok += ((s.tokens?.in ?? 0) + (s.tokens?.out ?? 0)) * k
  }
  const failed = steps.value.filter(s => s.failed).length
  return { cost, tok, count: steps.value.length, failed }
})

// The axis spans the whole run, with a round step
const axis = computed(() => {
  const ends = props.run.steps.map(s => s.start + (s.duration ?? Math.max(0, (props.elapsed ?? 0) - s.start)))
  const { step, max } = niceAxis(Math.max(total.value, ...ends, 1))
  const ticks: number[] = []
  for (let t = 0; t <= max + 1e-6; t += step) ticks.push(+t.toFixed(3))
  return { max, ticks }
})
const pct = (t: number) => (t / axis.value.max) * 100

// --- Track width, for times near the right edge
const track = useTemplateRef<HTMLElement>('track')
const trackW = ref(474)
let ro: ResizeObserver | undefined
watch(track, (el) => {
  ro?.disconnect()
  if (!el) return
  ro = new ResizeObserver(() => (trackW.value = el.clientWidth || trackW.value))
  ro.observe(el)
}, { flush: 'post' })
onBeforeUnmount(() => ro?.disconnect())

const barOf = (s: ArdStep) => {
  const left = pct(s.start)
  const width = Math.max(0.4, pct(took(s)))
  const label = s.failed && !running(s) ? 'failed' : secs(took(s), true)
  const endPx = ((left + width) / 100) * trackW.value
  const before = endPx + 4 + label.length * 6.6 + 8 > trackW.value
  return { left, width, label, before }
}

// The clock ticks twice a second; bars, labels and the now line glide a second towards each new place
const vGlide = glider(1000)

// --- Open step in the work area
const openId = ref<string | null>(props.defaultOpen)
const current = computed(() => steps.value.find(s => s.id === openId.value) ?? null)
const tab: WorkAreaTab = { id: 'step', title: 'Step', icon: 'i-hugeicons-task-01' }
const wa = useWorkArea({ tabs: [tab], newTab: false })
const tabTitle = computed(() => (props.loading ? 'Loading' : current.value?.label ?? 'Step'))
watch(tabTitle, (t) => {
  tab.title = t
  for (const x of wa.tabs.value) if (x.id === 'step') x.title = t
}, { immediate: true })
function open(s: ArdStep) {
  openId.value = s.id
  wa.show('step')
}

// --- Keyboard: J / K / ↑ / ↓ between steps, Enter opens
const focusId = ref<string | null>(null)
const tabStop = computed(() => (steps.value.some(s => s.id === focusId.value) ? focusId.value : (current.value ?? steps.value[0])?.id))
const els = new Map<string, HTMLElement>()
function setEl(id: string, el: unknown) {
  if (el instanceof HTMLElement) els.set(id, el)
  else els.delete(id)
}
function onKey(e: KeyboardEvent, i: number) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const d = ({ j: 1, ArrowDown: 1, k: -1, ArrowUp: -1 } as Record<string, number>)[e.key]
  if (!d) return
  e.preventDefault()
  const s = steps.value[Math.max(0, Math.min(steps.value.length - 1, i + d))]
  if (!s) return
  focusId.value = s.id
  nextTick(() => els.get(s.id)?.focus())
}

const stepName = (s: ArdStep) => {
  const app = appOf(s)
  const state = running(s) ? 'running' : s.failed ? 'failed' : secs(took(s), true)
  return `${s.label} – ${[KIND_LABEL[s.kind], app?.name].filter(Boolean).join(', ')}, ${state}`
}
const statusOf = (s: ArdStep) => (running(s) ? 'running' : s.failed ? 'failed' : 'done')
const STATUS = { running: 'Running', failed: 'Failed', done: 'Done' } as const
const announce = computed(() => {
  if (props.loading) return ''
  const n = steps.value.length
  return live.value ? `Running · ${n} step${n === 1 ? '' : 's'} so far` : `Done in ${secs(total.value)} · ${n} step${n === 1 ? '' : 's'}`
})

// Copy input or output
const copied = ref<string | null>(null)
let copyTimer: ReturnType<typeof setTimeout> | undefined
async function copy(key: string, text: string) {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = key
    clearTimeout(copyTimer)
    copyTimer = setTimeout(() => (copied.value = null), 1400)
  }
  catch { /* clipboard blocked */ }
}
onBeforeUnmount(() => clearTimeout(copyTimer))
</script>

<template>
  <AppShell
    :active="active"
    :workspace="workspace"
    :user="user"
    :nav="NAV"
    :groups="GROUPS"
    :side-cards="false"
    :work-area="wa"
    panel-title="Step"
    :panel-width="{ default: 360, min: 300, max: 520 }"
    @navigate="emit('navigate', $event)"
  >
    <div class="relative h-full min-h-0">
    <div class="ard h-full min-h-0 overflow-y-auto" :data-live="live || undefined">
      <div class="ard-page grid gap-6 px-5 pt-[18px] pb-10">
        <header class="flex h-9 items-center justify-between gap-3">
          <span v-if="loading" class="flex items-center gap-2.5" aria-busy="true">
            <Skeleton :width="22" :height="22" :radius="6" />
            <span class="grid gap-2"><Skeleton :width="180" :height="9" /><Skeleton :width="140" :height="7" /></span>
          </span>
          <span v-else class="flex min-w-0 items-center gap-2.5">
            <span class="ard-tile grid size-[22px] shrink-0 place-items-center rounded-md">
              <AgentMark :id="run.agent.id" :color="run.agent.color" :pattern="run.agent.mark" :working="live" />
            </span>
            <span class="grid min-w-0">
              <h1 class="truncate leading-5 font-medium text-(--as-ink)" dir="auto" :title="run.title">{{ run.title }}</h1>
              <span class="truncate text-xs/4 text-(--as-muted)" dir="auto">{{ run.agent.name }} · {{ run.model }} · started {{ hhmm(run.startedAt) }}</span>
            </span>
          </span>
          <span class="flex shrink-0 items-center gap-2.5">
            <span v-if="!loading" class="ard-badge flex h-5 items-center rounded-md px-[7px] text-[11.5px] font-medium" :data-status="live ? 'running' : 'done'">{{ live ? 'Running' : 'Done' }}</span>
            <button v-if="live || loading" type="button" class="ard-ring as-card flex h-7 items-center gap-1.5 rounded-lg pr-3 pl-2.5 text-[12.5px] font-medium text-(--as-ink)" :disabled="loading" @click="stopRun">
              <UIcon name="i-hugeicons-stop" class="size-3.5 text-(--as-muted)" />Stop
            </button>
            <button v-else type="button" class="ard-ring as-card flex h-7 items-center gap-1.5 rounded-lg pr-3 pl-2.5 text-[12.5px] font-medium text-(--as-ink)" @click="rerunRun">
              <UIcon name="i-hugeicons-reload" class="size-3.5 text-(--as-muted)" />Rerun
            </button>
          </span>
        </header>

        <dl class="ard-stats grid grid-cols-4 gap-2.5">
          <div v-for="(k, i) in ['Time', 'Cost', 'Tokens', 'Steps']" :key="k" class="ard-stat grid gap-0.5 rounded-xl px-3.5 py-3" :data-failed="i === 3 && stats.failed && !loading ? '' : undefined">
            <dt class="text-xs/4 text-(--as-muted)">{{ k }}</dt>
            <dd class="flex h-[22px] items-center text-[15px]/[22px] font-medium text-(--as-ink) tabular-nums">
              <Skeleton v-if="loading" :width="56" :height="10" />
              <template v-else-if="i === 0">{{ secs(total >= 10 ? Math.round(total) : total) }}</template>
              <template v-else-if="i === 1">{{ euro(stats.cost) }}</template>
              <template v-else-if="i === 2">{{ kTokens(stats.tok) }}</template>
              <template v-else>{{ stats.count }}{{ stats.failed ? ` · ${stats.failed} failed` : '' }}</template>
            </dd>
          </div>
        </dl>

        <section aria-label="Steps" class="grid gap-2.5">
          <div class="flex justify-end">
            <span class="ard-legend flex gap-3 text-xs/[18.5px] text-(--as-muted)" aria-hidden="true">
              <span v-for="[k, l] in LEGEND" :key="k" class="flex items-center gap-1.5"><i class="ard-swatch" :data-kind="k" />{{ l }}</span>
            </span>
          </div>

          <div class="grid">
            <div class="ard-cols grid h-6 px-2.5" aria-hidden="true">
              <span />
              <span ref="track" class="relative">
                <span
                  v-for="(t, i) in axis.ticks"
                  :key="t"
                  class="ard-tick absolute top-1 text-[11px] whitespace-nowrap text-(--as-faint) tabular-nums"
                  :data-first="i === 0 || undefined"
                  :data-last="i === axis.ticks.length - 1 || undefined"
                  :data-odd="i % 2 ? '' : undefined"
                  :style="{ left: `${pct(t)}%` }"
                >{{ axisLabel(t) }}</span>
              </span>
            </div>

            <div v-if="loading" class="grid gap-0.5" aria-busy="true">
              <span v-for="(s, i) in SKELETON_ROWS" :key="i" class="ard-cols grid h-8 items-center px-2.5">
                <span class="flex items-center gap-2"><Skeleton :width="18" :height="18" :radius="5" /><Skeleton :width="s[0]" :height="8" /></span>
                <span class="relative h-3.5"><Skeleton :width="`${s[2] * 100}%`" :height="14" :radius="4" class="absolute" :style="{ left: `${s[1] * 100}%` }" /></span>
              </span>
            </div>
            <div v-else-if="empty || !steps.length" class="grid justify-items-center pt-5">
              <EmptyState bare icon="i-hugeicons-task-01" title="No steps yet" text="The agent hasn't started – its steps show up here as it works." class="max-w-[420px]" />
            </div>
            <ul v-else class="relative grid gap-0.5">
              <li class="ard-cols pointer-events-none absolute inset-0 grid px-2.5" aria-hidden="true">
                <span />
                <span class="relative">
                  <i v-for="t in axis.ticks.slice(1)" :key="t" class="ard-grid absolute -top-0.5 bottom-0" :style="{ left: `${pct(t)}%` }" />
                  <b v-if="live" v-glide="{ x: pct(at) }" class="ard-now absolute -top-0.5 bottom-0" :style="{ left: `${pct(at)}%` }" />
                </span>
              </li>
              <li v-for="(s, i) in steps" :key="s.id" class="ard-li rounded-lg" :data-open="openId === s.id || undefined" :data-depth="s.depth || undefined">
                <button
                  :ref="el => setEl(s.id, el)"
                  type="button"
                  class="ard-row ard-cols grid h-8 w-full items-center rounded-lg px-2.5 text-left"
                  :data-step="s.id"
                  :tabindex="tabStop === s.id ? 0 : -1"
                  :aria-current="openId === s.id || undefined"
                  :aria-label="stepName(s)"
                  @click="open(s)"
                  @focus="focusId = s.id"
                  @keydown="onKey($event, i)"
                >
                  <span class="ard-name flex min-w-0 items-center gap-2">
                    <span class="ard-tile grid size-[18px] shrink-0 place-items-center rounded-[5px]" :data-kind="s.kind">
                      <AgentMark v-if="s.kind === 'agent'" :id="s.agent?.id ?? s.id" class="scale-[0.82]" :color="s.agent?.color" :pattern="s.agent?.mark" :working="running(s)" />
                      <UIcon v-else :name="appOf(s)?.icon ?? KIND_ICON[s.kind]" class="size-[11px]" />
                    </span>
                    <span class="truncate leading-5 text-(--as-ink)" dir="auto" :title="s.label">{{ s.label }}</span>
                  </span>
                  <span class="relative h-8">
                    <span
                      v-glide="{ x: barOf(s).left, w: barOf(s).width }"
                      class="ard-bar absolute top-[9px] h-3.5 overflow-hidden rounded"
                      :data-kind="s.failed && !running(s) ? 'error' : s.kind"
                      :style="{ left: `${barOf(s).left}%`, width: `${barOf(s).width}%` }"
                    />
                    <template v-if="running(s)">
                      <span class="ard-sweep absolute top-[9px] h-3.5 overflow-hidden rounded" :style="{ left: `${barOf(s).left}%`, width: `${barOf(s).width}%` }" />
                      <span
                        v-glide="{ x: barOf(s).left, w: barOf(s).width }"
                        class="ard-glow absolute top-[9px] h-3.5 overflow-hidden rounded"
                        :data-kind="s.kind"
                        :style="{ left: `${barOf(s).left}%`, width: `${barOf(s).width}%` }"
                      />
                    </template>
                    <span
                      v-glide="barOf(s).before ? { x: 0, key: 'before' } : { x: barOf(s).left + barOf(s).width }"
                      class="ard-label absolute top-[7px] h-[18px] rounded px-1 text-xs/[18px] whitespace-nowrap tabular-nums"
                      :data-kind="s.failed && !running(s) ? 'error' : s.kind"
                      :data-side="barOf(s).before ? 'before' : 'after'"
                      :style="barOf(s).before ? { right: `calc(${100 - barOf(s).left}% + 4px)` } : { left: `calc(${barOf(s).left + barOf(s).width}% + 4px)` }"
                    >{{ barOf(s).label }}</span>
                  </span>
                </button>
              </li>
            </ul>
          </div>
        </section>
      </div>
      <span class="sr-only" aria-live="polite">{{ announce }}</span>
    </div>
    </div>

    <template #overlay>
      <ShellToast v-if="toast" :key="toast.n" @animationend="toast = null">{{ toast.text }}</ShellToast>
    </template>

    <template #tab-step>
      <div v-if="loading" class="grid gap-7 px-2 pt-2 pb-7" aria-busy="true">
        <span class="flex items-center gap-2.5"><Skeleton :width="22" :height="22" :radius="6" /><span class="grid gap-1.5"><Skeleton :width="120" :height="9" /><Skeleton :width="80" :height="7" /></span></span>
        <span class="grid grid-cols-[76px_1fr] gap-y-4"><template v-for="i in 4" :key="i"><Skeleton :width="48" :height="8" /><Skeleton :width="[60, 48, 120, 52][i - 1]" :height="8" /></template></span>
        <span class="grid gap-2.5"><Skeleton :width="40" :height="8" /><Skeleton width="100%" :height="72" :radius="10" /></span>
        <span class="grid gap-2.5"><Skeleton :width="48" :height="8" /><Skeleton width="100%" :height="96" :radius="10" /></span>
      </div>
      <div v-else-if="!current" class="grid flex-1 place-items-center pb-10">
        <EmptyState bare title="Nothing open" text="Pick a step to see what went in, what came out and what it cost." class="max-w-[240px]" />
      </div>
      <div v-else :key="current.id" class="ard flex flex-col gap-7 px-2 pt-2 pb-7" :aria-label="current.label">
        <div class="flex items-center gap-2.5">
          <span class="ard-tile grid size-[22px] shrink-0 place-items-center rounded-md" :data-kind="current.kind">
            <AgentMark v-if="current.kind === 'agent'" :id="current.agent?.id ?? current.id" :color="current.agent?.color" :pattern="current.agent?.mark" :working="running(current)" />
            <UIcon v-else :name="appOf(current)?.icon ?? KIND_ICON[current.kind]" class="size-3" />
          </span>
          <span class="grid min-w-0 flex-1">
            <h2 class="truncate leading-5 font-medium whitespace-nowrap text-(--as-ink)" dir="auto" :title="current.label">{{ current.label }}</h2>
            <span class="truncate text-xs/4 whitespace-nowrap text-(--as-muted)">{{ [KIND_LABEL[current.kind], appOf(current)?.name ?? current.agent?.name].filter(Boolean).join(' · ') }}</span>
          </span>
          <span class="ard-badge flex h-5 shrink-0 items-center rounded-md px-[7px] text-[11.5px] font-medium whitespace-nowrap" :data-status="statusOf(current)">{{ STATUS[statusOf(current)] }}</span>
        </div>

        <dl class="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-y-1">
          <dt class="text-(--as-muted)">Started</dt>
          <dd class="flex h-6 items-center text-(--as-ink) tabular-nums">+{{ secs(current.start) }}</dd>
          <dt class="text-(--as-muted)">Took</dt>
          <dd class="flex h-6 items-center text-(--as-ink) tabular-nums">{{ secs(took(current), true) }}{{ running(current) ? ' so far' : '' }}</dd>
          <template v-if="current.tokens">
            <dt class="text-(--as-muted)">Tokens</dt>
            <dd class="flex h-6 items-center text-(--as-ink) tabular-nums">{{ current.tokens.in.toLocaleString('en-US') }} in · {{ current.tokens.out.toLocaleString('en-US') }} out</dd>
          </template>
          <template v-if="current.cost != null">
            <dt class="text-(--as-muted)">Cost</dt>
            <dd class="flex h-6 items-center text-(--as-ink) tabular-nums">{{ euro(current.cost) }}</dd>
          </template>
        </dl>

        <section v-if="current.failed && current.error" aria-label="Error" class="grid gap-2.5">
          <h3 class="text-xs/4 font-medium text-(--as-muted)">Error</h3>
          <p class="ard-error rounded-[10px] px-3 py-2.5 text-[13px]/5" dir="auto">{{ current.error }}</p>
        </section>
        <section v-for="part in (['input', 'output'] as const).filter(p => current![p])" :key="part" :aria-label="part === 'input' ? 'Input' : 'Output'" class="grid gap-2.5">
          <h3 class="flex items-center justify-between text-xs/4 font-medium text-(--as-muted)">
            {{ part === 'input' ? 'Input' : 'Output' }}
            <button type="button" class="ard-ring ard-copy -my-[3px] -mr-1.5 flex h-[22px] items-center gap-1 rounded-md px-1.5 font-normal" :aria-label="`Copy ${part}`" @click="copy(part, current![part]!)">
              <UIcon :name="copied === part ? 'i-hugeicons-tick-02' : 'i-hugeicons-copy-01'" class="size-3.5" />{{ copied === part ? 'Copied' : 'Copy' }}
            </button>
          </h3>
          <pre class="ard-pre rounded-[10px] px-3.5 py-3 font-mono text-xs/[18px] whitespace-pre-wrap" dir="auto">{{ current[part] }}</pre>
        </section>
      </div>
    </template>
  </AppShell>
</template>

<style>
.ard { container-type: inline-size; }
.ard-cols { grid-template-columns: 260px minmax(0, 1fr); column-gap: 12px; }
.ard-tile { color: var(--as-muted); background: var(--as-card); box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 1px 1.5px rgba(0, 0, 0, 0.06); }
.ard-tile[data-kind="llm"] { color: #8a35d6; }
.ard-tile[data-kind="tool"] { color: #08658c; }
:where(.dark, [data-theme="dark"]) .ard-tile[data-kind="llm"] { color: #d1b3f5; }
:where(.dark, [data-theme="dark"]) .ard-tile[data-kind="tool"] { color: #5cc6ee; }
.ard-badge[data-status="running"] { color: #0a6fc2; background: #e0f2ff; }
.ard-badge[data-status="done"] { color: #1e7a47; background: #e4f1ea; }
.ard-badge[data-status="failed"] { color: rgba(215, 36, 0, 0.855); background: rgba(245, 43, 0, 0.094); }
:where(.dark, [data-theme="dark"]) .ard-badge[data-status="running"] { color: #7cc3fe; background: #212d39; }
:where(.dark, [data-theme="dark"]) .ard-badge[data-status="done"] { color: #7dcf9f; background: #24332d; }
:where(.dark, [data-theme="dark"]) .ard-badge[data-status="failed"] { color: #ff8a7a; background: rgba(255, 53, 35, 0.17); }
.ard-stat { background: var(--as-card); box-shadow: inset 0 0 0 0.5px var(--as-line-strong); }
.ard-stat[data-failed] dd { color: rgba(215, 36, 0, 0.855); }
:where(.dark, [data-theme="dark"]) .ard-stat[data-failed] dd { color: #ff8a7a; }
/* Bar colours per kind: --k is the hue, --kb the fill, --kr the ring */
:is(.ard-swatch, .ard-bar, .ard-glow) { --k: 166 81 240; --kb: 0.1; --kr: 0.3; }
:is(.ard-swatch, .ard-bar, .ard-glow)[data-kind="tool"] { --k: 20 179 240; --kb: 0.085; --kr: 0.28; }
:is(.ard-swatch, .ard-bar, .ard-glow)[data-kind="agent"] { --k: 0 0 0; --kb: 0.043; --kr: 0.1; }
:is(.ard-swatch, .ard-bar, .ard-glow)[data-kind="error"] { --k: 245 43 0; --kb: 0.094; --kr: 0.34; }
:where(.dark, [data-theme="dark"]) :is(.ard-swatch, .ard-bar, .ard-glow) { --k: 185 138 240; --kb: 0.16; --kr: 0.38; }
:where(.dark, [data-theme="dark"]) :is(.ard-swatch, .ard-bar, .ard-glow)[data-kind="tool"] { --k: 92 198 238; --kb: 0.13; --kr: 0.34; }
:where(.dark, [data-theme="dark"]) :is(.ard-swatch, .ard-bar, .ard-glow)[data-kind="agent"] { --k: 255 255 255; --kb: 0.07; --kr: 0.14; }
:where(.dark, [data-theme="dark"]) :is(.ard-swatch, .ard-bar, .ard-glow)[data-kind="error"] { --k: 255 53 35; --kb: 0.17; --kr: 0.4; }
.ard-swatch { width: 10px; height: 8px; border-radius: 2px; background: rgb(var(--k) / var(--kb)); box-shadow: inset 0 0 0 0.5px rgb(var(--k) / calc(var(--kr) + 0.3)); }
.ard-bar { background: rgb(var(--k) / var(--kb)); box-shadow: inset 0 0 0 0.5px rgb(var(--k) / var(--kr)); transform-origin: 0 0; animation: ard-grow 0.56s cubic-bezier(0.32, 0.72, 0.24, 1) backwards; transition: box-shadow 0.16s ease; }
.ard-li[data-open] .ard-bar { box-shadow: inset 0 0 0 1px rgb(var(--k) / 0.78); }
/* Next to the bar instead of in it: anything animated inside a gliding bar would be worked out on every frame */
.ard-sweep { animation: ard-grow 0.56s cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.ard-sweep::before { content: ""; position: absolute; inset: 0 0 0 -60px; background: linear-gradient(90deg, transparent, var(--as-card), transparent) no-repeat 0 0 / 60px 100%; opacity: 0.7; animation: ard-sweep 1.5s linear infinite; }
.ard-glow { background: linear-gradient(90deg, transparent, rgb(var(--k) / calc(var(--kr) + 0.2))) 100% 0 / min(28px, 100%) 100% no-repeat; transform-origin: 0 0; animation: ard-grow 0.56s cubic-bezier(0.32, 0.72, 0.24, 1) backwards, ard-glow 1.1s ease-in-out infinite alternate; }
.ard-label { color: var(--as-muted); background: var(--as-card); }
.ard-label[data-kind="error"] { color: rgba(215, 36, 0, 0.855); }
:where(.dark, [data-theme="dark"]) .ard-label[data-kind="error"] { color: #ff8a7a; }
.ard-li[data-open] { background: color-mix(in srgb, var(--as-ink) 3%, transparent); }
.ard-li[data-open] .ard-label { background: none; }
.ard-li { animation: ard-in 0.32s cubic-bezier(0.23, 1, 0.32, 1) backwards; }
.ard-li[data-depth] .ard-name { padding-left: 18px; position: relative; }
.ard-li[data-depth] .ard-name::before { content: ""; position: absolute; left: 9px; top: -9px; width: 8px; height: 26px; border-left: 1px solid var(--as-line-strong); border-bottom: 1px solid var(--as-line-strong); border-bottom-left-radius: 4px; }
.ard-row, .ard-li { transition: background-color 0.12s ease; }
.ard-row:hover { background: var(--as-hover); }
.ard-row:focus { outline: none; }
.ard-row:focus-visible { box-shadow: inset 0 0 0 2px var(--as-focus); }
.ard-tick { transform: translateX(-50%); }
.ard-tick[data-first] { transform: none; }
.ard-tick[data-last] { transform: translateX(-100%); }
.ard-grid { border-left: 1px dashed color-mix(in srgb, var(--as-ink) 7%, transparent); }
.ard-now { width: 1.5px; margin-left: -0.75px; border-radius: 1px; background: #0190fe; }
.ard-now::before { content: ""; position: absolute; top: -2px; left: -2.25px; width: 6px; height: 6px; border-radius: 50%; background: inherit; }
:where(.dark, [data-theme="dark"]) .ard-now { background: #4fb0fe; }
.ard-error { color: rgba(215, 36, 0, 0.855); background: rgba(245, 43, 0, 0.094); }
:where(.dark, [data-theme="dark"]) .ard-error { color: #ff8a7a; background: rgba(255, 53, 35, 0.17); }
.ard-pre { color: var(--as-text); background: color-mix(in srgb, var(--as-ink) 3.5%, var(--as-card)); }
.ard-copy { color: var(--as-muted); }
.ard-copy:hover { color: var(--as-ink); background: var(--as-hover); }
.ard-ring:focus { outline: none; }
.ard-ring:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }
@keyframes ard-in { from { opacity: 0; transform: translateY(-4px); } }
@keyframes ard-grow { from { clip-path: inset(0 100% 0 0 round 4px); } to { clip-path: inset(0 round 4px); } }
@keyframes ard-sweep { to { transform: translateX(100%); } }
@keyframes ard-glow { from { opacity: 0.45; } to { opacity: 1; } }
.as-root[data-narrow] .ard-page { padding-top: 56px; }
@container (max-width: 640px) {
  .ard-page { padding-top: 56px; }
  .ard-cols { grid-template-columns: 150px minmax(0, 1fr); }
  .ard-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .ard-tick[data-odd] { display: none; }
}
@container (max-width: 480px) {
  .ard-cols { grid-template-columns: minmax(0, 1fr); }
  .ard-page { padding: 56px 12px 32px; }
  .ard-row { height: auto; padding: 6px 10px 4px; row-gap: 2px; }
  .ard-row > span:last-child { height: 20px; }
  .ard-row :is(.ard-bar, .ard-sweep, .ard-glow) { top: 3px; }
  .ard-row .ard-label { top: 1px; }
  .ard-legend { column-gap: 10px; }
  .ard-cols[aria-hidden] > span:first-child, li.ard-cols > span:first-child { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .ard *, .ard *::before, .ard *::after { animation: none !important; transition: none !important; }
}
</style>
