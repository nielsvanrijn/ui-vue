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
// The sample's clock runs at half speed; its rollout steps every 8 of its seconds
const SIM_SPEED = 0.5
const STEP_MS = 8000
const RUNS_PER_SEC = 20
const JITTER_MS = 1400
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import AppShell from '../app-shell/AppShell.vue'
import ShellToast from '../app-shell/ShellToast.vue'
import { useWorkArea } from '../app-shell/shell'
import AgentMark from '../../agents/agent-board/AgentMark.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import ReleaseMetrics from './ReleaseMetrics.vue'
import {
  CHANGE_ICON, SAMPLE_AGENT, SAMPLE_METRICS, SPREAD, STATUS_LABEL,
  ago, formatValue, gateLabel, passes, pct, sampleReleases,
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
  /** Past the last step: the release is live for everyone */
  finish: [release: ArlRelease]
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
const countRuns = () => runs.value

// One string for all ages, so the page renders when a label changes and not on every tick
const moments = computed(() => list.value.flatMap(r => [r.at, r.rolledBackAt, ...(r.steps ?? []).map(s => s.at)]).filter(at => at != null))
const labels = computed(() => moments.value.map(at => ago(at, now.value)).join('|'))
const ages = computed(() => {
  const all = labels.value.split('|')
  return new Map(moments.value.map((at, i) => [at, all[i]]))
})
const age = (at: number) => ages.value.get(at) ?? ago(at, now.value)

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
const stepLabel = (s: number) => `${Math.round(s * 100)} %`
// The live version a finished release replaced, kept for the comparison
const replaced = ref<ArlRelease>()

const toast = ref<{ id: number, text: string }>()
let toastTimer: ReturnType<typeof setTimeout> | undefined
function say(text: string) {
  toast.value = { id: (toast.value?.id ?? 0) + 1, text }
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = undefined), 2200)
}

function promote(auto = false) {
  const r = rolling.value
  if (!r) return
  if (nextShare.value == null) return finish(auto)
  const to = nextShare.value
  r.share = to
  r.steps = [...(r.steps ?? []), { share: to, at: now.value }]
  autoNext.value = now.value + STEP_MS
  const text = to >= 1 ? `${r.version} goes to everyone` : `${r.version} takes ${pct(to)} of the runs`
  if (auto) status.value = text
  else say(text)
  emit('promote', r, to)
}
function finish(auto = false) {
  const r = rolling.value
  if (!r) return
  replaced.value = live.value
  for (const x of releases.value) if (x.status === 'live') x.status = 'retired'
  r.status = 'live'
  r.share = 1
  autoNext.value = null
  if (auto) status.value = `${r.version} is live for everyone`
  else say(`${r.version} is live for everyone`)
  emit('finish', r)
}
function togglePause() {
  const r = rolling.value
  if (!r) return
  const paused = r.status === 'canary'
  r.status = paused ? 'paused' : 'canary'
  if (paused) pausedLeft.value = Math.max(1000, (autoNext.value ?? now.value) - now.value)
  else autoNext.value = now.value + pausedLeft.value
  say(paused ? `Paused at ${stepLabel(share.value)} – nothing moves until you resume` : `${r.version} rolls on`)
  emit('pause', r, paused)
}
function rollback() {
  const r = rolling.value
  if (!r) return
  r.reason = r.reason ?? `Rolled back by hand at ${stepLabel(r.share ?? 0)}`
  r.status = 'rolled-back'
  r.rolledBackAt = now.value
  autoNext.value = null
  say(`Rolled back – ${live.value?.version ?? 'the live version'} serves everyone`)
  emit('rollback', r)
}

// The card's release against the one serving everyone before it
const compare = computed(() => {
  const f = featured.value
  if (!f) return undefined
  if (rolling.value || f.status === 'rolled-back') return live.value && { base: live.value, next: f }
  if (f.status !== 'live') return undefined
  const base = replaced.value ?? list.value.slice(list.value.indexOf(f) + 1).find(r => r.status === 'retired')
  return base && { base, next: f }
})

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

