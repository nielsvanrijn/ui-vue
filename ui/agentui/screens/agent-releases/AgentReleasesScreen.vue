<script lang="ts">
import type { ShellNavItem } from '../app-shell/shell'

const NAV: ShellNavItem[] = [
  { label: 'Overview', icon: 'i-hugeicons-dashboard-square-01' },
  { label: 'Agents', icon: 'i-hugeicons-user-multiple' },
  { label: 'Executions', icon: 'i-hugeicons-play-circle' },
  { label: 'Guardrails', icon: 'i-hugeicons-shield-01' },
  { label: 'Releases', icon: 'i-hugeicons-rocket-01' },
]
// The sample plays on a clock of its own, so server and client render alike
const SIM_START = 1_767_225_600_000
// The sample's rollout takes its next step this often
const STEP_MS = 12_000
const RUNS_PER_SEC = 4
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import { useWorkArea } from '../app-shell/shell'
import AgentMark from '../../agents/agent-board/AgentMark.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import {
  CHANGE_ICON, SAMPLE_AGENT, SAMPLE_METRICS, SPREAD, STATUS_LABEL,
  ago, change, formatValue, gateLabel, passes, pct, sampleReleases,
  type ArlAgent, type ArlMetric, type ArlRelease,
} from './releases'

const props = withDefaults(defineProps<{
  /** The page's title in the bar */
  title?: string
  agent?: ArlAgent
  /** Newest first; left out, a sample whose rollout plays from 5 % to everyone */
  releases?: ArlRelease[]
  metrics?: ArlMetric[]
  /** Runs on each version since the rollout started */
  runs?: { stable: number, canary: number }
  /** The steps of a rollout, as shares of the runs */
  stages?: number[]
  /** When the next step comes, epoch ms – shown as a countdown */
  nextStepAt?: number
  /** Where now stands, epoch ms – the clock by default */
  now?: number
  /** The release open in the work area at the start */
  defaultOpen?: string | null
  loading?: boolean
  /** No releases yet */
  empty?: boolean
}>(), { title: 'Releases', stages: () => [0.05, 0.25, 0.5, 1], defaultOpen: 'r15' })

const emit = defineEmits<{
  promote: [release: ArlRelease, share: number]
  pause: [release: ArlRelease, paused: boolean]
  rollback: [release: ArlRelease]
  newRelease: []
  navigate: [label: string]
}>()

const sample = computed(() => !props.releases)
const agent = computed(() => props.agent ?? SAMPLE_AGENT)
const clock = ref(SIM_START)
const now = computed(() => props.now ?? clock.value)

// Local copies so the buttons show at once; new props replace them
const releases = ref<ArlRelease[]>([])
watch(() => props.releases, r => (releases.value = (r ?? sampleReleases(SIM_START)).map(x => ({ ...x, steps: x.steps && [...x.steps] }))), { immediate: true })
const list = computed(() => (props.empty ? [] : releases.value))
const simRuns = ref({ stable: 1882, canary: 98 })
const runs = computed(() => props.runs ?? simRuns.value)

/* ---------- Rollout ---------- */