let due = 0
let sinceJitter = 0
onMounted(() => {
  if (!sample.value) clock.value = Date.now()
})
useTicker(() => rowsEl.value, (dt) => {
  clock.value = sample.value && props.now == null ? clock.value + dt * SIM_SPEED : Date.now()
  if (!sample.value) return
  const f = featured.value
  if (!f) return
  const s = f.status === 'live' ? 1 : f.status === 'rolled-back' ? 0 : f.share ?? 0
  due += (RUNS_PER_SEC * dt) / 1000
  if (due >= 1) {
    let stable = 0
    let canary = 0
    for (; due >= 1; due--) {
      if (Math.random() < s) canary++
      else stable++
    }
    simRuns.value = { stable: simRuns.value.stable + stable, canary: simRuns.value.canary + canary }
  }
  sinceJitter += dt
  if (sinceJitter >= JITTER_MS && f.status !== 'rolled-back') {
    sinceJitter = 0
    jitter.value = Object.fromEntries(metricList.value.map(m => [m.id, (Math.random() - 0.5) * 2]))
  }
  if (f.status === 'canary' && autoNext.value && clock.value >= autoNext.value) promote(true)
}, { fps: 20 })
onBeforeUnmount(() => clearTimeout(toastTimer))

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
  if (r.status !== 'canary' && r.status !== 'paused') return STATUS_LABEL[r.status]
  return `${STATUS_LABEL[r.status]} · ${(r.share ?? 0) >= 1 ? 'all' : pct(r.share ?? 0)}`
}
function rowLabel(r: ArlRelease) {
  return `${r.version} – ${r.summary}. ${statusText(r)}, by ${r.author}, ${age(r.at)}`
}
interface Step { key: string, label: string, meta: string, state: 'done' | 'todo' | 'stopped' }
// Rolling: every stage, with the next one marked. Otherwise only the steps it reached
function steps(r: ArlRelease): Step[] {
  const reached = r.steps ?? []
  const row = (share: number, at: number): Step => ({ key: String(share), label: pct(share), meta: age(at), state: 'done' })
  if (r.status === 'canary' || r.status === 'paused') {
    const top = r.share ?? 0
    const next = props.stages.find(x => x > top + 1e-6)
    return props.stages.map((s) => {
      const at = reached.find(x => Math.abs(x.share - s) < 1e-6)?.at
      if (at != null) return row(s, at)
      return { key: String(s), label: pct(s), meta: s === next ? 'Next' : '', state: s <= top + 1e-6 ? 'done' : 'todo' }
    })
  }
  const rows = reached.map(x => row(x.share, x.at))
  if (r.status === 'rolled-back' && rows.length) rows.push({ key: 'back', label: 'Rolled back', meta: r.rolledBackAt != null ? age(r.rolledBackAt) : '', state: 'stopped' })
  return rows
}
const currentSteps = computed(() => (current.value ? steps(current.value) : []))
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
      <header class="arl-head relative z-[3] flex h-12 shrink-0 items-center justify-between gap-3 pl-5" :class="panelOpen ? 'pr-3' : 'pr-12'">
        <h1 class="m-0 truncate text-[13px]/5 font-medium text-(--as-ink)" dir="auto">
          {{ title }}
        </h1>
        <button type="button" class="arl-ring arl-btn flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-2 font-medium" :disabled="loading" @click="emit('newRelease')">
          <UIcon name="i-hugeicons-plus-sign" class="size-4 text-(--as-muted)" />New release
        </button>
      </header>

      <div class="arl-scroll min-h-0 flex-1 overflow-auto">
        <div v-if="empty && !loading" class="flex justify-center px-6 pt-12">
          <EmptyState bare icon="i-hugeicons-rocket-01" title="No releases yet" text="Each change to an agent – its prompt, model or tools – rolls out here step by step, next to the version it replaces." class="max-w-[380px]">
            <template #action>
              <UButton label="New release" icon="i-hugeicons-plus-sign" color="neutral" variant="outline" size="sm" @click="emit('newRelease')" />
            </template>
          </EmptyState>
        </div>

        <div v-else class="arl-page grid gap-7 px-5 pt-2 pb-10">
          <!-- Rollout -->
          <section v-if="loading" class="arl-card grid gap-3 rounded-[14px] px-4 pt-5 pb-4" aria-busy="true" aria-label="Loading rollout">
            <Skeleton :width="220" :height="9" />
            <Skeleton width="100%" :height="9" />
            <Skeleton :width="160" :height="7" />
          </section>
          <section v-else-if="featured" class="arl-card arl-hero grid gap-3.5 rounded-[14px] px-4 pt-4 pb-3.5" aria-label="Rollout" :data-phase="featured.status">
            <div class="arl-top flex items-center justify-between gap-3">
              <span class="arl-who flex min-w-0 items-center gap-2.5">
                <span class="arl-tile grid size-7 shrink-0 place-items-center rounded-lg">
                  <AgentMark :id="agent.id" :size="12" :color="agent.color" :working="featured.status === 'canary'" />
                </span>
                <span class="grid min-w-0 gap-px">
                  <span class="truncate text-sm/5 font-medium text-(--as-ink)">
                    {{ featured.version }} {{ featured.status === 'canary' ? 'is rolling out' : featured.status === 'paused' ? 'is paused' : featured.status === 'rolled-back' ? 'was rolled back' : 'is live for everyone' }}
                  </span>
                  <span class="truncate text-xs/4 text-(--as-muted)" dir="auto">{{ agent.name }}</span>
                </span>
              </span>
              <span v-if="rolling" class="arl-actions flex shrink-0 items-center gap-1.5">
                <button type="button" class="arl-ring arl-ghost arl-pause flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-2 font-medium" :aria-label="rolling.status === 'paused' ? 'Resume' : 'Pause'" @click="togglePause">
                  <UIcon :name="rolling.status === 'paused' ? 'i-hugeicons-play' : 'i-hugeicons-pause'" class="size-4 text-(--as-muted)" /><span class="arl-pause-label">{{ rolling.status === 'paused' ? 'Resume' : 'Pause' }}</span>
                </button>
                <button type="button" class="arl-ring arl-btn flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-2 font-medium" @click="rollback">
                  <UIcon name="i-hugeicons-arrow-turn-backward" class="size-4 text-(--as-muted)" />Roll back
                </button>
                <button type="button" class="arl-ring arl-primary arl-promote flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-2 font-medium" @click="promote()">
                  <UIcon name="i-hugeicons-rocket-01" class="size-4" />{{ nextShare == null ? 'Finish' : `Promote to ${stepLabel(nextShare)}` }}
                </button>
              </span>
            </div>

            <div class="relative pb-5" role="img" :aria-label="`${pct(share)} of the runs on ${featured.version}`">
              <span class="arl-track block h-3 overflow-hidden rounded-md">
                <span class="arl-fill relative block h-full rounded-md" :data-moving="featured.status === 'canary' || undefined" :style="{ width: `${Math.max(share * 100, share ? 3 : 0)}%` }">
                  <template v-if="featured.status === 'canary'"><i class="arl-glow" /><i class="arl-glow" /><i class="arl-glow" /></template>
                </span>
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

            <p v-if="featured.status !== 'rolled-back'" class="m-0 flex h-[18px] items-center justify-between gap-3 text-[12.5px] text-(--as-muted)">
              <span v-if="featured.status === 'canary' && nextShare != null">Next: {{ pct(nextShare) }}<template v-if="countdown"> in <span class="tabular-nums">{{ countdown }}</span></template></span>
              <span v-else-if="featured.status === 'canary'">Done<template v-if="countdown"> in <span class="tabular-nums">{{ countdown }}</span></template></span>
              <span v-else-if="featured.status === 'paused'">Paused at {{ stepLabel(share) }} – nothing moves until you resume</span>
              <span v-else-if="!failing" class="arl-good flex items-center gap-1.5"><UIcon name="i-hugeicons-tick-02" class="size-3.5" />Every gate held</span>
              <span v-else>Everyone is on {{ featured.version }}</span>
            </p>
          </section>

          <!-- Compared with the live version -->
          <ReleaseMetrics v-if="!loading && compare" :base="compare.base" :next="compare.next" :metrics="metricList" :runs="countRuns" :shown="shown" />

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
                  <span class="arl-rlabel flex min-w-0 items-center gap-2.5">
                    <span class="arl-ver shrink-0 rounded-md px-1.5 font-mono text-[11.5px]/5 font-medium text-(--as-ink)" :title="r.version">{{ r.version }}</span>
                    <span class="truncate leading-[18px] text-(--as-ink)" dir="auto" :title="r.summary">{{ r.summary }}</span>
                  </span>
                  <span class="arl-author-col truncate text-[12.5px] text-(--as-muted)" dir="auto" :title="r.author">{{ r.author }}</span>
                  <span class="arl-rstatus"><span class="arl-status inline-flex h-5 items-center rounded-md px-[7px] text-[11.5px] font-medium whitespace-nowrap" :data-status="r.status">{{ statusText(r) }}</span></span>
                  <span class="text-right text-xs whitespace-nowrap text-(--as-muted) tabular-nums">{{ age(r.at) }}</span>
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

      <div v-else-if="current" class="arl-panel grid gap-6 px-2 pt-2 pb-4 text-[13px]">
        <div class="grid gap-2.5">
          <h2 class="m-0 text-[14px]/5 font-medium break-words text-(--as-ink)" dir="auto">{{ current.summary }}</h2>
          <span class="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-(--as-muted)">
            <span class="arl-status inline-flex h-5 items-center rounded-md px-[7px] text-[11.5px] font-medium" :data-status="current.status">{{ statusText(current) }}</span>
            <span dir="auto">{{ current.author }}</span><span>· {{ age(current.at) }}</span>
          </span>
          <p v-if="current.status === 'rolled-back' && current.reason" class="arl-reason m-0 rounded-[10px] px-3 py-2.5 text-[13px]/[19px]">{{ current.reason }}</p>
        </div>

        <section v-if="currentSteps.length" class="grid gap-2.5">
          <h3 class="m-0 text-xs font-normal text-(--as-muted)">Rollout</h3>
          <ol :key="current.id" class="arl-tray m-0 grid list-none gap-0 rounded-xl py-1.5 pr-3 pl-3.5">
            <li v-for="(s, i) in currentSteps" :key="s.key" class="arl-step relative flex h-[30px] items-center gap-2.5" :data-state="s.state" :data-link="currentSteps[i + 1]?.state === 'done' || undefined">
              <i class="arl-step-dot relative z-[1] mx-[3px] block size-2 shrink-0 rounded-full" aria-hidden="true" />
              <i v-if="i < currentSteps.length - 1" class="arl-step-line absolute top-[19px] left-[6.5px] block h-[22px] w-px" aria-hidden="true" />
              <span class="flex-1 tabular-nums">{{ s.label }}</span>
              <span class="text-xs text-(--as-muted)">{{ s.meta }}</span>
            </li>
          </ol>
        </section>

        <section v-if="current.changes?.length" class="grid gap-2.5">
          <h3 class="m-0 flex items-center gap-1.5 text-xs font-normal text-(--as-muted)">What changed<span class="font-normal text-(--as-faint) tabular-nums">{{ current.changes.length }}</span></h3>
          <ul class="arl-tray m-0 grid list-none gap-2.5 rounded-xl p-3">
            <li v-for="c in current.changes" :key="c.label + c.to" class="arl-change flex items-start gap-2.5">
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

        <section v-if="current.diff?.length" class="grid gap-2.5">
          <h3 class="m-0 flex items-center justify-between text-xs font-normal text-(--as-muted)">
            Prompt
            <span class="flex gap-1.5 font-normal tabular-nums">
              <span class="arl-good">+{{ diffCount.add }}</span><span class="arl-bad">−{{ diffCount.remove }}</span>
            </span>
          </h3>
          <div class="arl-diff grid gap-0.5 rounded-xl p-1.5">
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

    <template #overlay>
      <ShellToast v-if="toast" :key="toast.id">{{ toast.text }}</ShellToast>
    </template>
  </AppShell>
</template>

<style>
.arl, .arl-panel {
  --arl-good: #1e7a47;
  --arl-good-soft: #e4f1ea;
  --arl-good-line: rgba(30, 138, 79, 0.1);
  --arl-bad: rgba(215, 36, 0, 0.855);
  --arl-bad-soft: rgba(245, 43, 0, 0.094);
  --arl-bad-line: rgba(240, 68, 56, 0.09);
  --arl-accent: #0190fe;
  --arl-blue: #0a6fc2;
  --arl-blue-soft: color-mix(in srgb, #0190fe 12%, var(--as-card));
  --arl-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  timeline-scope: --arl-scroll;
}
.dark .arl, .dark .arl-panel {
  --arl-good: #7dcf9f;
  --arl-good-soft: #25332d;
  --arl-good-line: rgba(95, 200, 138, 0.14);
  --arl-bad: #ff8a7a;
  --arl-bad-soft: rgba(255, 53, 35, 0.17);
  --arl-bad-line: rgba(255, 107, 95, 0.14);
  --arl-accent: #4fb0fe;
  --arl-blue: #7cc3fe;
  --arl-blue-soft: color-mix(in srgb, #4fb0fe 16%, var(--as-card));
}
.arl-scroll { scroll-timeline: --arl-scroll y; }
.arl-head::after { content: ""; position: absolute; top: 100%; left: 0; right: 0; height: 20px; pointer-events: none; background: linear-gradient(var(--as-main), transparent); opacity: 0; }
@supports (animation-timeline: scroll()) {
  .arl-head::after { animation: arl-head-fade linear both; animation-timeline: --arl-scroll; animation-range: 0 24px; }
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
  overflow: hidden;
  background: color-mix(in srgb, var(--arl-accent) 22%, var(--as-card));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--arl-accent) 45%, transparent);
  transition: width 900ms var(--arl-ease);
}
.arl-fill[data-moving]::before {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, transparent 20%, color-mix(in srgb, var(--as-card) 70%, transparent) 50%, transparent 80%);
  animation: arl-sheen 1.8s ease-in-out infinite;
}
.arl-fill[data-moving]::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  right: 0;
  width: 3px;
  border-radius: 2px;
  background: var(--arl-accent);
}
/* The glow swells through three still shadows that take turns */
.arl-glow {
  position: absolute;
  top: 0;
  bottom: 0;
  right: 0;
  width: 3px;
  border-radius: 2px;
  box-shadow: 0 0 8px 1px color-mix(in srgb, var(--arl-accent) 70%, transparent);
  animation: arl-glow-wide 1.4s linear infinite;
}
.arl-glow:nth-child(2) { box-shadow: 0 0 5.5px 0.5px color-mix(in srgb, var(--arl-accent) 55%, transparent); animation-name: arl-glow-mid; }
.arl-glow:nth-child(3) { box-shadow: 0 0 3px 0 color-mix(in srgb, var(--arl-accent) 40%, transparent); animation-name: arl-glow-tight; }
.arl-stage { color: var(--as-faint); transition: color 0.3s ease; }
.arl-stage[data-state="done"] { color: var(--arl-blue); }
.arl-stage[data-state="next"] { color: var(--as-ink); }
.arl-tick { background: var(--as-line-strong); }
.arl-mcols { display: grid; grid-template-columns: minmax(0, 1fr) 88px 88px 92px 84px; column-gap: 12px; }
.arl-mrow:nth-child(odd) { background: color-mix(in srgb, var(--as-strong) 3%, transparent); }
.arl-tone { background: var(--as-chip); color: var(--as-muted); transition: background-color 0.3s ease, color 0.3s ease; }
.arl-tone[data-tone="good"] { background: var(--arl-good-soft); color: var(--arl-good); }
.arl-tone[data-tone="bad"] { background: var(--arl-bad-soft); color: var(--arl-bad); }
.arl-gate { color: var(--as-muted); }
.arl-gate[data-ok="false"] { color: var(--arl-bad); font-weight: 500; }
.arl-rcols { display: grid; grid-template-columns: minmax(0, 1fr) 96px 132px 56px; column-gap: 14px; }
.arl-li { animation: arl-in 260ms var(--arl-ease) backwards; transition: background-color 0.12s ease; }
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
.arl-tray { background: color-mix(in srgb, var(--as-strong) 3%, transparent); }
.dark .arl-tray { background: color-mix(in srgb, var(--as-strong) 4.5%, transparent); }
.arl-step { color: var(--as-muted); animation: arl-in 260ms var(--arl-ease) backwards; }
.arl-step[data-state="done"], .arl-step[data-state="stopped"] { color: var(--as-ink); }
.arl-step-dot { box-shadow: inset 0 0 0 1px var(--as-line-strong); }
.arl-step[data-state="done"] .arl-step-dot { background: var(--arl-accent); box-shadow: none; }
.arl-step[data-state="stopped"] .arl-step-dot { background: var(--arl-bad); box-shadow: none; }
.arl-step-line { background: var(--as-line-strong); }
.arl-step[data-link] .arl-step-line { background: var(--arl-accent); }
.arl-good { color: var(--arl-good); }
.arl-bad { color: var(--arl-bad); }
.arl-reason { background: var(--arl-bad-soft); color: var(--as-ink); }
.arl-diff { background: var(--as-card); box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 1px 2px rgba(0, 0, 0, 0.05); }
.arl-line { color: var(--as-ink); }
.arl-line, .arl-change { animation: arl-in 260ms var(--arl-ease) backwards; }
.arl-line[data-type="remove"] { background: var(--arl-bad-line); color: var(--as-muted); }
.arl-line[data-type="remove"] > span:first-child { color: var(--arl-bad); }
.arl-line[data-type="remove"] > span:last-child { text-decoration: line-through; }
.arl-line[data-type="add"] { background: var(--arl-good-line); }
.arl-line[data-type="add"] > span:first-child { color: var(--arl-good); }
@keyframes arl-sheen { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@keyframes arl-glow-wide { 0%, 100% { opacity: 1; } 5%, 95% { opacity: 0.961; } 10%, 90% { opacity: 0.837; } 15%, 85% { opacity: 0.625; } 20%, 80% { opacity: 0.336; } 25%, 30%, 35%, 40%, 45%, 50%, 55%, 60%, 65%, 70%, 75% { opacity: 0; } }
@keyframes arl-glow-mid { 0%, 50%, 100% { opacity: 0; } 5%, 45%, 55%, 95% { opacity: 0.039; } 10%, 40%, 60%, 90% { opacity: 0.163; } 15%, 35%, 65%, 85% { opacity: 0.375; } 20%, 30%, 70%, 80% { opacity: 0.664; } 25%, 75% { opacity: 1; } }
@keyframes arl-glow-tight { 0%, 5%, 10%, 15%, 20%, 25%, 75%, 80%, 85%, 90%, 95%, 100% { opacity: 0; } 30%, 70% { opacity: 0.336; } 35%, 65% { opacity: 0.625; } 40%, 60% { opacity: 0.837; } 45%, 55% { opacity: 0.961; } 50% { opacity: 1; } }
@keyframes arl-in { from { opacity: 0; transform: translateY(-4px); } }
@keyframes arl-head-fade { to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .arl-fill, .arl-stage, .arl-tone, .arl-li { transition: none; }
  .arl-li, .arl-step, .arl-line, .arl-change { animation: none; }
  .arl-fill[data-moving]::before, .arl-glow { animation: none; display: none; }
}
.as-root[data-narrow] .arl-head { padding-left: calc(20px + var(--as-lead, 0px)); padding-right: calc(16px + var(--as-trail, 0px)); }
@container (max-width: 700px) {
  .arl-mcols { grid-template-columns: minmax(0, 1fr) 72px 72px 86px; }
  .arl-gate-col { display: none; }
  .arl-rcols { grid-template-columns: minmax(0, 1fr) 132px 56px; }
  .arl-author-col { display: none; }
}
@container (max-width: 640px) {
  .arl-top { flex-wrap: wrap; }
  .arl-who { flex: 1 0 100%; }
  .arl-actions { flex-wrap: wrap; }
}
@container (max-width: 512px) {
  .arl-head.pr-3 { padding-right: 8px; }
  .as-root[data-narrow] .arl-head { padding-right: calc(12px + var(--as-trail, 0px)); }
  .arl-page { padding: 8px 12px 32px; }
  .arl-hero { padding: 14px 12px 12px; }
  .arl-actions { flex: 1 0 100%; flex-wrap: nowrap; }
  .arl-pause { width: 40px; padding: 0; justify-content: center; }
  .arl-pause-label { display: none; }
  .arl-promote { margin-left: auto; }
  .arl-mcols { grid-template-columns: minmax(0, 1fr) 64px 64px 72px; column-gap: 8px; padding-inline: 4px; font-size: 12.5px; }
  .arl-rcols { grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: 20px 19px; align-content: center; row-gap: 3px; height: 56px; }
  .arl-rlabel { grid-row: 1 / 3; }
  .arl-rstatus, .arl-rcols > :last-child { justify-self: end; }
}
</style>