const rolling = computed(() => list.value.find(r => r.status === 'canary' || r.status === 'paused'))
const live = computed(() => list.value.find(r => r.status === 'live'))
// The card follows the rollout, or the newest release once it is done
const featured = computed(() => rolling.value ?? list.value[0])
const share = computed(() => (featured.value?.status === 'live' ? 1 : featured.value?.status === 'rolled-back' ? 0 : featured.value?.share ?? 0))
const stageIndex = computed(() => props.stages.reduce((n, s, i) => (share.value >= s - 1e-6 ? i : n), -1))
const nextShare = computed(() => props.stages[stageIndex.value + 1])
const autoNext = ref<number | null>(SIM_START + 5000)
const pausedLeft = ref(0)
const nextAt = computed(() => props.nextStepAt ?? (sample.value ? autoNext.value : null))
const countdown = computed(() => {
  if (!nextAt.value || featured.value?.status !== 'canary') return null
  const s = Math.max(0, Math.ceil((nextAt.value - now.value) / 1000))
  return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`
})

function promote() {
  const r = rolling.value
  if (!r || nextShare.value == null) return
  const to = nextShare.value
  if (to >= 1) {
    for (const x of releases.value) if (x.status === 'live') x.status = 'retired'
    r.status = 'live'
    r.share = 1
    status.value = `${r.version} is live for everyone`
  }
  else {
    r.share = to
    status.value = `${r.version} now serves ${pct(to)} of the runs`
  }
  r.steps = [...(r.steps ?? []), { share: to, at: now.value }]
  autoNext.value = to >= 1 ? null : now.value + STEP_MS
  emit('promote', r, to)
}
function togglePause() {
  const r = rolling.value
  if (!r) return
  const paused = r.status === 'canary'
  r.status = paused ? 'paused' : 'canary'
  if (paused) pausedLeft.value = Math.max(1000, (autoNext.value ?? now.value) - now.value)
  else autoNext.value = now.value + pausedLeft.value
  status.value = paused ? 'Rollout paused' : 'Rollout resumed'
  emit('pause', r, paused)
}
function rollback() {
  const r = rolling.value
  if (!r) return
  r.status = 'rolled-back'
  r.reason = r.reason ?? 'Rolled back by you'
  autoNext.value = null
  status.value = `${r.version} rolled back – ${live.value?.version ?? 'the live version'} serves everyone again`
  emit('rollback', r)
}

/* ---------- Metrics ---------- */

const metricList = computed(() => props.metrics ?? SAMPLE_METRICS)
const jitter = ref<Record<string, number>>({})
function shown(m: ArlMetric) {
  const k = Math.sqrt(100 / Math.max(1, runs.value.canary))
  return m.canary + (jitter.value[m.id] ?? 0) * SPREAD[m.unit] * k
}
const failing = computed(() => metricList.value.filter(m => !passes(m, shown(m))).map(m => m.id).join())
watch(failing, (ids, was) => {
  const added = ids.split(',').filter(id => id && !(was ?? '').split(',').includes(id))
  const m = metricList.value.find(x => x.id === added[0])
  if (m) status.value = `${m.label} is past its gate: ${formatValue(m, shown(m))}, ${gateLabel(m)}`
})

/* ---------- Clock ---------- */

let ticker: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  if (!sample.value) clock.value = Date.now()
  let last = performance.now()
  ticker = setInterval(() => {
    const t = performance.now()
    const dt = t - last
    last = t
    clock.value = sample.value && props.now == null ? clock.value + dt : Date.now()
    if (!sample.value) return
    const f = featured.value
    if (f?.status === 'canary' || f?.status === 'paused' || f?.status === 'live') {
      const n = (RUNS_PER_SEC * dt) / 1000
      const s = f.status === 'live' ? 1 : f.share ?? 0
      simRuns.value = { stable: simRuns.value.stable + Math.round(n * (1 - s) + Math.random() * 0.6), canary: simRuns.value.canary + Math.round(n * s + Math.random() * 0.6) }
      jitter.value = Object.fromEntries(metricList.value.map(m => [m.id, (Math.random() - 0.5) * 2]))
    }
    if (f?.status === 'canary' && autoNext.value && clock.value >= autoNext.value) promote()
  }, 1000)
})
onBeforeUnmount(() => clearInterval(ticker))

/* ---------- Releases and the work area ---------- */

const openId = ref<string | null>(props.empty ? null : props.defaultOpen)
const activeRow = ref(Math.max(0, list.value.findIndex(r => r.id === props.defaultOpen)))
const current = computed(() => list.value.find(r => r.id === openId.value))
const relTab = { id: 'release', title: 'Release', icon: 'i-hugeicons-git-branch' }
const wa = useWorkArea({ tabs: [relTab], newTab: false })
const panelOpen = computed(() => wa.panelOpen.value)
watch([() => props.loading, () => current.value?.version], () => {
  relTab.title = props.loading ? 'Loading' : current.value ? `Release ${current.value.version}` : 'Release'
  wa.tabs.value = wa.tabs.value.map(t => (t.id === 'release' ? { ...t, title: relTab.title } : t))
}, { immediate: true })

function open(id: string) {
  activeRow.value = Math.max(0, list.value.findIndex(r => r.id === id))
  if (openId.value === id && panelOpen.value) {
    wa.panelOpen.value = false
    return
  }
  openId.value = id
  wa.show('release')
}
const rowsEl = useTemplateRef<HTMLElement>('rows')
function onRowsKey(e: KeyboardEvent) {
  const n = list.value.length
  const to = e.key === 'ArrowDown' ? activeRow.value + 1 : e.key === 'ArrowUp' ? activeRow.value - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null
  if (to == null) return
  e.preventDefault()
  activeRow.value = Math.max(0, Math.min(n - 1, to))
  nextTick(() => rowsEl.value?.querySelector<HTMLElement>(`[data-row="${activeRow.value}"]`)?.focus())
}

function statusText(r: ArlRelease) {
  return r.status === 'canary' || r.status === 'paused' ? `${STATUS_LABEL[r.status]} · ${pct(r.share ?? 0)}` : STATUS_LABEL[r.status]
}
function rowLabel(r: ArlRelease) {
  return `${r.version} – ${r.summary}. ${statusText(r)}, by ${r.author}, ${ago(r.at, now.value)}`
}
function steps(r: ArlRelease) {
  const reached = r.steps ?? []
  const top = r.status === 'live' || r.status === 'retired' ? 1 : r.share ?? 0
  return props.stages.map((s) => {
    const at = reached.find(x => Math.abs(x.share - s) < 1e-6)?.at
    const done = s < top - 1e-6 || ((r.status === 'live' || r.status === 'retired') && s <= 1)
    const nowStep = (r.status === 'canary' || r.status === 'paused') && Math.abs(s - top) < 1e-6
    const next = (r.status === 'canary' || r.status === 'paused') && s === props.stages.find(x => x > top + 1e-6)
    const stopped = r.status === 'rolled-back' && at != null && !reached.some(x => x.share > s)
    return { share: s, at, done: done && !stopped, now: nowStep, next, stopped }
  })
}
const diffCount = computed(() => ({
  add: current.value?.diff?.filter(l => l.type === 'add').length ?? 0,
  remove: current.value?.diff?.filter(l => l.type === 'remove').length ?? 0,
}))
const status = ref('')
</script>

<template>
  <AppShell
    active="Releases"
    :nav="NAV"
    :side-cards="false"
    :work-area="wa"
    panel-title="Release"
    :panel-width="{ default: 380 }"
    @navigate="emit('navigate', $event)"
  >
    <div class="arl @container flex h-full min-h-0 flex-col text-[13px]">
      <header class="flex h-12 shrink-0 items-center justify-between gap-3 pl-5" :class="panelOpen ? 'pr-3' : 'pr-12'">
        <h1 class="m-0 truncate text-[13px]/5 font-medium text-(--as-ink)" dir="auto">
          {{ title }}
        </h1>
        <button type="button" class="arl-ring arl-btn flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-2 font-medium" :disabled="loading" @click="emit('newRelease')">
          <UIcon name="i-hugeicons-plus-sign" class="size-4 text-(--as-muted)" />New release
        </button>
      </header>

      <div class="min-h-0 flex-1 overflow-auto">
        <div v-if="empty && !loading" class="flex justify-center px-6 pt-12">
          <EmptyState bare icon="i-hugeicons-rocket-01" title="No releases yet" text="Each change to an agent – its prompt, model or tools – rolls out here step by step, next to the version it replaces." class="max-w-[380px]">
            <template #action>
              <UButton label="New release" icon="i-hugeicons-plus-sign" color="neutral" variant="outline" size="sm" @click="emit('newRelease')" />
            </template>
          </EmptyState>
        </div>

        <div v-else class="grid gap-7 px-5 pt-2 pb-10">
          <!-- Rollout -->
          <section v-if="loading" class="arl-card grid gap-3 rounded-[14px] px-4 pt-5 pb-4" aria-busy="true" aria-label="Loading rollout">
            <Skeleton :width="220" :height="9" />
            <Skeleton width="100%" :height="9" />
            <Skeleton :width="160" :height="7" />
          </section>
          <section v-else-if="featured" class="arl-card grid gap-3.5 rounded-[14px] px-4 pt-4 pb-3.5" aria-label="Rollout" :data-phase="featured.status">
            <div class="arl-top flex items-center justify-between gap-3">
              <span class="flex min-w-0 items-center gap-2.5">
                <span class="arl-tile grid size-7 shrink-0 place-items-center rounded-lg">
                  <AgentMark :id="agent.id" :size="12" :color="agent.color" :working="featured.status === 'canary'" />
                </span>
                <span class="grid min-w-0 gap-px">
                  <span class="truncate text-sm/5 font-medium text-(--as-ink)">
                    {{ featured.version }} {{ featured.status === 'canary' ? 'is rolling out' : featured.status === 'paused' ? 'is paused' : featured.status === 'rolled-back' ? 'was rolled back' : 'is live' }}
                  </span>
                  <span class="truncate text-xs/4 text-(--as-muted)" dir="auto">{{ agent.name }}</span>
                </span>
              </span>
              <span v-if="rolling" class="arl-actions flex shrink-0 items-center gap-1.5">
                <button type="button" class="arl-ring arl-ghost flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-2 font-medium" @click="togglePause">
                  <UIcon :name="rolling.status === 'paused' ? 'i-hugeicons-play' : 'i-hugeicons-pause'" class="size-4 text-(--as-muted)" />{{ rolling.status === 'paused' ? 'Resume' : 'Pause' }}
                </button>
                <button type="button" class="arl-ring arl-btn flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-2 font-medium" @click="rollback">
                  <UIcon name="i-hugeicons-arrow-turn-backward" class="size-4 text-(--as-muted)" />Roll back
                </button>
                <button type="button" class="arl-ring arl-primary flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-2 font-medium" :disabled="nextShare == null" @click="promote">
                  <UIcon name="i-hugeicons-rocket-01" class="size-4" />{{ nextShare != null && nextShare >= 1 ? 'Finish' : `Promote to ${pct(nextShare ?? 1)}` }}
                </button>
              </span>
            </div>

            <div class="relative pb-5" role="img" :aria-label="`${pct(share)} of the runs on ${featured.version}`">
              <span class="arl-track block h-3 overflow-hidden rounded-md">
                <span class="arl-fill relative block h-full rounded-md" :data-moving="featured.status === 'canary' || undefined" :style="{ width: `${Math.max(share * 100, share ? 3 : 0)}%` }" />
              </span>
              <span
                v-for="(s, i) in stages"
                :key="s"
                class="arl-stage absolute top-[18px] text-[11px]/[14px] tabular-nums"
                :class="s >= 1 ? 'right-0' : '-translate-x-1/2'"
                :style="s >= 1 ? undefined : { left: `${s * 100}%` }"
                :data-state="i <= stageIndex && featured.status !== 'rolled-back' ? 'done' : i === stageIndex + 1 && rolling ? 'next' : undefined"
                aria-hidden="true"
              >{{ s >= 1 ? 'All' : pct(s) }}</span>
              <i v-for="s in stages.filter(x => x > 0 && x < 1)" :key="`t${s}`" class="arl-tick absolute top-3 block h-1 w-px" :style="{ left: `${s * 100}%` }" aria-hidden="true" />
            </div>

            <p class="m-0 flex h-[18px] items-center justify-between gap-3 text-[12.5px] text-(--as-muted)">
              <span v-if="featured.status === 'canary' && nextShare != null">Next: {{ pct(nextShare) }}<template v-if="countdown"> in <span class="tabular-nums">{{ countdown }}</span></template></span>
              <span v-else-if="featured.status === 'paused'">Paused at {{ pct(share) }} – nothing moves until you resume</span>
              <span v-else-if="featured.status === 'rolled-back'">{{ live?.version ?? 'The live version' }} serves everyone again</span>
              <span v-else>Everyone is on {{ featured.version }}</span>
            </p>
          </section>

          <!-- Compared with the live version -->
          <section v-if="!loading && rolling && live" class="grid" aria-label="Compared with the live version">
            <div class="arl-mcols h-7 items-center px-2.5 text-right text-[11.5px] text-(--as-faint)">
              <span class="text-left">Metric</span><span :title="live.version">{{ live.version }}</span><span :title="rolling.version">{{ rolling.version }}</span><span>Change</span><span class="arl-gate-col">Gate</span>
            </div>
            <div class="arl-mcols arl-mrow h-10 items-center rounded-lg px-2.5 text-right">
              <span class="text-left text-(--as-ink)">Runs</span>
              <span class="text-(--as-muted) tabular-nums">{{ runs.stable.toLocaleString('en-US') }}</span>
              <span class="font-medium text-(--as-ink) tabular-nums">{{ runs.canary.toLocaleString('en-US') }}</span>
              <span /><span class="arl-gate-col" />
            </div>
            <div v-for="m in metricList" :key="m.id" class="arl-mcols arl-mrow h-10 items-center rounded-lg px-2.5 text-right">
              <span class="truncate text-left text-(--as-ink)">{{ m.label }}</span>
              <span class="text-(--as-muted) tabular-nums">{{ formatValue(m, m.stable) }}</span>
              <span class="font-medium text-(--as-ink) tabular-nums">{{ formatValue(m, shown(m)) }}</span>
              <span><span class="arl-tone inline-flex h-5 items-center rounded-md px-[7px] text-[11.5px] font-medium tabular-nums" :data-tone="change(m, shown(m)).tone">{{ change(m, shown(m)).text }}</span></span>
              <span class="arl-gate-col arl-gate text-xs tabular-nums" :data-ok="passes(m, shown(m))">{{ gateLabel(m) }}</span>
            </div>
          </section>

          <!-- All releases -->
          <section class="grid gap-1.5" aria-label="Releases">
            <h2 v-if="!loading" class="m-0 px-2.5 text-xs/4 font-medium text-(--as-muted)">All releases</h2>
            <ul v-if="loading" class="m-0 grid list-none p-0" aria-busy="true" aria-label="Loading releases">
              <li v-for="i in 5" :key="i" class="arl-li relative flex h-12 items-center gap-2.5 px-2.5">
                <Skeleton :width="30" :height="20" :radius="6" />
                <Skeleton :width="200 + (i * 37) % 80" :height="8" />
                <Skeleton class="ml-auto" :width="70" :height="8" />
                <Skeleton class="ml-10" :width="64" :height="20" :radius="6" />
                <Skeleton class="ml-24" :width="40" :height="8" />
              </li>
            </ul>
            <ul v-else ref="rows" class="m-0 grid list-none p-0">
              <li v-for="(r, i) in list" :key="r.id" class="arl-li relative rounded-[10px]" :data-open="(openId === r.id && panelOpen) || undefined">
                <button
                  type="button"
                  class="arl-ring arl-rcols h-12 w-full items-center rounded-[10px] px-2.5 text-left"
                  :data-row="i"
                  :tabindex="activeRow === i ? 0 : -1"
                  :aria-expanded="openId === r.id && panelOpen"
                  :aria-label="rowLabel(r)"
                  @click="open(r.id)"
                  @focus="activeRow = i"
                  @keydown="onRowsKey"
                >
                  <span class="flex min-w-0 items-center gap-2.5">
                    <span class="arl-ver shrink-0 rounded-md px-1.5 font-mono text-[11.5px]/5 font-medium text-(--as-ink)" :title="r.version">{{ r.version }}</span>
                    <span class="truncate leading-[18px] text-(--as-ink)" dir="auto" :title="r.summary">{{ r.summary }}</span>
                  </span>
                  <span class="arl-author-col truncate text-[12.5px] text-(--as-muted)" dir="auto" :title="r.author">{{ r.author }}</span>
                  <span><span class="arl-status inline-flex h-5 items-center rounded-md px-[7px] text-[11.5px] font-medium whitespace-nowrap" :data-status="r.status">{{ statusText(r) }}</span></span>
                  <span class="text-right text-xs whitespace-nowrap text-(--as-muted) tabular-nums">{{ ago(r.at, now) }}</span>
                </button>
              </li>
            </ul>
          </section>
        </div>
      </div>
      <span class="sr-only" role="status" aria-live="polite">{{ status }}</span>
    </div>

    <template #tab-release>
      <div v-if="loading" class="grid gap-6 px-2 pt-2" aria-busy="true">
        <span class="grid gap-2.5"><Skeleton :width="200" :height="10" /><Skeleton :width="150" :height="10" /></span>
        <span class="grid gap-2.5"><Skeleton :width="150" :height="7" /><Skeleton :width="120" :height="7" /><Skeleton :width="170" :height="7" /></span>
      </div>

      <div v-else-if="current" class="arl-panel grid gap-5 px-2 pt-2 pb-4 text-[13px]">
        <div class="grid gap-1.5">
          <h2 class="m-0 text-[14px]/5 font-medium break-words text-(--as-ink)" dir="auto">{{ current.summary }}</h2>
          <span class="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-(--as-muted)">
            <span class="arl-status inline-flex h-5 items-center rounded-md px-[7px] text-[11.5px] font-medium" :data-status="current.status">{{ statusText(current) }}</span>
            <span dir="auto">{{ current.author }}</span><span class="text-(--as-faint)">· {{ ago(current.at, now) }}</span>
          </span>
        </div>

        <section class="grid gap-2">
          <h3 class="m-0 text-xs font-medium text-(--as-muted)">Rollout</h3>
          <ol class="arl-tray m-0 grid list-none gap-0 rounded-[10px] px-4 py-2.5">
            <li v-for="(s, i) in steps(current)" :key="s.share" class="arl-step relative flex h-[30px] items-center gap-3" :data-done="s.done || undefined" :data-now="s.now || undefined" :data-stopped="s.stopped || undefined">
              <i class="arl-step-dot relative z-[1] block size-[7px] shrink-0 rounded-full" aria-hidden="true" />
              <i v-if="i < stages.length - 1" class="arl-step-line absolute top-[19px] left-[3px] block h-[22px] w-px" aria-hidden="true" />
              <span class="flex-1 tabular-nums" :class="s.now || s.done ? 'text-(--as-ink)' : 'text-(--as-muted)'">{{ pct(s.share) }}</span>
              <span class="text-xs text-(--as-faint)">
                <template v-if="s.now">now</template>
                <template v-else-if="s.next"><span class="text-(--as-muted)">Next</span></template>
                <template v-else-if="s.stopped"><span class="arl-bad">Stopped here</span></template>
                <template v-else-if="s.at != null">{{ ago(s.at, now) }}</template>
              </span>
            </li>
          </ol>
          <p v-if="current.status === 'rolled-back' && current.reason" class="arl-reason m-0 flex gap-2 rounded-[10px] px-3 py-2.5 text-[12.5px]">
            <UIcon name="i-hugeicons-arrow-turn-backward" class="mt-0.5 size-3.5 shrink-0" /><span>{{ current.reason }}</span>
          </p>
        </section>

        <section v-if="current.changes?.length" class="grid gap-2">
          <h3 class="m-0 flex items-center gap-2 text-xs font-medium text-(--as-muted)">What changed<span class="font-normal text-(--as-faint) tabular-nums">{{ current.changes.length }}</span></h3>
          <ul class="arl-tray m-0 grid list-none gap-3 rounded-[10px] p-3.5">
            <li v-for="c in current.changes" :key="c.label + c.to" class="flex items-start gap-2.5">
              <span class="arl-tile grid size-6 shrink-0 place-items-center rounded-md text-(--as-muted)"><UIcon :name="CHANGE_ICON[c.kind]" class="size-3.5" /></span>
              <span class="grid min-w-0">
                <span class="text-xs text-(--as-muted)">{{ c.label }}</span>
                <span class="break-words text-(--as-ink)">
                  <template v-if="c.from"><s class="text-(--as-muted)">{{ c.from }}</s> → </template>
                  <code v-if="c.code" class="font-mono text-[12px]">{{ c.to }}</code><template v-else>{{ c.to }}</template>
                </span>
              </span>
            </li>
          </ul>
        </section>

        <section v-if="current.diff?.length" class="grid gap-2">
          <h3 class="m-0 flex items-center justify-between text-xs font-medium text-(--as-muted)">
            Prompt
            <span class="flex gap-1.5 font-normal tabular-nums">
              <span class="arl-good">+{{ diffCount.add }}</span><span class="arl-bad">−{{ diffCount.remove }}</span>
            </span>
          </h3>
          <div class="arl-diff grid gap-0.5 rounded-[10px] p-1.5">
            <p v-for="(l, i) in current.diff" :key="i" class="arl-line m-0 flex gap-2 rounded-md px-2 py-[5px] leading-[19px]" :data-type="l.type">
              <span class="w-2 shrink-0 text-center" aria-hidden="true">{{ l.type === 'add' ? '+' : l.type === 'remove' ? '−' : '' }}</span>
              <span class="sr-only">{{ l.type === 'add' ? 'Added:' : l.type === 'remove' ? 'Removed:' : '' }}</span>
              <span class="min-w-0 break-words" dir="auto">{{ l.text }}</span>
            </p>
          </div>
        </section>
      </div>

      <div v-else class="grid h-full place-items-center pb-10">
        <EmptyState bare icon="i-hugeicons-git-branch" title="Nothing open" text="Pick a release to see what changed and how it rolled out." class="max-w-[240px]" />
      </div>
    </template>
  </AppShell>
</template>

<style>
.arl, .arl-panel {
  --arl-good: #2f9a5c;
  --arl-good-soft: rgba(47, 154, 92, 0.12);
  --arl-bad: #e5484d;
  --arl-bad-soft: rgba(229, 72, 77, 0.12);
  --arl-blue: #0b7fdb;
  --arl-blue-soft: rgba(1, 144, 254, 0.12);
}
.dark .arl, .dark .arl-panel {
  --arl-good: #7dcf9f;
  --arl-good-soft: color-mix(in srgb, #7dcf9f 15%, var(--as-card));
  --arl-bad: #ff8a7a;
  --arl-bad-soft: rgba(255, 53, 35, 0.17);
  --arl-blue: #7cc3fe;
  --arl-blue-soft: color-mix(in srgb, #4fb0fe 16%, var(--as-card));
}
.arl-ring:focus { outline: none; }
.arl-ring:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }
.arl-btn { background: var(--as-card); color: var(--as-ink); box-shadow: var(--as-shadow-card); }
.arl-btn:not(:disabled):hover, .arl-ghost:hover { background: var(--as-chip); }
.arl-btn:disabled, .arl-primary:disabled { opacity: 0.5; }
.arl-ghost { color: var(--as-text); }
.arl-primary { background: var(--as-ink); color: var(--as-main); }
.arl-primary:not(:disabled):hover { background: var(--as-strong); }
.arl-card { background: var(--as-card); box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 1px 2px rgba(0, 0, 0, 0.05), 0 4px 14px rgba(0, 0, 0, 0.04); }
.arl-tile { background: var(--as-card); color: var(--as-muted); box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 1px 1.5px rgba(0, 0, 0, 0.06); }
.arl-track { background: color-mix(in srgb, var(--as-strong) 5.5%, transparent); }
.arl-fill {
  background: var(--arl-blue-soft);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--as-accent) 45%, transparent);
  transition: width 900ms var(--as-ease);
}
.arl-fill[data-moving]::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--as-accent) 30%, transparent) 70%, color-mix(in srgb, var(--as-accent) 80%, transparent) 98%, transparent);
  background-size: 50% 100%;
  background-repeat: no-repeat;
  animation: arl-sheen 2.4s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}
.arl-fill[data-moving]::before {
  content: "";
  position: absolute;
  top: 1px;
  bottom: 1px;
  right: 1px;
  width: 2px;
  border-radius: 2px;
  background: var(--as-accent);
  box-shadow: 0 0 6px var(--as-accent);
}
.arl-stage { color: var(--as-faint); }
.arl-stage[data-state="done"] { color: var(--arl-blue); }
.arl-stage[data-state="next"] { color: var(--as-ink); }
.arl-tick { background: var(--as-line-strong); }
.arl-mcols { display: grid; grid-template-columns: minmax(0, 1fr) 88px 88px 92px 84px; column-gap: 12px; }
.arl-mrow:nth-child(odd) { background: color-mix(in srgb, var(--as-strong) 3%, transparent); }
.arl-tone { background: var(--as-chip); color: var(--as-muted); }
.arl-tone[data-tone="good"] { background: var(--arl-good-soft); color: var(--arl-good); }
.arl-tone[data-tone="bad"] { background: var(--arl-bad-soft); color: var(--arl-bad); }
.arl-gate { color: var(--as-muted); }
.arl-gate[data-ok="false"] { color: var(--arl-bad); font-weight: 500; }
.arl-rcols { display: grid; grid-template-columns: minmax(0, 1fr) 96px 132px 56px; column-gap: 14px; }
.arl-li::after { content: ""; position: absolute; left: 10px; right: 10px; bottom: 0; height: 1px; background: var(--as-line-soft); }
.arl-li:last-child::after, .arl-li[data-open]::after, .arl-li:has(+ .arl-li[data-open])::after { display: none; }
.arl-li[data-open] { background: var(--as-hover); }
.arl-li:not([data-open]):hover { background: color-mix(in srgb, var(--as-strong) 2%, transparent); }
.arl-ver { box-shadow: inset 0 0 0 1px var(--as-line-strong); }
.arl-status { background: var(--as-chip); color: var(--as-muted); }
.arl-status[data-status="canary"] { background: var(--arl-blue-soft); color: var(--arl-blue); }
.arl-status[data-status="paused"] { background: rgba(255, 178, 36, 0.14); color: #b26b00; }
.dark .arl-status[data-status="paused"] { color: #ffb84d; }
.arl-status[data-status="live"] { background: var(--arl-good-soft); color: var(--arl-good); }
.arl-status[data-status="rolled-back"] { background: var(--arl-bad-soft); color: var(--arl-bad); }
.arl-tray { background: var(--as-tray); }
.arl-step-dot { box-shadow: inset 0 0 0 1px var(--as-line-strong); background: var(--as-tray); }
.arl-step[data-done] .arl-step-dot { background: color-mix(in srgb, var(--as-accent) 55%, transparent); box-shadow: none; }
.arl-step[data-now] .arl-step-dot { background: var(--as-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--as-accent) 22%, transparent); }
.arl-step[data-stopped] .arl-step-dot { background: var(--arl-bad); box-shadow: none; }
.arl-step-line { background: var(--as-line-strong); }
.arl-good { color: var(--arl-good); }
.arl-bad { color: var(--arl-bad); }
.arl-reason { background: var(--arl-bad-soft); color: var(--arl-bad); }
.arl-diff { background: var(--as-main); box-shadow: inset 0 0 0 1px var(--as-line); }
.arl-line { color: var(--as-ink); }
.arl-line[data-type="remove"] { background: var(--arl-bad-soft); }
.arl-line[data-type="remove"] > span:first-child { color: var(--arl-bad); }
.arl-line[data-type="remove"] > span:last-child { color: var(--as-muted); text-decoration: line-through; }
.arl-line[data-type="add"] { background: var(--arl-good-soft); }
.arl-line[data-type="add"] > span:first-child { color: var(--arl-good); }
@keyframes arl-sheen { from { background-position: -100% 0; } to { background-position: 200% 0; } }
@media (prefers-reduced-motion: reduce) {
  .arl-fill { transition: none; }
  .arl-fill[data-moving]::after { animation: none; display: none; }
}
@container (max-width: 700px) {
  .arl-mcols { grid-template-columns: minmax(0, 1fr) 72px 72px 84px; }
  .arl-gate-col { display: none; }
  .arl-rcols { grid-template-columns: minmax(0, 1fr) 120px 56px; }
  .arl-author-col { display: none; }
}
</style>
